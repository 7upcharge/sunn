// In-memory storage for local development and tests. Same shape as the DynamoDB one.
export function memoryStorage() {
  const items = new Map();
  const key = (pk, sk) => `${pk}|${sk}`;
  return {
    get: async (pk, sk) => structuredClone(items.get(key(pk, sk)) ?? null),
    put: async (item) => void items.set(key(item.pk, item.sk), structuredClone(item)),
    query: async (pk, prefix, since) =>
      [...items.values()]
        .filter((i) => i.pk === pk && i.sk.startsWith(prefix) && i.sk >= `${prefix}${since}`)
        .sort((a, b) => (a.sk < b.sk ? -1 : 1))
        .map((i) => structuredClone(i)),
  };
}
