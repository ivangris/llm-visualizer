import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  checkInput,
  defaults,
  distribution,
  randomSequence,
} from "../src/engine.ts";
import { pathChance, pct } from "../src/utils.ts";

const examples = JSON.parse(
  readFileSync(new URL("../src/examples.json", import.meta.url), "utf8"),
);
const dist = (overrides = {}, draw = 0, forced) =>
  distribution(
    Float32Array.from([6, 3, 1], Math.log),
    { ...defaults, temperature: 1, ...overrides },
    draw,
    String,
    forced,
  );
const near = (x, y) =>
  assert.ok(Math.abs(x - y) < 1e-6, x + " differs from " + y);
test("softmax uses full vocabulary, keeps raw probabilities and correctly samples", () => {
  const d = dist({}, 0.73);
  assert.equal(d.choices[0].rank, 2);
  near(d.choices[0].chance, 0.3);
  near(d.choices[1].raw, 0.6);
  near(d.choices[2].chance, 0.1);
  near(d.entropy, 1.29546184);
  assert.equal(pct(0.000001), "<0.1%");
  assert.equal(pct(0), "0%");
});
test("temperature changes sampling odds without changing model probability", () => {
  const c = dist({ temperature: 0.5 }).choices[0];
  near(c.chance, 36 / 46);
  near(c.raw, 0.6);
  assert.ok(dist({ temperature: 1.4 }).entropy > dist().entropy);
});
test("top-k then top-p uses the remaining mass including the threshold token", () => {
  assert.equal(dist({ p: 0.62 }).eligible, 2);
  assert.equal(dist({ k: 2, p: 0.62 }).eligible, 1);
  assert.equal(dist({ k: 1 }, 0.999).choices[0].id, 0);
  const c = dist({ k: 2 }, 0.9).choices;
  near(c[0].chance, 1 / 3);
  assert.equal(c[2].chance, 0);
  assert.equal(dist({ k: 50 }).eligible, 3);
});
test("fork uses the exact requested ID even outside the displayed shortlist", () => {
  const d = distribution(new Float32Array(40), defaults, 0, String, 29);
  assert.equal(d.choices[0].id, 29);
  near(d.choices[0].chance, 1 / 40);
  assert.equal(d.choices.length, 13);
  assert.throws(() => dist({ k: 1 }, 0, 2), /path changed/);
  assert.throws(() =>
    distribution(Float32Array.of(NaN, -Infinity), defaults, 0, String),
  );
});
test("the same draws can be replayed in both models", () => {
  const a = randomSequence(7414),
    b = randomSequence(7414);
  for (let i = 0; i < 64; i++) assert.equal(a(), b());
});
test("guard runs before loading a model and respects opt-out", () => {
  assert.ok(checkInput("  ", false));
  assert.ok(checkInput("a".repeat(401), false));
  assert.match(checkInput("Email sam+test@example.org", true), /guard/);
  assert.equal(checkInput("Email sam+test@example.org", false), "");
  assert.equal(checkInput("Tell me a story", true), "");
});
test("each example has traces from all compatible models with a single growing answer and unscaled remaining mass", () => {
  assert.equal(examples.length, 7);
  for (const ex of examples) {
    assert.equal(ex.pair.length, ex.options.mode === "chat" ? 2 : 4);
    for (const [index, t] of ex.pair.entries()) {
      let text = "";
      assert.ok(t.input.length);
      assert.ok(t.steps.length >= 4);
      for (const [i, s] of t.steps.entries()) {
        assert.equal(s.attention.length, t.input.length + i);
        near(
          s.attention.reduce((a, b) => a + b, 0),
          1,
        );
        assert.ok(s.draw >= s.start && s.draw < s.start + s.choices[0].chance);
        const chosen = s.choices[0];
        text += chosen.token;
        assert.equal(s.text, text);
        assert.ok(chosen.chance > 0);
        assert.equal(
          new Set(s.choices.map((c) => c.id)).size,
          s.choices.length,
        );
        assert.ok(s.choices.reduce((a, c) => a + c.chance, 0) <= 1.000001);
        assert.equal(s.vocab, index < 2 ? 49152 : 50257);
        assert.ok(s.eligible <= s.vocab);
      }
      const [a, b] = t.steps;
      near(pathChance([a, b]), a.choices[0].chance * b.choices[0].chance);
    }
  }
  assert.equal(examples.at(-1).options.mode, "chat");
  assert.match(examples.at(-1).pair[0].steps.at(-1).text, /Allied Language/);
  assert.match(
    examples.at(-1).pair[1].steps.at(-1).text,
    /Learning Machine Editor/,
  );
});
