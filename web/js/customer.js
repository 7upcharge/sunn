// The message a delivery app would show its customer. A demo: no real app is connected.
import { getJson } from "./api.js";
import { TEXT } from "./text.js";

const lang = localStorage.getItem("sunn.lang") ?? "en";
const t = TEXT[lang].customer;
const $ = (id) => document.getElementById(id);
const order = new URLSearchParams(location.search).get("order") ?? "";

document.documentElement.lang = lang;
document.title = t.title;
for (const [id, text] of Object.entries({
  demo: t.demo, order: t.order.replace("{order}", order), helpTitle: t.helpTitle, help: t.help, reviewTitle: t.reviewTitle, review: t.review,
  copy: t.copy, lang: TEXT[lang].switchTo,
})) $(id).textContent = text; // textContent, because the order comes from the address bar

document.body.classList.toggle("framed", window.self !== window.top);
const stops = [...$("route").children];
stops.forEach((stop, i) => { stop.textContent = t.route[i]; });

/** at: 0 store, 1 warm-up stop, 2 on the way to the customer. */
function drawRoute(at) {
  stops.forEach((stop, i) => { stop.className = i < at ? "done" : i === at ? "now" : ""; });
}

$("lang").addEventListener("click", () => {
  localStorage.setItem("sunn.lang", lang === "hi" ? "en" : "hi");
  location.reload();
});
$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(t.review);
  $("copy").textContent = t.copied;
});

async function refresh() {
  try {
    const view = await getJson("/api/order", { order });
    const key = view.state === "decided" || (view.state === "warming" && view.decision === "more_time") ? view.decision : view.state;
    $("state").textContent = t.states[key];
    $("body").textContent = t.body[key];
    $("route").hidden = ["normal", "reassign"].includes(key); // no warm-up stop to show
    drawRoute(["recovered", "continue"].includes(key) ? 2 : 1);
    const minutes = Math.ceil((view.readyAt - Date.now()) / 60_000);
    $("ready").textContent = view.state === "warming" && minutes > 0 ? t.ready.replace("{n}", minutes) : "";
    $("helpBox").hidden = view.state === "normal" || key === "reassign";
  } catch (error) {
    console.warn(error);
    $("ready").textContent = t.error;
  }
}
refresh();
setInterval(refresh, 2000);
