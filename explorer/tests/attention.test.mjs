import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readAttention, exposeAttention } from "../src/attention.ts";
import { pct } from "../src/utils.ts";
const recordings = JSON.parse(readFileSync("src/examples.json", "utf8"));
const branches = JSON.parse(readFileSync("src/branches.json", "utf8"));
test("One word, two paths: attention changes after the split, not before", () => {
  const original = recordings[0].pair[0];
  const fork = branches.find(
    ({ n, index, trace }) =>
      n === 0 && index === 0 && trace.steps[2]?.choices[0].token === " who",
  ).trace;
  const boy = original.input.length + 1;
  assert.equal(original.steps[1].choices[0].token, " boy");
  assert.equal(original.steps[2].choices[0].token, " named");
  assert.deepEqual(original.steps[2].attention, fork.steps[2].attention);
  assert.equal(pct(original.steps[2].attention[boy]), "21.4%");
  const next = [original, fork].map((t) => t.steps[3]);
  assert.equal(next[0].draw, next[1].draw);
  assert.deepEqual(
    next.map((s) => pct(s.attention[boy])),
    ["5.2%", "8.1%"],
  );
  assert.deepEqual(
    next.map((s) => s.choices[0].token),
    [" Timmy", " was"],
  );
});
test("only the last query contributes across heads", () => {
  assert.deepEqual(
    readAttention(
      Float32Array.from([1, 0, 0.25, 0.75, 1, 0, 0.5, 0.5]),
      [1, 2, 2, 2],
      2,
    ),
    [0.375, 0.625],
  );
  assert.throws(() => readAttention(new Float32Array(2), [1, 1, 1, 2], 2));
  assert.throws(() => readAttention(new Float32Array(2), [1, 1, 1, 2], 3));
  assert.throws(() => exposeAttention(new Uint8Array(0), "x"));
});
test("comma draw lands above the favorite and below the next boundary", () => {
  const s = recordings[1].pair[1].steps[14];
  assert.equal(s.choices[0].token, ",");
  assert.equal(s.choices[1].token, ".");
  assert.equal(pct(s.start), "62.1%");
  assert.equal(pct(s.choices[0].chance), "22.0%");
  assert.equal(pct(s.draw), "82.1%");
  assert.equal(pct(s.start + s.choices[0].chance), "84.0%");
});
test("an instant fork preserves the prefix and calculates new attention for its continuation", () => {
  assert.equal(branches.length, 8);
  for (const { n, index, ids, trace } of branches) {
    const original = recordings[n].pair[index];
    assert.deepEqual(
      original.steps.slice(0, ids.length - 1).map((s) => s.choices[0].id),
      ids.slice(0, -1),
    );
    assert.notEqual(original.steps[ids.length - 1].choices[0].id, ids.at(-1));
    assert.deepEqual(
      trace.steps.filter((s) => s.guided).map((s) => s.choices[0].id),
      ids,
    );
    assert.ok(trace.steps.length > ids.length);
    assert.notDeepEqual(
      trace.steps[ids.length].attention,
      original.steps[ids.length].attention,
    );
  }
});
