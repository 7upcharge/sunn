import test from "node:test";
import assert from "node:assert/strict";
import { TEXT } from "../web/js/text.js";

const paths = (value, prefix = "") =>
  typeof value === "string" ? [`${prefix} ${[...value.matchAll(/\{\w+\}/g)].sort().join()}`]
    : Object.entries(value).flatMap(([key, child]) => paths(child, `${prefix}.${key}`));

test("Hindi and English have the same messages and placeholders", () => {
  assert.deepEqual(paths(TEXT.hi).sort(), paths(TEXT.en).sort());
});

test("no result ever says it is safe to ride", () => {
  for (const { levels, advice } of Object.values(TEXT)) {
    assert.deepEqual(Object.keys(levels), Object.keys(advice));
    for (const line of Object.values(levels)) assert.doesNotMatch(line, /safe|सुरक्षित/i);
  }
  assert.match(TEXT.en.advice.no_clear_change, /does not mean riding is safe/);
});
