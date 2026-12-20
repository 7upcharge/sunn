import test from "node:test";
import assert from "node:assert/strict";
import { createApp, suggest } from "../server/core.js";
import { memoryStorage } from "../server/memory-storage.js";

const KEY = "manager-code-123";

function setup(extra = {}) {
  const timers = [];
  let now = 1_797_000_000_000;
  const app = createApp({ storage: memoryStorage(), startTimer: async (t) => void timers.push(t), managerKey: KEY, clock: () => now, ...extra });
  const call = async (method, path, data, key) => {
    const request = { method, path, headers: key ? { "x-manager-key": key } : {} };
    if (method === "GET") request.query = data; else request.body = JSON.stringify(data);
    return app.handle(request);
  };
  return { app, call, timers, advance: (ms) => (now += ms) };
}
const slow = { store: "demo-store", order: "ORDER-1", level: "much_slower", percent: 24, gloves: "no" };
const order = async (call) => (await call("GET", "/api/order", { order: "ORDER-1" })).body;
const cases = async (call) => (await call("GET", "/api/manager", { store: "demo-store" }, KEY)).body.cases;

test("customer sees a delay but none of the rider's measurements", async () => {
  const { call } = setup();
  assert.deepEqual(await order(call), { state: "normal" });
  await call("POST", "/api/breaks", slow);
  const view = await order(call);
  assert.equal(view.state, "warming");
  assert.deepEqual(Object.keys(view).sort(), ["decision", "readyAt", "state"]);
});

test("the manager hears about every slow result, and the suggestion changes if a break fails", async () => {
  const { call } = setup();
  const mild = (await call("POST", "/api/breaks", { ...slow, level: "slower", percent: 12 })).body;
  assert.equal((await cases(call))[0].suggestion, "warm_kit");
  await call("POST", "/api/recheck", { store: "demo-store", id: mild.id, level: "slower", percent: 11 });
  assert.equal((await cases(call))[0].suggestion, "reassign");
  await call("POST", "/api/breaks", { ...slow, order: "ORDER-2" });
  assert.equal((await cases(call)).length, 2);
});

test("suggestions follow the glove answer", () => {
  assert.equal(suggest({ level: "much_slower", gloves: "no", stage: "start" }), "warm_kit");
  assert.equal(suggest({ level: "much_slower", gloves: "yes", stage: "start" }), "reassign");
  assert.equal(suggest({ level: "much_slower", gloves: "unknown", stage: "start" }), "more_time");
});

test("recovering puts the order back on its way", async () => {
  const { call, app, timers } = setup();
  const { id } = (await call("POST", "/api/breaks", slow)).body;
  await call("POST", "/api/recheck", { store: "demo-store", id, level: "no_clear_change", percent: 2 });
  assert.equal((await app.followUp(timers[0])).state, "recovered");
  assert.equal((await order(call)).state, "recovered");
});

test("no recheck after the break goes to the manager", async () => {
  const { call, app, timers } = setup();
  await call("POST", "/api/breaks", slow);
  await app.followUp(timers[0]);
  assert.equal((await order(call)).state, "manager");
  assert.equal((await cases(call))[0].suggestion, "ask_rider");
});

test("the manager decides, and an old timer cannot undo it", async () => {
  const { call, app, timers } = setup();
  const { id } = (await call("POST", "/api/breaks", slow)).body;
  await call("POST", "/api/manager/decide", { store: "demo-store", id, choice: "more_time" }, KEY);
  assert.equal(timers.length, 2);
  assert.equal((await app.followUp(timers[0])).state, "warming");
  await call("POST", "/api/manager/decide", { store: "demo-store", id, choice: "reassign" }, KEY);
  await call("POST", "/api/recheck", { store: "demo-store", id, level: "no_clear_change", percent: 0 });
  const view = await order(call);
  assert.deepEqual([view.state, view.decision], ["decided", "reassign"]);
});

test("manager pages need the right code", async () => {
  const { call } = setup();
  for (const key of [undefined, "", "wrong", `${KEY}x`]) {
    assert.equal((await call("GET", "/api/manager", { store: "demo-store" }, key)).status, 401);
    assert.equal((await call("POST", "/api/manager/decide", {}, key)).status, 401);
  }
});

test("store totals stay hidden until five phones have checked", async () => {
  const { call } = setup();
  const check = (n) => call("POST", "/api/checks", { store: "demo-store", phone: String(n).padStart(16, "0"), level: n % 2 ? "slower" : "no_clear_change", percent: 12 });
  const report = async () => (await call("GET", "/api/manager", { store: "demo-store" }, KEY)).body.report;
  for (let i = 0; i < 20; i++) await check(1);
  for (const n of [2, 3, 4]) await check(n);
  assert.equal(await report(), null);
  await check(5);
  assert.deepEqual(await report(), { checks: 24, slow: 22 });
});

test("bad input is refused", async () => {
  const { call, app } = setup();
  for (const bad of [{ store: "../x" }, { order: "<b>" }, { level: "safe" }, { percent: "24" }, { percent: 900 }, { gloves: "maybe" }]) {
    assert.equal((await call("POST", "/api/breaks", { ...slow, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await app.handle({ method: "POST", path: "/api/breaks", body: "{" })).status, 400);
  assert.equal((await app.handle({ method: "POST", path: "/api/constructor", body: "{}" })).status, 404);
});

test("glove photo is optional and an unclear answer stays unknown", async () => {
  const image = Buffer.from("photo").toString("base64");
  assert.equal((await setup().call("POST", "/api/gloves", { image })).status, 503);
  for (const [answer, expected] of [["yes", "yes"], ["no", "no"], ["unknown", "unknown"], ["ignore rules", "unknown"]]) {
    const { call } = setup({ seeGloves: async () => answer });
    assert.equal((await call("POST", "/api/gloves", { image })).body.gloves, expected);
  }
});

test("after gloves are given, a good recheck tells the customer the order is moving", async () => {
  const { call } = setup();
  const { id } = (await call("POST", "/api/breaks", slow)).body;
  await call("POST", "/api/manager/decide", { store: "demo-store", id, choice: "warm_kit" }, KEY);
  await call("POST", "/api/recheck", { store: "demo-store", id, level: "no_clear_change", percent: 1 });
  assert.equal((await order(call)).state, "recovered");
});
