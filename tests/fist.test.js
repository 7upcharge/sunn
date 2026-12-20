import test from "node:test";
import assert from "node:assert/strict";
import { measureRound, openness } from "../web/js/fist.js";
import { hand, noise, recording } from "./helpers.js";

test("openness separates an open hand from a fist", () => {
  assert.ok(Math.abs(openness(hand(1.9)) - 1.9) < 1e-9);
  assert.ok(Math.abs(openness(hand(1)) - 1) < 1e-9);
});

test("openness does not depend on distance from the camera", () => {
  const far = hand(1.5).map((p) => ({ x: p.x / 3, y: p.y / 3, z: p.z / 3 }));
  assert.ok(Math.abs(openness(far) - 1.5) < 1e-9);
});

test("finds the fist rate within 3% across speeds, cameras and noise", () => {
  for (const hz of [1, 1.5, 2, 2.6, 3.5]) {
    for (const fps of [15, 24, 30]) {
      for (const seed of [1, 2, 3]) {
        const result = measureRound(recording({ hz, fps, seed, jitter: 0.08 }));
        assert.ok(result.ok, `${hz}Hz ${fps}fps: ${result.reason}`);
        assert.ok(Math.abs(result.rate / hz - 1) < 0.03, `${hz}Hz ${fps}fps gave ${result.rate}`);
      }
    }
  }
});

test("sees a 15% slowdown that whole-fist counting would blur", () => {
  const warm = measureRound(recording({ hz: 2 }));
  const cold = measureRound(recording({ hz: 1.7 }));
  assert.ok(Math.abs((1 - cold.rate / warm.rate) * 100 - 15) < 3);
});

test("refuses recordings it cannot trust", () => {
  const lost = recording({ hz: 2 }).map((s) => (s.t > 4000 && s.t < 5000 ? { ...s, value: null } : s));
  const unseen = recording({ hz: 2 }).map((s) => ({ ...s, value: null }));
  const cases = [
    [[], "no_hand"],
    [unseen, "no_hand"],
    [lost, "hand_lost"],
    [recording({ hz: 2, fps: 8 }), "slow_camera"],
    [recording({ hz: 2, low: 1.8, high: 1.9 }), "not_closing"],
    [recording({ hz: 0.3 }), "too_few"],
  ];
  for (const [samples, reason] of cases) assert.deepEqual(measureRound(samples), { ok: false, reason });
});

test("refuses a hand that leaves before the end", () => {
  const samples = recording({ hz: 2 }).map((s) => (s.t > 9200 ? { ...s, value: null } : s));
  assert.equal(measureRound(samples).reason, "hand_lost");
});

/** Recording in which some fists never look fully closed to the camera. */
function withShallowFists(share, seed) {
  const random = noise(seed);
  let fist = -1;
  let shallow = false;
  return recording({ hz: 2, seed }).map((s) => {
    const current = Math.floor(s.t / 500);
    if (current !== fist) {
      fist = current;
      shallow = (random() + 1) / 2 < share;
    }
    return shallow ? { ...s, value: Math.max(s.value, 1.65) } : s;
  });
}

test("missed fists never look like a slow hand: right answer or no answer", () => {
  for (const share of [0.1, 0.2, 0.4]) {
    for (let i = 1; i <= 300; i++) {
      const result = measureRound(withShallowFists(share, i * 7919));
      if (result.ok) assert.ok(Math.abs(result.rate / 2 - 1) < 0.08, `share ${share} seed ${i}: ${result.rate}`);
    }
  }
});

test("a pause is refused, not scored as slowness", () => {
  const paused = recording({ hz: 2 }).map((s) => (s.t > 4000 && s.t < 6000 ? { ...s, value: 1.9 } : s));
  assert.equal(measureRound(paused).reason, "uneven");
});

test("refuses fists too fast for the camera", () => {
  for (const fps of [12.5, 14, 14.6, 15]) {
    for (let seed = 1; seed <= 100; seed++) {
      assert.equal(measureRound(recording({ hz: 5, fps, seconds: 10, seed: seed * 7919 })).ok, false, `${fps} fps seed ${seed}`);
    }
  }
});
