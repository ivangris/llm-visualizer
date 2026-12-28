import type { Step } from "./engine.ts";
export const pct = (x: number) =>
  x === 0 ? "0%" : x < 0.001 ? "<0.1%" : (x * 100).toFixed(1) + "%";
export const word = (s: string) =>
  s.replaceAll("\n", "↵").replaceAll("\t", "⇥").trim() || "space";
export const label = (s: string) =>
  s.replaceAll(" ", "·").replaceAll("\n", "↵").replaceAll("\t", "⇥");
export const empty = () => ({
  input: [] as string[],
  steps: [] as Step[],
  stop: "",
});
export const pathChance = (steps: Step[]) =>
  steps.reduce((s, t) => s * t.choices[0].chance, 1);
export const short = (s: string, n = 14) =>
  s.length > n ? s.slice(0, n - 1) + "…" : s;
export type Layout = "Horizontal" | "Vertical" | "Radial";
