import {
  AutoModelForCausalLM,
  AutoTokenizer,
  LogitsProcessor,
  LogitsProcessorList,
  type Tensor,
} from "@huggingface/transformers";
import {
  models,
  randomSequence,
  distribution,
  checkInput,
  type Options,
  type Step,
  type Trace,
} from "./engine.ts";

export async function loadModel(
  index: number,
  progress: (value: number) => void,
) {
  const { repo, revision } = models[index];
  const tokenizer = await AutoTokenizer.from_pretrained(repo, { revision });
  const model = await AutoModelForCausalLM.from_pretrained(repo, {
    revision,
    dtype: "q8",
    device:
      typeof window === "undefined" && typeof self === "undefined"
        ? "cpu"
        : "wasm",
    progress_callback: (event) => {
      if (event.status === "progress" && event.file.endsWith(".onnx"))
        progress(event.progress);
    },
  });
  const decode = (ids: number[]) =>
    tokenizer.decode(ids, {
      skip_special_tokens: true,
      clean_up_tokenization_spaces: false,
    });
  const token = (id: number) =>
    decode([id]) || tokenizer.decode([id]) || "[special]";
  async function generate(
    prompt: string,
    options: Options,
    seed: number,
    emit: (s: Step) => void,
    onInput: (tokens: string[]) => void,
    forced: number[] = [],
  ) {
    const warning = checkInput(prompt, options.guard);
    if (warning) throw Error(warning);
    const encoded =
      options.mode === "chat"
        ? String(
            tokenizer.apply_chat_template([{ role: "user", content: prompt }], {
              tokenize: false,
              add_generation_prompt: true,
            }),
          )
        : prompt;
    const input = tokenizer(encoded, { add_special_tokens: false });
    const ids = Array.from(input.input_ids.data, Number);
    const trace: Trace = {
      input: ids.map(token),
      steps: [],
      stop: "Token limit",
    };
    onInput(trace.input);
    const rng = randomSequence(seed);
    const path: number[] = [];
    const processors = new LogitsProcessorList();
    class Inspect extends LogitsProcessor {
      _call(_context: bigint[][], matrix: Tensor) {
        const logits = matrix.data as Float32Array;
        const forcedId = forced[path.length];
        const dist = distribution(logits, options, rng(), token, forcedId);
        const pick = dist.choices[0];
        if (pick.id === tokenizer.eos_token_id) {
          trace.stop = "End of answer";
        } else {
          path.push(pick.id);
          const step = {
            ...dist,
            text: decode(path),
            guided: forcedId !== undefined,
          };
          trace.steps.push(step);
          emit(step);
        }
        // Use this exact draw for the next forward pass, keeping the model's KV cache.
        logits.fill(-Infinity);
        logits[pick.id] = 0;
        return matrix;
      }
    }
    processors.push(new Inspect());
    await model.generate({
      ...input,
      do_sample: false,
      temperature: 1,
      top_p: 1,
      top_k: 0,
      repetition_penalty: 1,
      max_new_tokens: options.depth,
      logits_processor: processors,
    });
    return trace;
  }
  return { generate, dispose: () => model.dispose() };
}
