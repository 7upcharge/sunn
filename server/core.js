// All server rules in one place. Storage, timer and AI are passed in, so this runs
// the same on AWS and on a laptop.
import { randomBytes, timingSafeEqual } from "node:crypto";

export const BREAK_MINUTES = 10;
const KEEP_DAYS = 30;
const MIN_PHONES = 5; // below this a report could point at one rider
const LEVELS = ["no_clear_change", "slower", "much_slower"];
const SLOW = ["slower", "much_slower"];
const GLOVES = ["yes", "no", "unknown"];
export const CHOICES = ["more_time", "warm_kit", "reassign", "continue"];

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const matching = (pattern, name) => (value) => {
  if (typeof value !== "string" || !pattern.test(value)) throw new RequestError(400, `bad ${name}`);
  return value;
};
const storeCode = matching(/^[a-z0-9-]{3,32}$/, "store");
const orderCode = matching(/^[A-Za-z0-9-]{4,24}$/, "order");
const phoneCode = matching(/^[a-f0-9]{16}$/, "phone");
const breakCode = matching(/^\d{13}-[a-f0-9]{16}$/, "break");
const oneOf = (list, value, name) => {
  if (!list.includes(value)) throw new RequestError(400, `bad ${name}`);
  return value;
};
const percentage = (value) => {
  if (!Number.isFinite(value) || Math.abs(value) > 100) throw new RequestError(400, "bad percent");
  return Math.round(value);
};

const newId = (now) => `${now}-${randomBytes(8).toString("hex")}`;
const expires = (now) => Math.floor(now / 1000) + KEEP_DAYS * 86_400;
const storeKey = (store) => `STORE#${store}`;

/** Which choice to suggest. Fixed rules; the manager makes the decision. */
export function suggest({ level, gloves, stage }) {
  if (stage === "no_recheck") return "ask_rider";
  if (stage === "after_break") return "reassign";
  if (level === "much_slower" && gloves === "yes") return "reassign";
  if (gloves === "no") return "warm_kit";
  return "more_time";
}

export function createApp({ storage, startTimer, seeGloves, managerKey, clock = Date.now }) {
  async function loadBreak(store, id) {
    const found = await storage.get(storeKey(storeCode(store)), `BREAK#${breakCode(id)}`);
    if (!found) throw new RequestError(404, "break not found");
    return found;
  }

  function requireManager(key) {
    const given = Buffer.from(String(key ?? ""));
    const expected = Buffer.from(managerKey);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new RequestError(401, "wrong manager code");
    }
  }

  async function saveCheck(body) {
    const now = clock();
    await storage.put({
      pk: storeKey(storeCode(body.store)), sk: `CHECK#${newId(now)}`, phone: phoneCode(body.phone),
      level: oneOf(LEVELS, body.level, "level"), percent: percentage(body.percent), at: now, ttl: expires(now),
    });
    return { saved: true };
  }

  /** Slow hands: tells the store manager and the customer. */
  async function startBreak(body) {
    const now = clock();
    const id = newId(now);
    const facts = {
      level: oneOf(SLOW, body.level, "level"), gloves: oneOf(GLOVES, body.gloves, "gloves"), percent: percentage(body.percent),
    };
    const item = {
      pk: storeKey(storeCode(body.store)), sk: `BREAK#${id}`, id, store: body.store, order: orderCode(body.order), ...facts,
      state: "warming", readyAt: now + BREAK_MINUTES * 60_000, round: 1, at: now, ttl: expires(now),
      suggestion: suggest({ ...facts, stage: "start" }),
    };
    await storage.put(item);
    await storage.put({ pk: `ORDER#${item.order}`, sk: "ORDER", store: item.store, id, ttl: item.ttl });
    await startTimer({ store: item.store, id, round: 1 });
    return { id, readyAt: item.readyAt };
  }

  async function recheck(body) {
    const item = await loadBreak(body.store, body.id);
    const level = oneOf(LEVELS, body.level, "level");
    item.percent = percentage(body.percent);
    // If the order already went to another rider, this check does not change it.
    if (!(item.state === "decided" && item.decision === "reassign")) {
      if (level === "no_clear_change") item.state = "recovered";
      else Object.assign(item, { level, state: "manager", suggestion: suggest({ ...item, level, stage: "after_break" }) });
    }
    await storage.put(item);
    return { state: item.state };
  }

  /** Called by the timer when the break is over. */
  async function followUp({ store, id, round }) {
    const item = await loadBreak(store, id);
    if (item.state !== "warming" || item.round !== round) return { state: item.state };
    Object.assign(item, { state: "manager", suggestion: suggest({ ...item, stage: "no_recheck" }) });
    await storage.put(item);
    return { state: item.state };
  }

  async function decide(body) {
    const item = await loadBreak(body.store, body.id);
    const choice = oneOf(CHOICES, body.choice, "choice");
    item.decision = choice;
    if (choice === "more_time") {
      Object.assign(item, { state: "warming", readyAt: clock() + BREAK_MINUTES * 60_000, round: item.round + 1 });
    } else item.state = "decided";
    await storage.put(item);
    if (choice === "more_time") await startTimer({ store: item.store, id: item.id, round: item.round });
    return { state: item.state };
  }

  /** What a customer may see: the delay, never the rider's measurements. */
  async function orderView(code) {
    const order = await storage.get(`ORDER#${orderCode(code)}`, "ORDER");
    if (!order) return { state: "normal" };
    const item = await loadBreak(order.store, order.id);
    return { state: item.state, decision: item.decision ?? null, readyAt: item.readyAt };
  }

  async function managerView(store) {
    const since = clock() - 86_400_000;
    const pk = storeKey(storeCode(store));
    const [breaks, checks] = await Promise.all([
      storage.query(pk, "BREAK#", since), storage.query(pk, "CHECK#", since),
    ]);
    const enough = new Set(checks.map((c) => c.phone)).size >= MIN_PHONES;
    return {
      cases: breaks.reverse()
        .map(({ id, order, level, percent, gloves, state, decision, suggestion, readyAt }) =>
          ({ id, order, level, percent, gloves, state, decision: decision ?? null, suggestion, readyAt })),
      report: enough ? { checks: checks.length, slow: checks.filter((c) => SLOW.includes(c.level)).length } : null,
      minPhones: MIN_PHONES,
    };
  }

  async function gloves(body) {
    if (typeof body.image !== "string" || body.image.length > 400_000 || !/^[A-Za-z0-9+/]+=*$/.test(body.image)) {
      throw new RequestError(400, "bad image");
    }
    if (!seeGloves) throw new RequestError(503, "photo check unavailable");
    const answer = await seeGloves(Buffer.from(body.image, "base64")); // used once, never stored
    return { gloves: ["yes", "no"].includes(answer) ? answer : "unknown" };
  }

  const posts = { "/api/checks": saveCheck, "/api/breaks": startBreak, "/api/recheck": recheck, "/api/gloves": gloves };

  /** Returns {status, body}, or null when the path is not part of the API. */
  async function handle({ method, path, query = {}, headers = {}, body }) {
    if (!path.startsWith("/api/")) return null;
    try {
      if (method === "GET" && path === "/api/order") return { status: 200, body: await orderView(query.order) };
      if (path.startsWith("/api/manager")) {
        requireManager(headers["x-manager-key"]);
        if (method === "GET" && path === "/api/manager") return { status: 200, body: await managerView(query.store) };
        if (method === "POST" && path === "/api/manager/decide") return { status: 200, body: await decide(parse(body)) };
      }
      if (method === "POST" && Object.hasOwn(posts, path)) return { status: 200, body: await posts[path](parse(body)) };
      throw new RequestError(404, "not found");
    } catch (error) {
      if (error instanceof RequestError) return { status: error.status, body: { error: error.message } };
      console.error(error);
      return { status: 500, body: { error: "something went wrong" } };
    }
  }

  return { handle, followUp };
}

function parse(text) {
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch { /* reported below */ }
  throw new RequestError(400, "bad JSON");
}
