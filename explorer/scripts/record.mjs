import { writeFile, readFile, mkdir } from "node:fs/promises";
import { env } from "@huggingface/transformers";
import ort from "onnxruntime-node";
import { loadModel } from "../src/generate.ts";
import { defaults, models } from "../src/engine.ts";
env.cacheDir = ".cache";
const examples = [
  "Once upon a time, there was a",
  "The cat sat on the",
  "The sky turned",
  "Deep in the forest, a",
  "The best way to learn is",
  "When the sun sets, the sky",
  "Explain how an LLM works.",
].map((prompt) => ({
  prompt,
  pair: [],
  options: { ...defaults, mode: prompt.endsWith(".") ? "chat" : "continue" },
}));
const branches = [];
for (const [index, { repo, revision, chat }] of models.entries()) {
  const dir = ".cache/" + repo + "/" + revision + "/onnx/";
  const filename = "model_quantized.onnx";
  await mkdir(dir, { recursive: true });
  let bytes;
  try {
    bytes = await readFile(dir + filename);
  } catch {
    const res = await fetch(
      "https://huggingface.co/" +
        repo +
        "/resolve/" +
        revision +
        "/onnx/" +
        filename,
    );
    if (!res.ok) throw Error(res.statusText);
    bytes = new Uint8Array(await res.arrayBuffer());
    await writeFile(dir + filename, bytes);
  }
  const m = await loadModel(index, ort, bytes);
  for (const [n, ex] of examples.entries()) {
    if (!chat && ex.options.mode === "chat") continue;
    const predict = (forced) =>
      m.generate(
        ex.prompt,
        ex.options,
        7414,
        () => {},
        () => {},
        forced,
      );
    const t = await predict([]);
    console.log(index, ex.prompt, t.steps.length, t.steps.at(-1)?.text);
    if (t.steps.length < 4) throw Error("Short example");
    ex.pair.push(t);
    const pos = index === 1 && n === 1 ? 14 : index === 0 && n === 0 ? 2 : -1;
    if (pos >= 0) {
      const prefix = t.steps.slice(0, pos).map((s) => s.choices[0].id);
      for (const alt of t.steps[pos].choices.slice(1, 5)) {
        const ids = [...prefix, alt.id];
        const branch = await predict(ids);
        branches.push({ index, n, ids, trace: branch });
      }
    }
  }
  await m.dispose();
}
await writeFile(
  ".cache/recordings.json",
  JSON.stringify({ examples, branches }),
);
