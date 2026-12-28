import { AutoTokenizer } from "@huggingface/transformers";
import type * as Web from "onnxruntime-web/wasm";
import { exposeAttention, readAttention } from "./attention.ts";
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
  ort: Pick<typeof Web, "Tensor" | "InferenceSession">,
  weights: Uint8Array,
) {
  const { repo, revision, attention, chat, eos } = models[index];
  const tokenizer = await AutoTokenizer.from_pretrained(repo, { revision });
  const session = await ort.InferenceSession.create(
    exposeAttention(weights, attention),
  );
  const decode = (ids: number[]) =>
    tokenizer.decode(ids, {
      skip_special_tokens: true,
      clean_up_tokenization_spaces: false,
    });
  const token = (id: number) =>
    decode([id]) || tokenizer.decode([id]) || "[special]";
  const idsTensor = (ids: number[]) =>
    new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]);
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
    if (options.mode === "chat" && !chat)
      throw Error("This model continues stories only.");
    const encoded =
      options.mode === "chat"
        ? String(
            tokenizer.apply_chat_template([{ role: "user", content: prompt }], {
              tokenize: false,
              add_generation_prompt: true,
            }),
          )
        : prompt;
    let input = Array.from(
      tokenizer(encoded, { add_special_tokens: false }).input_ids.data,
      Number,
    );
    const trace: Trace = {
      input: input.map(token),
      steps: [],
      stop: "Token limit",
    };
    onInput(trace.input);
    const rng = randomSequence(seed),
      path: number[] = [];
    const past: Record<string, Web.Tensor> = {};
    for (const v of session.inputMetadata) {
      if (!v.name.startsWith("past_key_values.") || !v.isTensor) continue;
      past[v.name] = new ort.Tensor("float32", new Float32Array(0), [
        1,
        Number(v.shape[1]),
        0,
        Number(v.shape[3]),
      ]);
    }
    // Feed each chosen ID exactly once, carrying the keys and values forward.
    for (let i = 0; i < options.depth; i++) {
      const count = trace.input.length + i;
      const result = await session.run({
        ...past,
        input_ids: idsTensor(input),
        attention_mask: idsTensor(Array(count).fill(1)),
        position_ids: idsTensor(input.map((_, j) => count - input.length + j)),
      });
      const scores = result.logits;
      const logits = (scores.data as Float32Array).subarray(-scores.dims[2]);
      const dist = distribution(logits, options, rng(), token, forced[i]);
      const pick = dist.choices[0];
      if (pick.id === eos) {
        trace.stop = "End of answer";
        break;
      }
      const a = result[attention];
      path.push(pick.id);
      const step = {
        ...dist,
        attention: readAttention(a.data as Float32Array, a.dims, count),
        text: decode(path),
        guided: i < forced.length,
      };
      trace.steps.push(step);
      emit(step);
      input = [pick.id];
      for (const key in past)
        past[key] = result[key.replace("past_key_values.", "present.")];
    }
    return trace;
  }
  return { generate, dispose: () => session.release() };
}
