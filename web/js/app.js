import { closings, measureRound, openness } from "./fist.js";
import { RULES, compare, improveBaseline, isBaseline, makeBaseline, median } from "./score.js";
import { CameraUnsupportedError, loadTracker, openCamera, simulateHand, trackHand } from "./hand-camera.js";
import { TEXT } from "./text.js";
import { getJson, postJson } from "./api.js";

const ROUND_MS = 6_000; // short, because tired hands slow down too
const REST_SECONDS = 8;
const CONFIRM_REST_SECONDS = 4;
const WARM_SECONDS = 600;
const TAPS = 5;
const BASELINE_KEY = "sunn.baseline.v1";
const LANG_KEY = "sunn.lang";

const params = new URLSearchParams(location.search);
// ?sim=2 uses a fake hand at 2 fists a second; change window.sunnSimHz to slow it.
window.sunnSimHz = Number(params.get("sim")) || 0;
const simulated = window.sunnSimHz > 0;
const store = simulated ? sessionStorage : localStorage; // never mix fake and real results

// The store QR code opens /?store=...&order=... ; practice runs never reach a real store.
const storeCode = (simulated ? "sim-" : "") + (params.get("store") ?? "demo-store");
const order = params.get("order") ?? remember(sessionStorage, "sunn.order", () => `DEMO-${randomHex(3)}`);
let activeBreak = null; // set once the store and customer have been told
let gloves = "unknown";

function randomHex(bytes) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function remember(place, key, create) {
  if (!place.getItem(key)) place.setItem(key, create());
  return place.getItem(key);
}
/** A random number that changes daily: counts phones without identifying one. */
const phoneToday = () => remember(localStorage, `sunn.phone.${new Date().toISOString().slice(0, 10)}`, () => randomHex(8));

const screen = document.getElementById("screen");
let lang = localStorage.getItem(LANG_KEY) ?? "hi";
let cleanup = () => {};

/** The rider pressed Back while something was still loading. */
class LeftScreen extends Error {}

const tr = () => TEXT[lang];
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const signed = (n, digits = 0) => `${n > 0 ? "+" : ""}${(Math.abs(n) < 0.5 && !digits ? 0 : n).toFixed(digits)}`;

/** Every string passed here comes from text.js or a number, never from user input. */
function show(html) {
  cleanup();
  cleanup = () => {};
  window.speechSynthesis?.cancel();
  screen.innerHTML = html;
}
const on = (selector, handler) => screen.querySelector(selector)?.addEventListener("click", handler);

function say(text) {
  if (!("speechSynthesis" in window)) return;
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = lang === "hi" ? "hi-IN" : "en-IN";
  speechSynthesis.speak(speech);
}

function readBaseline() {
  try {
    const saved = JSON.parse(store.getItem(BASELINE_KEY) ?? "null");
    return isBaseline(saved) ? saved : null;
  } catch (error) {
    console.warn("Saved baseline is damaged; asking for a new one", error);
    return null;
  }
}

function home(gloveNote) {
  const t = tr();
  const hasBaseline = readBaseline() !== null;
  show(`
    <h2>${hasBaseline ? t.homeTitle : t.baselineTitle}</h2>
    <p>${hasBaseline ? t.homeBody : t.baselineBody}</p>
    ${hasBaseline ? `
      <fieldset><legend>${t.gloveAsk}</legend>
        <label><input type="radio" name="gloves" value="yes"> ${t.yes}</label>
        <label><input type="radio" name="gloves" value="no"> ${t.no}</label>
        <button id="photo" class="quiet" type="button">${t.glovePhoto}</button>
        <p class="dim">${gloveNote ?? t.gloveOptional}</p></fieldset>
      <button id="check">${t.startCheck}</button><button id="base" class="quiet">${t.redo}</button>`
      : `<button id="base">${t.startBaseline}</button>`}
    <p class="dim">${hasBaseline ? `${t.shareNote} ` : ""}${t.caution}</p>`);
  for (const choice of screen.querySelectorAll("[name=gloves]")) {
    choice.checked = choice.value === gloves;
    choice.addEventListener("change", () => { gloves = choice.value; });
  }
  on("#photo", () => run(glovePhoto));
  on("#check", () => run(checkHands));
  on("#base", () => run(measureBaseline));
}

function notice(title, body, button, action) {
  show(`<h2>${title}</h2><p>${body}</p><button id="next">${button}</button><button id="home" class="quiet">${tr().home}</button>`);
  on("#next", action);
  on("#home", () => home());
}

async function run(task) {
  const t = tr();
  try {
    await task();
  } catch (error) {
    if (error instanceof LeftScreen) return;
    console.error(error);
    const camera = error instanceof DOMException || error instanceof CameraUnsupportedError;
    notice(camera ? t.cameraError : t.loadError, camera ? t.cameraBody : t.loadBody, t.retry, () => run(task));
  }
}

async function measureBaseline() {
  const rates = [];
  for (let i = 0; i < RULES.baselineRounds; i++) {
    const round = await goodRound(fill(tr().round, { n: i + 1, total: RULES.baselineRounds }));
    rates.push(round.rate);
    if (i < RULES.baselineRounds - 1) await countdown(tr().rest, tr().restBody, REST_SECONDS);
  }
  const baseline = makeBaseline(rates, await reactionTest());
  store.setItem(BASELINE_KEY, JSON.stringify(baseline));
  notice(tr().saved, fill(tr().savedBody, { rate: baseline.rate.toFixed(1), ms: Math.round(baseline.reactionMs) }), tr().startCheck, () => run(checkHands));
}

async function checkHands() {
  const baseline = readBaseline();
  let { rate } = await goodRound(tr().startCheck);
  // One slow round can be chance. Only two slow rounds in a row count, so use the better one.
  if (compare(baseline, { rate, reactionMs: baseline.reactionMs }).level !== "no_clear_change") {
    await countdown(tr().confirm, tr().restBody, CONFIRM_REST_SECONDS);
    rate = Math.max(rate, (await goodRound(tr().confirm)).rate);
  }
  const reactionMs = await reactionTest();
  const result = compare(baseline, { rate, reactionMs });
  store.setItem(BASELINE_KEY, JSON.stringify(improveBaseline(baseline, rate)));
  showResult(result);
  await report(result);
}

/**
 * Sends the anonymous note and, when hands are slow, tells the store manager and the customer.
 * The home screen says this will happen. The rider keeps their result even if sending fails.
 */
async function report({ level, slowdownPercent }) {
  const percent = Math.max(-100, Math.min(100, Math.round(slowdownPercent)));
  const slow = level !== "no_clear_change";
  const sent = screen.querySelector("#sent");
  try {
    await postJson("/api/checks", { store: storeCode, phone: phoneToday(), level, percent });
    if (activeBreak) await postJson("/api/recheck", { store: storeCode, id: activeBreak, level, percent });
    else if (slow) activeBreak = (await postJson("/api/breaks", { store: storeCode, order, level, percent: Math.max(0, percent), gloves })).id;
    if (!slow) activeBreak = null;
    if (sent) sent.innerHTML = tr().sentTo.map((name) => `<li>${name}</li>`).join("");
  } catch (error) {
    console.warn("Result could not be sent", error);
    if (!sent) return;
    sent.innerHTML = `<li class="failed">${tr().notSent}</li>`;
    const again = Object.assign(document.createElement("button"), { className: "quiet", textContent: tr().retry });
    again.addEventListener("click", () => { again.remove(); report({ level, slowdownPercent }); });
    sent.after(again);
  }
}

/** Repeat a round until it can be trusted; a doubtful one is never scored. */
async function goodRound(label) {
  for (;;) {
    const result = await recordRound(label);
    if (result.ok) return result;
    await new Promise((resolve) => notice(tr().retryTitle, tr().reasons[result.reason], tr().retry, resolve));
  }
}

async function recordRound(label) {
  const t = tr();
  show(`<p class="dim">${label}</p>
    <div class="stage"><video playsinline muted></video><canvas id="points"></canvas></div>
    <p class="cue" id="cue">${t.loading}</p>
    <div class="tally" id="tally"></div>
    <canvas id="wave" width="640" height="144"></canvas>
    <div class="stats"><span><b id="count">0</b>${t.fists}</span><span><b id="left">${ROUND_MS / 1000}</b>${t.seconds}</span></div>
    <button id="home" class="quiet">${t.home}</button>`);
  on("#home", () => home());
  const $ = (id) => screen.querySelector(id);
  const [cue, wave, points, count, left, video] = ["#cue", "#wave", "#points", "#count", "#left", "video"].map($);

  const stillHere = () => { if (!video.isConnected) throw new LeftScreen(); };
  const stops = [];
  cleanup = () => stops.splice(0).forEach((stop) => stop());
  let onFrame = () => {};
  const receive = (frame) => {
    drawPoints(points, video, frame.image);
    onFrame({ t: frame.t, value: frame.world ? openness(frame.world) : null });
  };
  if (simulated) stops.push(simulateHand(() => window.sunnSimHz, receive));
  else {
    const tracker = await loadTracker();
    stillHere();
    const stopCamera = await openCamera(video);
    if (!video.isConnected) stopCamera(); // never leave the camera on behind another screen
    stillHere();
    stops.push(stopCamera);
    stops.push(trackHand(tracker, video, receive));
  }

  cue.textContent = t.showHand;
  await new Promise((resolve) => {
    let since = null;
    onFrame = ({ t: now, value }) => {
      if (value === null) since = null;
      else if (now - (since ??= now) > 800) resolve();
    };
  });
  onFrame = () => {};
  for (const n of [3, 2, 1]) {
    cue.textContent = fill(t.ready, { n });
    await sleep(700);
    stillHere();
  }

  cue.textContent = t.go;
  navigator.vibrate?.(80);
  const samples = [];
  await new Promise((resolve) => {
    onFrame = (sample) => {
      samples.push(sample);
      const elapsed = sample.t - samples[0].t;
      const fists = closings(samples).times.length;
      if (String(fists) !== count.textContent) drawTally(screen.querySelector("#tally"), fists);
      count.textContent = fists;
      left.textContent = Math.max(0, Math.ceil((ROUND_MS - elapsed) / 1000));
      drawWave(wave, samples);
      if (elapsed >= ROUND_MS) resolve();
    };
  });
  navigator.vibrate?.([60, 60, 60]);
  cleanup();
  const result = measureRound(samples);
  console.info("round", result);
  return result;
}

/** Counts the way people do on a wall: four strokes and a slash. */
function drawTally(box, fists) {
  const groups = Array.from({ length: Math.ceil(fists / 5) }, (_, i) => Math.min(5, fists - i * 5));
  box.innerHTML = groups.map((n) => `<span class="${n === 5 ? "five" : ""}">${"<i></i>".repeat(Math.min(4, n))}</span>`).join("");
}

function drawWave(canvas, samples) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "#17181a";
  ctx.lineWidth = 6;
  ctx.lineJoin = "round";
  ctx.beginPath();
  let drawing = false;
  for (const { t, value } of samples) {
    if (value === null) { drawing = false; continue; }
    const x = ((t - samples[0].t) / ROUND_MS) * width;
    const y = height - 10 - ((Math.min(2.1, Math.max(0.5, value)) - 0.5) / 1.6) * (height - 20);
    ctx[drawing ? "lineTo" : "moveTo"](x, y);
    drawing = true;
  }
  ctx.stroke();
}

function drawPoints(canvas, video, landmarks) {
  if (video.videoWidth && canvas.width !== video.videoWidth) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f8c700";
  for (const point of landmarks ?? []) {
    ctx.beginPath();
    ctx.arc(point.x * canvas.width, point.y * canvas.height, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

async function countdown(title, body, seconds, skipLabel) {
  show(`<h2>${title}</h2><p id="body"></p><p class="big" id="left"></p>${skipLabel ? `<button id="skip">${skipLabel}</button>` : ""}<button id="home" class="quiet">${tr().home}</button>`);
  on("#home", () => home());
  const bodyEl = screen.querySelector("#body");
  const leftEl = screen.querySelector("#left");
  let skipped = false;
  on("#skip", () => { skipped = true; });
  const end = Date.now() + seconds * 1000; // clock time, so a sleeping phone stays correct
  while (!skipped && Date.now() < end) {
    const n = Math.ceil((end - Date.now()) / 1000);
    bodyEl.textContent = fill(body, { n });
    leftEl.textContent = n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : n;
    await sleep(200);
    if (!leftEl.isConnected) throw new LeftScreen();
  }
}

/** Median of five taps, in ms. Early taps are repeated, not counted. */
async function reactionTest() {
  const t = tr();
  show(`<h2>${t.reactTitle}</h2><p class="dim" id="note">${fill(t.tapsLeft, { n: TAPS })}</p><button class="pad" type="button">${t.reactStart}</button><button id="home" class="quiet">${t.home}</button>`);
  on("#home", () => home());
  const pad = screen.querySelector(".pad");
  const note = screen.querySelector("#note");
  const press = () => new Promise((resolve) => pad.addEventListener("pointerdown", (e) => resolve(e.timeStamp), { once: true }));
  await press();

  const times = [];
  while (times.length < TAPS) {
    pad.classList.remove("go");
    pad.textContent = t.wait;
    const pressed = press();
    const early = await Promise.race([pressed.then(() => true), sleep(1200 + Math.random() * 1800).then(() => false)]);
    if (early) {
      note.textContent = t.early;
      await sleep(900);
      continue;
    }
    pad.classList.add("go");
    pad.textContent = t.tap;
    const shownAt = await new Promise(requestAnimationFrame);
    const delay = (await pressed) - shownAt;
    if (delay < 100) { note.textContent = t.early; continue; } // faster than a person can react
    times.push(delay);
    note.textContent = fill(t.tapsLeft, { n: TAPS - times.length });
  }
  return median(times);
}

function showResult(result) {
  const t = tr();
  console.info("result", result);
  const slow = result.level !== "no_clear_change";
  show(`<section class="result ${result.level}">
      <div class="stone"><h2>${t.levels[result.level]}</h2>
        <p><span class="big">${Math.abs(Math.round(result.slowdownPercent))}%</span><br>${result.slowdownPercent >= 0 ? t.slowerBy : t.fasterBy}</p></div>
      <p class="advice">${t.advice[result.level]}</p>
      ${slow ? `<div class="told"><strong>${t.sentTitle}</strong><ul id="sent" class="sent"><li class="failed">${t.sending}</li></ul></div>
      <button id="warm">${t.warm}</button>` : ""}
      <dl class="facts">
        <dt>${t.reaction}</dt><dd>${signed(result.reactionDelayMs)} ms</dd>
        <dt>${t.metres}</dt><dd>${result.extraMetres.toFixed(1)} m</dd>
      </dl></section>
    <button id="home" class="quiet">${t.home}</button>`);
  say(`${t.levels[result.level]}. ${t.advice[result.level]}`);
  on("#home", () => home());
  on("#warm", () => run(warmUp));
}

async function warmUp() {
  const told = activeBreak !== null;
  const timer = countdown(tr().warming, tr().warmBody, WARM_SECONDS, tr().recheck);
  let poll;
  if (told) {
    const note = document.createElement("p");
    note.className = "told";
    note.textContent = tr().told;
    screen.querySelector("#left").after(note);
    poll = setInterval(async () => {
      try {
        const { decision } = await getJson("/api/order", { order });
        if (decision) note.textContent = `${tr().storeSays} ${tr().manager.choices[decision]}`;
      } catch (error) { console.warn("Could not read the store's decision", error); }
    }, 5000);
  }
  try { await timer; } finally { clearInterval(poll); }
  await checkHands();
}

/** Optional: sends one picture to AWS to read gloves. The rider can always answer by tapping. */
async function glovePhoto() {
  const t = tr();
  show(`<h2>${t.glovePhoto}</h2><p>${t.gloveConsent}</p><div class="stage"><video playsinline muted></video></div>
    <button id="snap">${t.takePhoto}</button><button id="skip" class="quiet">${t.skipPhoto}</button>`);
  const video = screen.querySelector("video");
  const stop = await openCamera(video);
  if (!video.isConnected) return stop();
  cleanup = stop;
  const back = (answer, note) => {
    gloves = answer;
    home(note);
  };
  on("#skip", () => home());
  on("#snap", async (event) => {
    event.target.disabled = true;
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = Math.round((480 * video.videoHeight) / video.videoWidth);
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    try {
      const { gloves: seen } = await postJson("/api/gloves", { image: canvas.toDataURL("image/jpeg", 0.8).split(",")[1] });
      back(seen, seen === "unknown" ? t.gloveUnsure : t.gloveSeen);
    } catch (error) {
      console.warn("Glove photo check failed", error);
      back("unknown", t.gloveUnsure);
    }
  });
}

function applyLanguage() {
  document.body.classList.toggle("framed", window.self !== window.top);
  document.documentElement.lang = lang;
  document.getElementById("lang").textContent = tr().switchTo;
  document.getElementById("foot").textContent = tr().foot;
}

document.getElementById("lang").addEventListener("click", () => {
  localStorage.setItem(LANG_KEY, lang === "hi" ? "en" : "hi");
  location.reload(); // also ends any round in progress
});
document.getElementById("sim").hidden = !simulated;
applyLanguage();
home();
