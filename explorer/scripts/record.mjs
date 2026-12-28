import { writeFile, mkdir } from "node:fs/promises";
import { env } from "@huggingface/transformers";
import { loadModel } from "../src/generate.ts";
import { defaults } from "../src/engine.ts";
env.cacheDir = ".cache";
const prompts = [
  "The ocean is",
  "The best way to learn is",
  "Once upon a time, there was a",
  "The future of AI is",
  "Deep in the forest, a",
  "The sky turned",
  "A robot walked into a",
  "The secret to happiness is",
  "The cat sat on the",
  "When the sun sets, the sky",
  "The moon is",
  "Explain how an LLM works.",
];
const examples = prompts.map((prompt) => ({
  prompt,
  pair: [],
  options: { ...defaults, mode: prompt.endsWith(".") ? "chat" : "continue" },
}));
await mkdir(".cache", { recursive: true });
for (const index of [0, 1]) {
  let last = -1;
  const m = await loadModel(index, (v) => {
    if (Math.floor(v / 20) > last)
      console.log(index, (last = Math.floor(v / 20)));
  });
  for (const ex of examples) {
    const t = await m.generate(
      ex.prompt,
      ex.options,
      7414,
      () => {},
      () => {},
    );
    ex.pair.push(t);
    console.log(
      index,
      ex.prompt,
      t.steps.at(-1)?.text,
      t.steps
        .slice(0, 5)
        .map((s) => s.choices[0].token + Math.round(s.choices[0].chance * 100)),
    );
    await writeFile(".cache/all.json", JSON.stringify(examples));
  }
  await m.dispose();
}
