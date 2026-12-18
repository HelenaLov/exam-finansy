/* Сторінка студента: білет, автозбереження, фіксація виходів і перемикань вкладок */
{
const DUR = (D.durationMin || 80) * 60000;
const LS = "exam:" + CFG.EXAM_ID;
const DEMO = !CFG.SCRIPT_URL;
let E = null, view = "", offset = 0, saving = false, dirty = false, saveT = 0, away = 0, blurT = 0, blurAt = 0, blurCounted = false, submitting = false;

const now = () => Date.now() + offset;
function store() { try { localStorage.setItem(LS, JSON.stringify(E)); } catch (x) {} }
function load() { try { return JSON.parse(localStorage.getItem(LS)); } catch (x) { return null; } }
function forget() { try { localStorage.removeItem(LS); } catch (x) {} }
function show(id) { view = id; ["boot", "start", "exam", "done"].forEach(s => $(s).classList.toggle("hide", s !== id)); }
const active = () => E && E.status === "active" && view === "exam";
const setSave = t => { $("saveSt").textContent = t; };
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuf = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- синхронізація з сервером ---------- */
function payload() { return { action: "save", id: E.id, synced: !!E.synced, name: E.name, group: E.group, status: E.status, auto: !!E.auto, answers: E.answers, stats: E.stats, log: E.log, order: E.order }; }
function queueSave(d) { store(); if (DEMO) return; clearTimeout(saveT); saveT = setTimeout(flush, d ?? 20000); }
async function flush() {
  store(); if (DEMO || !E) return;
  clearTimeout(saveT);
  if (saving) { dirty = true; return; }
  saving = true; dirty = false; setSave("Збереження…");
  try {
    const r = await api(payload());
    if (!r.ok) throw new Error(r.error || "помилка");
    if (r.reset) { saving = false; return onReset(); }
    E.synced = true; offset = r.now - Date.now(); E.startedAt = r.startedAt;
    if (r.status === "done") { E.status = "done"; E.result = r.result; store(); saving = false; return showDone(); }
    store(); setSave("Збережено о " + hm(now()));
  } catch (x) {
    setSave("Немає зв’язку — відповіді збережено на пристрої, повторюю…"); dirty = true; await sleep(5000 + Math.random() * 3000);
  }
  saving = false; if (dirty && E && E.status === "active") flush();
}
async function saveNow() { clearTimeout(saveT); while (saving) await sleep(150); await flush(); while (saving) await sleep(150); }
function onReset() {
  forget(); E = null; show("start");
  $("startErr").textContent = "Викладач анулював попередню спробу. Ви можете пройти екзамен заново.";
}

/* ---------- фіксація виходів ---------- */
function logEv(e, extra) { E.log.push(Object.assign({ t: now(), e }, extra || {})); if (E.log.length > 100) E.log = E.log.slice(-100); updViol(); }
function updViol() {
  if (!E) return; const s = E.stats, n = viol(s), v = $("viol");
  v.textContent = "Порушень: " + n + " (вкладки " + s.tabs + " · виходи " + s.exits + " · повт. входи " + s.reentries + ")";
  v.classList.toggle("bad", n > 0);
}
function warn(kind) {
  if (!active()) return;
  $("warnTxt").textContent = kind + " Усього зафіксовано: перемикань вкладок — " + E.stats.tabs + ", виходів з білета — " + E.stats.exits + ", повторних входів — " + E.stats.reentries + ". Ці дані з часом і тривалістю бачить викладач.";
  $("warn").classList.remove("hide"); $("warnOk").focus();
}
$("warnOk").addEventListener("click", () => $("warn").classList.add("hide"));

document.addEventListener("visibilitychange", () => {
  if (!active()) return;
  if (document.visibilityState === "hidden") {
    clearTimeout(blurT); away = Date.now(); E.stats.tabs++; logEv("tab"); store();
    if (!DEMO && navigator.sendBeacon) { try { navigator.sendBeacon(CFG.SCRIPT_URL, new Blob([JSON.stringify(payload())], { type: "text/plain" })); } catch (x) {} }
  } else if (away) {
    const d = Date.now() - away; away = 0; E.stats.awayMs += d;
    const l = E.log[E.log.length - 1]; if (l && l.e === "tab" && l.d == null) l.d = d;
    flush(); warn("Ви перемикалися на іншу вкладку або застосунок (" + mins(d) + ").");
  }
});
addEventListener("blur", () => {
  if (!active()) return; blurAt = Date.now(); clearTimeout(blurT);
  blurT = setTimeout(() => { if (active() && document.visibilityState === "visible" && !document.hasFocus()) { blurCounted = true; E.stats.exits++; logEv("exit"); flush(); } }, 2000);
});
addEventListener("focus", () => {
  clearTimeout(blurT);
  if (blurCounted && active()) {
    const d = Date.now() - blurAt; E.stats.awayMs += d;
    const l = [...E.log].reverse().find(x => x.e === "exit"); if (l && l.d == null) l.d = d;
    flush(); warn("Ви виходили з вікна білета (" + mins(d) + ").");
  }
  blurCounted = false;
});
addEventListener("pagehide", () => {
  if (!active()) return; logEv("leave"); store();
  if (!DEMO && navigator.sendBeacon) { try { navigator.sendBeacon(CFG.SCRIPT_URL, new Blob([JSON.stringify(payload())], { type: "text/plain" })); } catch (x) {} }
});

/* ---------- старт ---------- */
$("startForm").addEventListener("submit", async ev => {
  ev.preventDefault();
  const name = $("fName").value.trim().replace(/\s+/g, " "), group = $("fGroup").value.trim();
  if (name.split(" ").length < 2) return $("startErr").textContent = "Вкажіть прізвище та ім’я повністю.";
  if (!group) return $("startErr").textContent = "Вкажіть групу.";
  if (!$("fAgree").checked) return $("startErr").textContent = "Підтвердьте ознайомлення з правилами.";
  $("startErr").textContent = ""; $("startBtn").disabled = true;
  const id = newId(), r = rng(hash(id));
  E = { id, synced: false, name, group, status: "active", startedAt: Date.now(),
    order: { tests: shuf(D.tests.map(t => t.id), r), opts: Object.fromEntries(D.tests.map(t => [t.id, shuf([0, 1, 2, 3], r)])) },
    answers: { theory: "", tests: {}, task: {}, taskText: "" },
    stats: { tabs: 0, exits: 0, reentries: 0, awayMs: 0 }, log: [{ t: Date.now(), e: "start" }] };
  store();
  if (!DEMO) { setSave("Реєстрація…"); await saveNow(); }
  $("startBtn").disabled = false;
  if (E && E.status === "active") openExam();
});

/* ---------- білет ---------- */
function openExam() {
  show("exam");
  $("whoLine").textContent = E.name + " · група " + E.group + " · початок о " + hm(E.startedAt) + (DEMO ? " · ДЕМО-РЕЖИМ (не надсилається)" : "");
  $("thQ").textContent = D.theory.q;
  $("tests").innerHTML = E.order.tests.map((id, i) => {
    const t = D.tests.find(x => x.id === id);
    return `<fieldset><legend><span>${i + 1}.</span> ${esc(t.q)}</legend>` + E.order.opts[id].map(oi =>
      `<label class="opt"><input type="radio" name="q-${t.id}" value="${oi}"> ${esc(t.o[oi])}</label>`).join("") + `</fieldset>`;
  }).join("");
  $("taskIntro").textContent = D.task.intro;
  $("taskData").innerHTML = D.task.data.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join("");
  $("taskItems").innerHTML = D.task.items.map(it => `<div class="ti"><label for="k-${it.k}">${esc(it.l)} <span class="mut small">· ${it.p} б.</span></label><input id="k-${it.k}" inputmode="decimal" autocomplete="off"></div>`).join("");
  const a = E.answers;
  $("th").value = a.theory || ""; $("tt").value = a.taskText || "";
  Object.entries(a.tests || {}).forEach(([id, v]) => { const el = document.querySelector(`input[name="q-${id}"][value="${v}"]`); if (el) el.checked = true; });
  D.task.items.forEach(it => { $("k-" + it.k).value = (a.task && a.task[it.k]) || ""; });
  updViol(); updProg(); tickTimer();
}
function updProg() {
  const a = E.answers, nt = Object.keys(a.tests).length, nk = D.task.items.filter(it => (a.task[it.k] || "").trim()).length, w = words(a.theory);
  $("thCount").textContent = w + " слів";
  $("progBar").style.width = Math.round(((w >= 100 ? 1 : w / 100) + nt / 20 + nk / D.task.items.length) / 3 * 100) + "%";
  $("sumLine").textContent = `Теорія: ${w} слів · тести: ${nt} з 20 · задача: ${nk} з ${D.task.items.length} показників.`;
}
$("exam").addEventListener("input", ev => {
  if (!active()) return; const el = ev.target, a = E.answers;
  if (el.id === "th") a.theory = el.value.slice(0, 8000);
  else if (el.id === "tt") a.taskText = el.value.slice(0, 4000);
  else if (el.id.startsWith("k-")) a.task[el.id.slice(2)] = el.value.slice(0, 30);
  else if (el.name && el.name.startsWith("q-")) a.tests[el.name.slice(2)] = +el.value;
  else return;
  updProg(); queueSave(el.type === "radio" ? 8000 : 20000);
});
function tickTimer() {
  if (!active()) return;
  const rem = Math.max(0, E.startedAt + DUR - now()), m = Math.floor(rem / 60000), s = Math.floor(rem % 60000 / 1000);
  $("timer").textContent = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  $("timer").style.color = rem < 5 * 60000 ? "var(--cl)" : "";
  if (rem <= 0) submit(true);
}
setInterval(tickTimer, 1000);

$("submitBtn").addEventListener("click", () => {
  const a = E.answers, left = 20 - Object.keys(a.tests).length, lk = D.task.items.filter(it => !(a.task[it.k] || "").trim()).length;
  ask("Здати роботу?", (left || lk ? `Без відповіді: тестів — ${left}, показників задачі — ${lk}. ` : "Усі завдання заповнено. ") + "Після здачі змінити відповіді буде неможливо.", "Так, здати", () => submit(false));
});
async function submit(auto) {
  if (submitting || !E || E.status !== "active") return; submitting = true;
  E.status = "done"; E.auto = !!auto; E.finishedAt = now(); logEv(auto ? "timeout" : "submit"); store();
  showDone(true);
  if (!DEMO) {
    for (let i = 0; i < 6 && !E.result; i++) {
      try { const r = await api(payload()); if (r.ok && r.result) { E.result = r.result; store(); } else if (r.ok && r.reset) return onReset(); }
      catch (x) { $("doneNote").textContent = "Немає зв’язку з сервером. Не закривайте сторінку — повторюю надсилання…"; await sleep(4000); }
    }
    showDone();
  }
  submitting = false;
}
function showDone(pending) {
  show("done"); const r = E.result;
  $("doneWho").textContent = E.name + " · група " + E.group + " · здано " + dt(E.finishedAt || now()) + (E.auto ? " (автоматично після закінчення часу)" : "");
  const cells = [
    ["Тести", r ? r.tests + " / 40" : "…", r ? r.tc + " правильних з 20" : "перевіряється"],
    ["Задача", r ? r.task + " / 40" : "…", "автоматична перевірка"],
    ["Теорія", "— / 20", "оцінює викладач"],
    ["Порушень", viol(E.stats), "вкладки, виходи, повторні входи"]];
  $("doneBig").innerHTML = cells.map(x => `<div><span class="small mut">${x[0]}</span><b>${esc(x[1])}</b><span class="small">${x[2]}</span></div>`).join("");
  $("doneNote").textContent = DEMO ? "Демо-режим: роботу не надіслано, бали не рахуються (ключ відповідей зберігається лише на сервері)."
    : r ? `Роботу отримано. Попередній результат: ${r.tests + r.task} з 80 автоматично перевірених балів. Підсумкову оцінку викладач виставить після перевірки теоретичного питання.`
    : pending ? "Надсилаю роботу на сервер…" : "Роботу збережено на пристрої, але сервер поки не підтвердив отримання. Відкрийте сторінку пізніше з тим самим браузером — надсилання повториться.";
}

/* ---------- запуск ---------- */
(async function boot() {
  $("hSub").textContent = (D.ticket || "Екзаменаційний білет") + " · теоретичне питання, 20 тестів, задача · " + (D.durationMin || 80) + " хвилин";
  if (DEMO) $("demoNote").classList.remove("hide");
  E = load();
  if (!E) return show("start");
  if (E.status === "done") {
    showDone(!E.result);
    if (!DEMO && !E.result) (async () => { try { const r = await api(payload()); if (r.reset) return onReset(); if (r.result) { E.result = r.result; store(); } } catch (x) {} showDone(); })();
    return;
  }
  E.stats.reentries++; logEv("reentry"); store();
  openExam(); flush();
  warn("Ви повторно відкрили білет (сторінку було закрито або оновлено).");
})();
}
