export const models = [
  {
    name: "SmolLM2 135M",
    repo: "onnx-community/SmolLM2-135M-Instruct-ONNX",
    revision: "b8a5c0f183b78c55955a5364f610c36668b5e681",
    size: 136,
    attention: "/model/layers.29/self_attn/Softmax_output_0",
    chat: true,
    eos: 2,
  },
  {
    name: "SmolLM2 360M",
    repo: "onnx-community/SmolLM2-360M-Instruct-ONNX",
    revision: "fe7c7db4c8921c9e3fa1c65cfd296fb3b1b1a8f9",
    size: 363,
    attention: "/model/layers.31/self_attn/Softmax_output_0",
    chat: true,
    eos: 2,
  },
  {
    name: "TinyStories 3M",
    repo: "onnx-community/TinyStories-3M-ONNX",
    revision: "b8a0cb31c28e16808f6c5aaf0b02e2a046681528",
    size: 17,
    attention: "/transformer/h.7/attn/attention/Cast_2_output_0",
    chat: false,
    eos: 50256,
  },
  {
    name: "TinyStories 33M",
    repo: "onnx-community/TinyStories-Instruct-33M-ONNX",
    revision: "02162995cfc01a050693c1dab1aa80d83d65b44d",
    size: 77.3,
    attention: "/transformer/h.3/attn/attention/Cast_2_output_0",
    chat: false,
    eos: 50256,
  },
];
export type Options = {
  temperature: number;
  k: number;
  p: number;
  depth: number;
  mode: "continue" | "chat";
  guard: boolean;
};
export const defaults: Options = {
  temperature: 0.85,
  k: 0,
  p: 1,
  depth: 24,
  mode: "continue",
  guard: true,
};
export type Candidate = {
  id: number;
  token: string;
  raw: number;
  chance: number;
  score: number;
  rank: number;
};
export type Step = {
  attention: number[];
  draw: number;
  start: number;
  guided?: boolean;
  choices: Candidate[];
  entropy: number;
  eligible: number;
  vocab: number;
  text: string;
};
export type Trace = { input: string[]; steps: Step[]; stop: string };
export type Example = { prompt: string; pair: Trace[]; options: Options };
export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A visible, local demo rule. Never send input to a moderation server.
export function checkInput(prompt: string, guard: boolean) {
  if (!prompt.trim()) return "Write a prompt first.";
  if (prompt.length > 400) return "Please keep the prompt to 400 characters.";
  if (guard && /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(prompt))
    return "The email guard paused this run. Remove the email address or turn the rule off in Settings.";
  return "";
}

export function distribution(
  logits: Float32Array,
  options: Options,
  draw: number,
  decode: (id: number) => string,
  forcedId?: number,
) {
  const ranked = Array.from(logits.keys())
    .filter((i) => Number.isFinite(logits[i]))
    .sort((a, b) => logits[b] - logits[a]);
  if (!ranked.length) throw Error("The model returned no usable scores.");
  const peak = logits[ranked[0]];
  const raw = ranked.map((i) => Math.exp(logits[i] - peak));
  const total = raw.reduce((s, x) => s + x, 0);
  const scaled = ranked.map((id) =>
    Math.exp((logits[id] - peak) / options.temperature),
  );
  let n = options.k || ranked.length;
  n = Math.min(n, ranked.length);
  const threshold = scaled.slice(0, n).reduce((s, x) => s + x, 0) * options.p;
  let sum = 0;
  for (let j = 0; j < n; j++) {
    sum += scaled[j];
    if (options.p < 1 && sum >= threshold) {
      n = j + 1;
      break;
    }
  }
  let r = draw * sum;
  let chosen = 0;
  while (chosen < n - 1 && r >= scaled[chosen]) r -= scaled[chosen++];
  if (forcedId !== undefined) {
    chosen = ranked.indexOf(forcedId);
    if (chosen < 0 || chosen >= n || !scaled[chosen])
      throw Error("This path changed on your device. Try a fresh generation.");
  }
  let entropy = 0;
  for (let j = 0; j < n; j++) {
    const q = scaled[j] / sum;
    if (q) entropy -= q * Math.log2(q);
  }
  // Store the drawn token first even if its rank falls below the visible alternatives.
  const indices = [
    chosen,
    ...ranked
      .slice(0, 12)
      .map((_, i) => i)
      .filter((i) => i !== chosen),
  ];
  const choices = indices.map((i) => ({
    id: ranked[i],
    token: decode(ranked[i]),
    raw: raw[i] / total,
    chance: i < n ? scaled[i] / sum : 0,
    score: logits[ranked[i]],
    rank: i + 1,
  }));
  const start = scaled.slice(0, chosen).reduce((a, b) => a + b, 0) / sum;
  return { choices, draw, start, entropy, eligible: n, vocab: logits.length };
}
