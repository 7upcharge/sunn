// Shows the manager which riders need a decision. Sunn suggests; the manager decides.
import { getJson, postJson } from "./api.js";
import { TEXT } from "./text.js";

const CHOICES = ["more_time", "warm_kit", "reassign", "continue"];
const lang = localStorage.getItem("sunn.lang") ?? "hi";
const t = TEXT[lang].manager;
const $ = (id) => document.getElementById(id);
const store = new URLSearchParams(location.search).get("store") ?? "demo-store";
let code = sessionStorage.getItem("sunn.manager") ?? "";
let shown = "";

document.documentElement.lang = lang;
document.title = t.title;
$("title").textContent = t.title;
$("codeLabel").textContent = t.code;
$("open").textContent = t.open;
$("lang").textContent = TEXT[lang].switchTo;
$("foot").textContent = t.youDecide;

document.body.classList.toggle("framed", window.self !== window.top);
$("lang").addEventListener("click", () => {
  localStorage.setItem("sunn.lang", lang === "hi" ? "en" : "hi");
  location.reload();
});
$("login").addEventListener("submit", (event) => {
  event.preventDefault();
  code = $("code").value.trim();
  refresh();
});

const element = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });

function card(item) {
  const box = element("article", "", `case ${item.state}`);
  box.append(
    element("p", t.states[item.state], "tag"),
    element("h2", item.order),
    element("p", `${t.slower.replace("{n}", Math.max(0, item.percent))} · ${t.gloves[item.gloves]}`),
  );
  if (item.state === "decided") box.append(element("p", t.choices[item.decision], "stamp"));
  if (item.state === "manager" || item.state === "warming") {
    box.append(element("p", `${t.suggestion}: ${t.suggestions[item.suggestion]}`, "told"));
    const row = element("div", "", "choices");
    for (const choice of CHOICES) {
      const button = element("button", t.choices[choice], choice === item.suggestion ? "" : "quiet");
      button.addEventListener("click", async () => {
        row.querySelectorAll("button").forEach((b) => (b.disabled = true));
        try {
          await postJson("/api/manager/decide", { store, id: item.id, choice }, { "x-manager-key": code });
        } catch (error) {
          console.error(error);
          $("note").textContent = t.error;
        }
        shown = "";
        refresh();
      });
      row.append(button);
    }
    box.append(row);
  }
  return box;
}

async function refresh() {
  if (!code) return;
  try {
    const view = await getJson("/api/manager", { store }, { "x-manager-key": code });
    sessionStorage.setItem("sunn.manager", code);
    $("login").hidden = true;
    $("note").textContent = view.report
      ? t.report.replace("{checks}", view.report.checks).replace("{slow}", view.report.slow)
      : t.hidden.replace("{n}", view.minPhones);
    const next = JSON.stringify(view.cases);
    if (next === shown) return; // keep buttons still while the manager is reading
    shown = next;
    $("cases").replaceChildren(...(view.cases.length ? view.cases.map(card) : [element("p", t.none)]));
  } catch (error) {
    if (error.status === 401) {
      code = "";
      sessionStorage.removeItem("sunn.manager");
      $("login").hidden = false;
    }
    $("note").textContent = error.status === 401 ? t.wrong : t.error;
  }
}
refresh();
setInterval(refresh, 2000);
