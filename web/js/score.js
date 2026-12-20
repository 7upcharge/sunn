// Compares a rider with their own warm hands. Fixed rules: no AI decides a result.

export const RULES = {
  baselineRounds: 3,
  // Provisional. In a 6-10 °C cold room, fist speed fell 11-18 % after 40 minutes
  // (Rana & Gopal, Indian J. Aerospace Medicine, 2010).
  slowerPercent: 10,
  muchSlowerPercent: 20,
  maxThresholdPercent: 15, // a shaky baseline may raise the first limit this far, no further
  reactionSlowerMs: 80,
  exampleSpeedKmh: 40,
};

export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Personal baseline from the two warm rounds that agree best. People naturally vary between
 * rounds, so one odd round is ignored instead of making the rider start again.
 */
export function makeBaseline(rates, reactionMs) {
  if (rates.length < RULES.baselineRounds) throw new RangeError("not enough baseline rounds");
  const sorted = [...rates].sort((a, b) => a - b);
  const pairs = sorted.slice(1).map((high, i) => [sorted[i], high]);
  // On a tie, prefer the faster pair: a warm hand at full effort.
  const [low, high] = pairs.reduce((best, pair) => (pair[1] - pair[0] <= best[1] - best[0] ? pair : best));
  const rate = (low + high) / 2;
  return { rate, reactionMs, spreadPercent: ((high - low) / rate) * 100 };
}

/** A clearly faster check means the saved baseline was too slow, so move halfway towards it. */
export const improveBaseline = (baseline, rate) =>
  rate > baseline.rate ? { ...baseline, rate: (baseline.rate + rate) / 2 } : baseline;

/** True only for a complete baseline, so damaged saved data is never compared. */
export const isBaseline = (b) =>
  b !== null && typeof b === "object" &&
  [b.rate, b.reactionMs, b.spreadPercent].every(Number.isFinite) && b.rate > 0;

/** Extra distance covered before braking starts, in metres. */
export const extraMetres = (delayMs, kmh = RULES.exampleSpeedKmh) =>
  (Math.max(0, delayMs) / 1000) * (kmh / 3.6);

/**
 * level: "much_slower" | "slower" | "no_clear_change". There is deliberately no "safe".
 */
export function compare(baseline, now) {
  const slowdownPercent = (1 - now.rate / baseline.rate) * 100;
  const reactionDelayMs = now.reactionMs - baseline.reactionMs;
  // A change must be larger than this person's own round-to-round variation.
  const threshold = Math.min(RULES.maxThresholdPercent, Math.max(RULES.slowerPercent, baseline.spreadPercent));

  let level = "no_clear_change";
  if (slowdownPercent >= Math.max(RULES.muchSlowerPercent, threshold)) level = "much_slower";
  else if (slowdownPercent >= threshold || reactionDelayMs >= RULES.reactionSlowerMs) level = "slower";


  return { level, slowdownPercent, reactionDelayMs, extraMetres: extraMetres(reactionDelayMs) };
}
