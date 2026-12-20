// Turns hand landmarks into a fist-closing rate. Pure functions: no camera, no DOM.

const WRIST = 0;
const MIDDLE_KNUCKLE = 9;
const FINGERTIPS = [8, 12, 16, 20];

export const QUALITY = {
  minSeenFraction: 0.85, // share of frames in which the hand was found
  maxGapMs: 500, // longest time without seeing the hand
  minFps: 14.5, // phones often drop to 15 in dim light; lower than that is unsafe
  minFramesPerFist: 3.5, // fewer frames than this would miss fast fists
  minRange: 0.45, // the hand must really open and close
  minFists: 4,
  maxUnevenFraction: 0.34, // share of gaps that look like a pause or a missed fist
  maxPauseFists: 3.5, // longest gap, in normal fist lengths
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Fingertip-to-wrist distance in palm lengths: roughly 1.5 open, 0.8 closed. */
export function openness(landmarks) {
  const palm = distance(landmarks[WRIST], landmarks[MIDDLE_KNUCKLE]);
  if (!(palm > 0)) return null;
  const reach = FINGERTIPS.reduce((sum, i) => sum + distance(landmarks[WRIST], landmarks[i]), 0);
  return reach / FINGERTIPS.length / palm;
}

const percentile = (sorted, p) => sorted[Math.round((sorted.length - 1) * p)];

/**
 * Times at which the hand closed. Thresholds follow the person's own range, and the
 * gap between them stops a shaky half-open hand from being counted twice.
 * @param {{t:number, value:number|null}[]} samples t in ms, value null when no hand was seen
 */
export function closings(samples) {
  const seen = samples.filter((s) => s.value !== null);
  if (seen.length < 2) return { times: [], range: 0 };
  const sorted = seen.map((s) => s.value).sort((a, b) => a - b);
  const low = percentile(sorted, 0.05);
  const range = percentile(sorted, 0.95) - low;
  if (range < QUALITY.minRange) return { times: [], range };

  const closeBelow = low + range * 0.35;
  const openAbove = low + range * 0.65;
  const times = [];
  let isOpen = false;
  for (const { t, value } of seen) {
    if (value > openAbove) isOpen = true;
    else if (isOpen && value < closeBelow) {
      times.push(t);
      isOpen = false;
    }
  }
  return { times, range };
}

/**
 * Measure one round. Returns {ok:true, rate, fists} with rate in fists per second,
 * or {ok:false, reason} when the recording cannot be trusted.
 */
export function measureRound(samples) {
  if (samples.length < 2) return { ok: false, reason: "no_hand" };
  const duration = samples.at(-1).t - samples[0].t;
  const fps = ((samples.length - 1) * 1000) / duration;
  const seen = samples.filter((s) => s.value !== null);
  if (seen.length === 0) return { ok: false, reason: "no_hand" };
  if (fps < QUALITY.minFps) return { ok: false, reason: "slow_camera" };

  const marks = [samples[0].t, ...seen.map((s) => s.t), samples.at(-1).t];
  const longestGap = Math.max(...marks.slice(1).map((t, i) => t - marks[i]));
  if (seen.length / samples.length < QUALITY.minSeenFraction || longestGap > QUALITY.maxGapMs) {
    return { ok: false, reason: "hand_lost" };
  }

  const { times, range } = closings(samples);
  if (range < QUALITY.minRange) return { ok: false, reason: "not_closing" };
  if (times.length < QUALITY.minFists) return { ok: false, reason: "too_few" };

  // Use the time between fists, not the fist count. One fist the camera missed then
  // leaves one long gap, which is ignored, instead of looking like a slower hand.
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const typical = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  const steady = gaps.filter((gap) => gap > typical * 0.6 && gap < typical * 1.5);
  const uneven = 1 - steady.length / gaps.length;
  // Several half-length gaps mean the "typical" gap is really two fists, one of them missed.
  const halfGaps = gaps.filter((gap) => gap <= typical * 0.6).length;
  if (halfGaps > 1 || uneven > QUALITY.maxUnevenFraction || Math.max(...gaps) > typical * QUALITY.maxPauseFists) {
    return { ok: false, reason: "uneven" };
  }
  const rate = (steady.length * 1000) / steady.reduce((sum, gap) => sum + gap, 0);
  if (fps / rate < QUALITY.minFramesPerFist) return { ok: false, reason: "slow_camera" };
  return { ok: true, rate, fists: times.length };
}
