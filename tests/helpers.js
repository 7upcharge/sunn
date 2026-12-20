/** A 21-point hand whose fingertips sit `reach` palm lengths from the wrist. */
export function hand(reach) {
  const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  points[9] = { x: 0, y: 0.09, z: 0 };
  for (const tip of [8, 12, 16, 20]) points[tip] = { x: 0, y: 0.09 * reach, z: 0 };
  return points;
}

/** Deterministic noise in [-1, 1], so failures can be repeated. */
export function noise(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

export function recording({ hz, seconds = 10, fps = 30, jitter = 0.05, low = 1, high = 1.9, seed = 1 }) {
  const rnd = noise(seed);
  return Array.from({ length: seconds * fps + 1 }, (_, i) => {
    const t = (i * 1000) / fps;
    const wave = (1 + Math.cos((2 * Math.PI * hz * t) / 1000)) / 2;
    return { t, value: low + (high - low) * wave + rnd() * jitter };
  });
}
