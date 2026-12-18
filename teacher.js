/* Панель викладача: зведена таблиця, перегляд робіт, оцінка теорії, журнал доброчесності */
{
const SK = "examTeacherKey";
let key = "", rows = [], sel = null, gradeSel = null, timer = 0, loading = false;
try { key = sessionStorage.getItem(SK) || ""; } catch (x) {}

if (!CFG.SCRIPT_URL) $("cfgNote").classList.remove("hide");

$("loginForm").addEventListener("submit", async ev => {
  ev.preventDefault(); if (!CFG.SCRIPT_URL) return;
  key = $("pw").value; $("loginBtn").disabled = true; $("loginErr").textContent = "";
  const ok = await refresh(true); $("loginBtn").disabled = false;
  if (ok) { try { sessionStorage.setItem(SK, key); } catch (x) {} $("pw").value = ""; enter(); }
});
$("logout").addEventListener("click", () => { key = ""; try { sessionStorage.removeItem(SK); } catch (x) {} clearInterval(timer); location.reload(); });
$("refresh").addEventListener("click", () => refresh());
$("tFind").addEventListener("input", render);

function enter() {
  $("login").classList.add("hide"); $("teacher").classList.remove("hide"); $("logout").classList.remove("hide");
  render(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) refresh(); }, 30000);
}
async function refresh(fromLogin) {
  if (loading) return false; loading = true;
  try {
    const r = await api({ action: "list", key });
    if (!r.ok) { if (fromLogin) $("loginErr").textContent = r.error || "Помилка входу"; else $("tSub").textContent = r.error || "Помилка"; return false; }
    rows = r.rows || []; $("tSub").textContent = "Оновлено о " + hm(Date.now()) + ". Дані оновлюються кожні 30 секунд. Натисніть рядок, щоб переглянути роботу.";
    if (!fromLogin) render();
    return true;
  } catch (x) {
    const m = "Немає зв’язку з сервером. Перевірте SCRIPT_URL і доступ до веб-застосунку («Усі»).";
    if (fromLogin) $("loginErr").textContent = m; else $("tSub").textContent = m;
    return false;
  } finally { loading = false; }
}

function rowData(r) {
  const d = r.data || {}, sc = d.score || { tc: 0, tests: 0, task: 0, det: { tests: {}, task: {} } };
  const th = r.theory, total = sc.tests + sc.task + (th ?? 0);
  return { d, sc, th, total, gr: th == null ? null : grade5(total), s: d.stats || {} };
}
const norm = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
function sorted() { return rows.slice().sort((a, b) => (String(a.group) + a.name).localeCompare(String(b.group) + b.name, "uk")); }

function render() {
  const all = sorted(), q = norm($("tFind").value);
  const list = all.filter(r => !q || norm(r.name + " " + r.group).includes(q));
  const cnt = {}; all.forEach(r => { const k = norm(r.name); cnt[k] = (cnt[k] || 0) + 1; });
  const done = all.filter(r => r.data && r.data.status === "done"), graded = done.filter(r => r.theory != null);
  const avg = graded.length ? (graded.reduce((s, r) => s + rowData(r).total, 0) / graded.length).toFixed(1) : "—";
  $("kpis").innerHTML = [["Розпочали", all.length], ["Здали", done.length], ["Пишуть зараз", all.length - done.length], ["Середній бал", avg], ["З порушеннями", all.filter(r => viol(r.data && r.data.stats) > 0).length]]
    .map(k => `<div><span class="small mut">${k[0]}</span><b>${k[1]}</b></div>`).join("");
  $("tEmpty").classList.toggle("hide", all.length > 0);
  $("tBody").innerHTML = list.map((r, i) => {
    const { d, sc, th, total, gr, s } = rowData(r), v = viol(s);
    const st = d.status === "done" ? `<span class="pill g">здано ${hm(d.finishedAt).slice(0, 5)}</span>` : `<span class="pill">пише з ${hm(d.startedAt).slice(0, 5)}</span>`;
    const risk = (v >= 3 ? `<span class="pill r">високий ризик</span>` : v > 0 ? `<span class="pill">є виходи</span>` : `<span class="mut">порушень немає</span>`)
      + (cnt[norm(r.name)] > 1 ? ` <span class="pill r">кілька спроб</span>` : "");
    return `<tr data-id="${esc(r.id)}" class="${r.id === sel ? "sel" : ""}"><td>${i + 1}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.group)}</td><td>${st}</td><td class="n">${sc.tests}</td><td class="n">${sc.task}</td><td class="n">${th ?? '<span class="mut">не оцін.</span>'}</td><td class="n"><b>${th == null ? "≥ " + total : total}</b></td><td>${gr ? `<span class="gr">${gr[0]}</span> ${gr[1]}` : '<span class="mut">—</span>'}</td><td class="n">${s.tabs || 0}</td><td class="n">${s.exits || 0}</td><td class="n">${s.reentries || 0}</td><td>${mins(s.awayMs)}</td><td>${risk}</td></tr>`;
  }).join("");
  const cur = rows.find(r => r.id === sel);
  if (cur) renderDetail(cur); else { sel = null; $("detail").classList.add("hide"); }
}
$("tBody").addEventListener("click", ev => {
  const tr = ev.target.closest("tr[data-id]"); if (!tr) return;
  sel = tr.dataset.id; render();
  $("detail").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
});

function renderDetail(r) {
  const { d, sc, th, total, gr, s } = rowData(r), a = d.answers || {}, low = String(a.theory || "").toLowerCase();
  const kw = D.theory.keys.map(k => [k[0], new RegExp(k[1]).test(low)]), cov = kw.filter(k => k[1]).length;
  const det = sc.det || { tests: {}, task: {} };
  const testsHtml = ((d.order && d.order.tests) || D.tests.map(t => t.id)).map((id, i) => {
    const t = D.tests.find(x => x.id === id), x = det.tests[id] || {}, ans = x.a == null ? "немає" : t.o[x.a];
    return `<div class="tr"><span>${i + 1}.</span><span>${esc(t.q.slice(0, 80))}…<br><span class="mut">Відповідь: ${esc(ans)}${x.ok ? "" : " · правильно: " + esc(t.o[x.c] ?? "?")}</span></span><span class="${x.ok ? "ok" : "no"}">${x.ok ? "+2" : "0"}</span></div>`;
  }).join("");
  const taskHtml = D.task.items.map(it => { const x = det.task[it.k] || {};
    return `<div class="tr"><span></span><span>${esc(it.l)}<br><span class="mut">Студент: ${esc(x.a || "—")} · еталон: ${x.c != null ? fmt(x.c) : "—"}</span></span><span class="${x.ok ? "ok" : "no"}">${x.ok ? "+" + it.p : "0"}</span></div>`; }).join("");
  const logHtml = (d.log || []).map(l => `<li>${hm(l.t)} — ${esc(EV[l.e] || l.e)}${l.d != null ? " · " + mins(l.d) : ""}</li>`).join("");
  $("detail").classList.remove("hide");
  $("detail").innerHTML = `<div class="card"><h2>${esc(r.name)}</h2><p class="mut">Група ${esc(r.group)} · початок ${dt(d.startedAt)} · ${d.status === "done" ? "здано " + dt(d.finishedAt) + " · тривалість " + mins(d.finishedAt - d.startedAt) + (d.auto ? " (автоздача)" : "") : "ще пише"} · разом ${th == null ? "≥ " + total + " (теорію не оцінено)" : total + " / 100 — " + gr[0] + " (" + gr[1] + ")"}</p>
   <div class="dgrid"><div>
     <h3>Теоретичне питання</h3><p class="small">${esc(D.theory.q)}</p>
     <div class="ans" id="dTheory"></div>
     <p class="small mut">${words(a.theory)} слів · ключових понять: ${cov} з ${kw.length} (підказка, не оцінка)</p>
     <div class="kw">${kw.map(k => `<span class="${k[1] ? "y" : ""}">${esc(k[0])}</span>`).join("")}</div>
     <p class="small"><b>Критерії:</b> ${esc(D.theory.rubric)}</p>
     <div id="gradeBox"></div>
     <h3 style="margin-top:22px">Задача · ${sc.task} / 40</h3>${taskHtml}
     <p class="small mut" style="margin-top:12px">Хід розв’язання:</p><div class="ans" id="dTask"></div>
   </div><div>
     <h3>Журнал доброчесності</h3>
     <p class="small">Перемикань вкладок: <b>${s.tabs || 0}</b> · виходів з білета: <b>${s.exits || 0}</b> · повторних входів: <b>${s.reentries || 0}</b> · поза білетом: <b>${mins(s.awayMs)}</b></p>
     <ul class="tl">${logHtml}</ul>
     <h3 style="margin-top:22px">Тести · ${sc.tc} з 20 (${sc.tests} б.)</h3>${testsHtml}
     <p style="margin-top:20px"><button class="ghost" id="resetBtn">Анулювати спробу (дозволити перескладання)</button></p>
   </div></div></div>`;
  $("dTheory").textContent = a.theory || "Відповіді немає."; $("dTask").textContent = a.taskText || "—";
  renderGrade(r);
}
/* форма оцінки: значення, яке вводить викладач, не перезаписується під час автооновлення */
let draft = null;
function renderGrade(r) {
  if (gradeSel !== r.id) draft = null;
  gradeSel = r.id;
  const v = draft || { th: r.theory ?? "", cm: String(r.comment || "").replace(/^'/, "") };
  $("gradeBox").innerHTML = `<div class="note"><label for="gTh" style="margin-top:0">Бали за теорію (0–20)</label><input id="gTh" type="number" min="0" max="20" step="1" inputmode="numeric" style="max-width:120px">
   <label for="gCm">Коментар викладача</label><input id="gCm" maxlength="300"><p style="margin:10px 0 0"><button id="gSave">Зберегти оцінку</button> <span id="gMsg" class="small"></span></p></div>`;
  $("gTh").value = v.th; $("gCm").value = v.cm;
}
$("detail").addEventListener("input", ev => { if (ev.target.id === "gTh" || ev.target.id === "gCm") draft = { th: $("gTh").value, cm: $("gCm").value }; });
$("detail").addEventListener("click", async ev => {
  if (ev.target.id === "gSave") {
    const v = Number($("gTh").value); if (!$("gTh").value || !(v >= 0 && v <= 20)) return $("gMsg").textContent = "Введіть число від 0 до 20.";
    ev.target.disabled = true; $("gMsg").textContent = "Збереження…";
    try { const r = await api({ action: "grade", key, id: sel, theory: v, comment: $("gCm").value.trim() });
      if (!r.ok) throw new Error(r.error); draft = null; await refresh(); $("gMsg") && ($("gMsg").textContent = "Збережено."); }
    catch (x) { $("gMsg").textContent = "Не вдалося зберегти. " + (x.message || ""); ev.target.disabled = false; }
  }
  if (ev.target.id === "resetBtn") {
    const id = sel, nm = (rows.find(r => r.id === id) || {}).name || "";
    ask("Анулювати спробу?", `Роботу студента ${nm} буде видалено з таблиці без можливості відновлення. Студент зможе пройти екзамен заново на тому самому пристрої.`, "Так, анулювати", async () => {
      try { const r = await api({ action: "reset", key, id }); if (!r.ok) throw new Error(r.error); sel = null; await refresh(); }
      catch (x) { $("copyMsg").textContent = "Не вдалося анулювати: " + (x.message || ""); }
    });
  }
});
$("copyBtn").addEventListener("click", async () => {
  const head = ["№", "ПІБ", "Група", "Статус", "Початок", "Здано", "Тести /40", "Задача /40", "Теорія /20", "Разом /100", "Оцінка", "Перемикань вкладок", "Виходів з білета", "Повторних входів", "Поза білетом, с"];
  const lines = sorted().map((r, i) => { const { d, sc, th, total, gr, s } = rowData(r);
    return [i + 1, r.name, r.group, d.status === "done" ? "здано" : "пише", dt(d.startedAt), dt(d.finishedAt), sc.tests, sc.task, th ?? "", total, gr ? gr[0] + " " + gr[1] : "", s.tabs || 0, s.exits || 0, s.reentries || 0, Math.round((s.awayMs || 0) / 1000)]
      .map(x => String(x).replace(/\t|\n/g, " ")).join("\t"); });
  try { await navigator.clipboard.writeText([head.join("\t"), ...lines].join("\n")); $("copyMsg").textContent = "Скопійовано — вставте в Excel або Google Таблиці."; }
  catch (x) { $("copyMsg").textContent = "Буфер обміну недоступний. Усі дані також є у вашій Google-таблиці «Результати»."; }
});

if (key && CFG.SCRIPT_URL) refresh(true).then(ok => ok ? enter() : null);
}
