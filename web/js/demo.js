// Shows the real rider, manager and customer pages side by side for one order.
const sim = new URLSearchParams(location.search).get("sim");
const store = "demo-store";
const lang = localStorage.getItem("sunn.lang") ?? "hi";
localStorage.setItem("sunn.lang", lang);
const $ = (id) => document.getElementById(id);

function start() {
  const order = `DEMO-${Math.floor(1000 + Math.random() * 9000)}`;
  $("rider").src = `/?${new URLSearchParams({ store, order, ...(sim && { sim }) })}`;
  $("manager").src = `/manager?store=${sim ? "sim-" : ""}${store}`;
  $("customer").src = `/customer?order=${order}`;
}
$("lang").textContent = lang === "hi" ? "English" : "हिन्दी";
$("lang").addEventListener("click", () => {
  localStorage.setItem("sunn.lang", lang === "hi" ? "en" : "hi");
  location.reload();
});
$("fresh").addEventListener("click", start);
start();
