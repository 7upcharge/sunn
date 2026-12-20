import test from "node:test";
import assert from "node:assert/strict";
import { compare, extraMetres, improveBaseline, isBaseline, makeBaseline } from "../web/js/score.js";

const baseline = makeBaseline([2, 2.05, 1.98], 300);

test("baseline uses the two rounds that agree best", () => {
  assert.ok(Math.abs(baseline.rate - 1.99) < 1e-9);
});

test("uneven rounds never block the rider", () => {
  for (const rates of [[2, 2.6, 1.8], [1, 2, 3], [3.5, 2.1, 2.2]]) assert.ok(isBaseline(makeBaseline(rates, 300)));
  assert.ok(Math.abs(makeBaseline([3.5, 2.1, 2.2], 300).rate - 2.15) < 1e-9);
  assert.throws(() => makeBaseline([2, 2], 300), RangeError);
});

test("levels follow the fixed rules", () => {
  const level = (rate, reactionMs = 300) => compare(baseline, { rate, reactionMs }).level;
  assert.equal(level(1.95), "no_clear_change");
  assert.equal(level(1.7), "slower");
  assert.equal(level(1.5), "much_slower");
  assert.equal(level(2, 390), "slower");
  assert.equal(level(2.2, 250), "no_clear_change");
  assert.equal(level(2.6), "no_clear_change");
});

test("a shaky baseline needs a bigger change", () => {
  const shaky = makeBaseline([2, 2.4, 1.6], 300);
  const level = (rate) => compare(shaky, { rate, reactionMs: 300 }).level;
  assert.equal(level(shaky.rate * 0.87), "no_clear_change");
  assert.equal(level(shaky.rate * 0.84), "slower"); // but a real slowdown is still caught
});

test("0.1 s at 40 km/h is about 1.1 m, and faster reactions never go negative", () => {
  assert.ok(Math.abs(extraMetres(100) - 1.11) < 0.01);
  assert.equal(extraMetres(-50), 0);
});

test("damaged saved baselines are rejected", () => {
  assert.equal(isBaseline(baseline), true);
  for (const bad of [null, 5, {}, { ...baseline, rate: "2" }, { ...baseline, rate: 0 }, { ...baseline, reactionMs: null }]) {
    assert.equal(isBaseline(bad), false);
  }
});

test("a faster check improves the baseline, a slower one never lowers it", () => {
  const b = { rate: 2, reactionMs: 300, spreadPercent: 3 };
  assert.equal(improveBaseline(b, 2.4).rate, 2.2);
  assert.equal(improveBaseline(b, 1.5).rate, 2);
});
