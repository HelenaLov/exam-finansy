/* Спільні утиліти для сторінки студента й панелі викладача */
const CFG = window.EXAM_CONFIG, D = window.EXAM_DATA;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Number(n).toLocaleString("uk-UA");
const hm = t => t ? new Date(t).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";
const dt = t => t ? new Date(t).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
const mins = ms => { const s = Math.round((ms || 0) / 1000); return s < 60 ? s + " с" : Math.floor(s / 60) + " хв " + (s % 60) + " с"; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const words = s => (String(s || "").trim().match(/\S+/g) || []).length;
const viol = s => ((s && s.tabs) || 0) + ((s && s.exits) || 0) + ((s && s.reentries) || 0);
const grade5 = t => t >= 90 ? [5, "відмінно"] : t >= 75 ? [4, "добре"] : t >= 60 ? [3, "задовільно"] : [2, "незадовільно"];
const EV = { start: "Початок роботи", tab: "Перемикання вкладки / застосунку", exit: "Вихід з вікна білета", reentry: "Повторне відкриття білета", leave: "Закриття / оновлення сторінки", submit: "Роботу здано", timeout: "Час вичерпано, автоздача" };

/* POST без заголовків (text/plain) — так Apps Script приймає запит без CORS-preflight */
async function api(body) {
  const r = await fetch(CFG.SCRIPT_URL, { method: "POST", body: JSON.stringify(body), redirect: "follow" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

let confCb = null;
function ask(title, txt, yes, cb) { $("confH").textContent = title; $("confTxt").textContent = txt; $("confYes").textContent = yes; confCb = cb; $("conf").classList.remove("hide"); $("confNo").focus(); }
document.addEventListener("DOMContentLoaded", () => {
  $("confNo").addEventListener("click", () => { $("conf").classList.add("hide"); confCb = null; });
  $("confYes").addEventListener("click", () => { $("conf").classList.add("hide"); const c = confCb; confCb = null; if (c) c(); });
  $("hSubject").textContent = CFG.SUBJECT || "Фінанси підприємства";
});
