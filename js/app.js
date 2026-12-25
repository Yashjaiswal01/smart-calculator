// Connects the page to the engine, tools and phrase rules.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // Browser storage can be blocked, so every read and write is allowed to fail.
  const store = {
    get(k, fallback) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fallback; } catch { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* not saved */ } },
  };
  const saved = store.get("calc", {}) || {};
  const state = {
    angle: saved.angle === "rad" ? "rad" : "deg", grouping: saved.grouping === "us" ? "us" : "in", sci: saved.sci === true,
    memory: Number.isFinite(saved.memory) ? saved.memory : 0, ans: Number.isFinite(saved.ans) ? saved.ans : 0,
    history: (Array.isArray(saved.history) ? saved.history : []).filter((h) => h && typeof h.q === "string" && Number.isFinite(h.v)).slice(-50),
  };
  const save = () => store.set("calc", state);
  const fmt = (v) => Engine.format(v, state.grouping);
  const money = (v) => new Intl.NumberFormat(state.grouping === "in" ? "en-IN" : "en-US", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(v);

  /* Calculator */
  const expr = $("expr"), result = $("result"), note = $("note"), now = document.querySelector(".now");
  let current = null, finished = false;

  function solve(text) {
    const ctx = { ans: state.ans, angle: state.angle };
    const phrase = Phrases.understand(text, ctx);
    return phrase ? { value: phrase.value, note: phrase.note(fmt) } : { value: Engine.evaluate(text, ctx), note: "" };
  }
  function show(text, error) {
    result.textContent = text;
    result.className = error ? "error" : text.length > 13 ? "long" : "";
  }
  function preview() {
    finished = false; current = null;
    now.classList.remove("done");
    note.textContent = "";
    if (!expr.value.trim()) return show("");
    try { const r = solve(expr.value); current = r.value; show(fmt(r.value)); note.textContent = r.note; } catch { show(""); }
  }
  function equals() {
    const q = expr.value.trim();
    if (!q || finished) return;
    try {
      const r = solve(q);
      current = state.ans = r.value;
      state.history.push({ q, v: r.value });
      state.history = state.history.slice(-50);
      save(); drawHistory();
      show(fmt(r.value)); note.textContent = r.note;
      now.classList.add("done");
      finished = true;
    } catch (e) {
      now.classList.remove("done");
      show(e instanceof Engine.MathError ? e.message : "Check the sum and try again", true);
    }
  }
  // After =, an operator carries on from the answer; anything else starts afresh.
  function startNext(text) {
    if (!finished) return;
    expr.value = /^[+\-−×÷*/^%!]/.test(text) ? String(Engine.clean(state.ans)) : "";
    finished = false;
    expr.setSelectionRange(expr.value.length, expr.value.length);
  }
  function insert(text) {
    startNext(text);
    const a = expr.selectionStart, b = expr.selectionEnd;
    if (expr.value.length - (b - a) + text.length > expr.maxLength) return;
    expr.setRangeText(text, a, b, "end");
    expr.scrollLeft = expr.scrollWidth;
    preview();
  }
  function backspace() {
    if (finished) { finished = false; expr.setSelectionRange(expr.value.length, expr.value.length); }
    const a = expr.selectionStart, b = expr.selectionEnd;
    if (a !== b) expr.setRangeText("", a, b, "end");
    else if (a) {
      const word = expr.value.slice(0, a).match(/(?:[a-z]{2,}\(|√\(|ans|mod |.)$/)[0]; // sin( goes in one press
      expr.setRangeText("", a - word.length, a, "end");
    }
    preview();
  }
  function clearAll() { expr.value = ""; preview(); }

  function memory(action) {
    if (action === "MR") return insert(String(Engine.clean(state.memory)));
    if (action === "MC") state.memory = 0;
    else if (current === null) { note.textContent = "Work out a sum first, then add it to memory"; return; }
    else state.memory += action === "M+" ? current : -current;
    save(); drawMemory();
    note.textContent = action === "MC" ? "Memory cleared" : `Memory is now ${fmt(state.memory)}`;
  }

  // [label, what it types or does, style, spoken name]
  const MAIN = [
    ["MC", memory, "small", "Clear memory"], ["MR", memory, "small", "Recall memory"], ["M+", memory, "small", "Add to memory"], ["M−", memory, "small", "Subtract from memory"], ["⌫", backspace, "op", "Delete"],
    ["7"], ["8"], ["9"], ["(", "(", "op"], [")", ")", "op"],
    ["4"], ["5"], ["6"], ["×", "×", "op", "Multiply"], ["÷", "÷", "op", "Divide"],
    ["1"], ["2"], ["3"], ["+", "+", "op", "Plus"], ["−", "−", "op", "Minus"],
    ["0"], ["."], ["%", "%", "op", "Percent"], ["AC", clearAll, "op", "Clear"], ["=", equals, "eq", "Equals"],
  ];
  const SCI = [
    ["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["ln", "ln("], ["log", "log("],
    ["sin⁻¹", "asin("], ["cos⁻¹", "acos("], ["tan⁻¹", "atan("], ["√", "√("], ["∛", "cbrt("],
    ["xʸ", "^", "", "Power"], ["x²", "^2", "", "Squared"], ["n!", "!", "", "Factorial"], ["π", "π", "", "Pi"], ["e", "e"],
    ["|x|", "abs(", "", "Absolute value"], ["mod", " mod "], ["10ˣ", "10^", "", "Ten to the power"], ["1/x", "^-1", "", "One over"], ["Ans", "ans", "", "Last answer"],
  ];
  const byKey = {};
  function build(host, keys) {
    for (const [text, does = text, style = "", spoken] of keys) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = text; b.className = style;
      if (spoken) b.setAttribute("aria-label", spoken);
      b.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the caret where it is
      b.onclick = () => (typeof does === "function" ? does(text) : insert(does));
      byKey[text] = b;
      host.append(b);
    }
  }
  build($("keys"), MAIN);
  build($("scikeys"), SCI);
  const drawMemory = () => { byKey.MR.disabled = byKey.MC.disabled = state.memory === 0; for (const k of ["MR", "MC"]) byKey[k].style.opacity = state.memory === 0 ? 0.5 : 1; };

  function press(label) {
    const b = byKey[label];
    if (!b) return;
    b.classList.add("down");
    setTimeout(() => b.classList.remove("down"), 110);
  }
  expr.addEventListener("input", preview);
  expr.addEventListener("keydown", (e) => {
    const key = { Enter: "=", "*": "×", "/": "÷", "-": "−", Backspace: "⌫", Escape: "AC" }[e.key] || e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    press(key);
    if (e.key === "Enter" || (e.key === "=" && !e.isComposing)) { e.preventDefault(); equals(); }
    else if (e.key === "Escape") clearAll();
    else if (e.key.length === 1) startNext(e.key);
    else if (finished && e.key === "Backspace") finished = false;
  });
  // Typing anywhere on the page goes to the calculator.
  document.addEventListener("keydown", (e) => {
    if ($("calc").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = document.activeElement;
    if (el === document.body || (el.closest(".pad") && !["Enter", " ", "Tab"].includes(e.key))) {
      if (e.key.length === 1 || ["Backspace", "Enter", "Escape"].includes(e.key)) expr.focus();
    }
  }, true);

  function drawHistory() {
    const box = $("history");
    box.replaceChildren();
    if (!state.history.length) {
      const p = document.createElement("p");
      p.textContent = "Your working shows up here. Click an old sum or answer to use it again.";
      box.append(p);
      return;
    }
    const clear = document.createElement("button");
    clear.className = "clear"; clear.textContent = "Clear history";
    clear.onclick = () => { state.history = []; save(); drawHistory(); expr.focus(); };
    box.append(clear);
    for (const h of state.history) {
      const row = document.createElement("div"), q = document.createElement("button"), a = document.createElement("button");
      row.className = "sum";
      q.textContent = h.q; a.textContent = `= ${fmt(h.v)}`;
      q.onclick = () => { finished = false; expr.value = h.q; preview(); focusEnd(); };
      a.onclick = () => { insert(String(Engine.clean(h.v))); focusEnd(); };
      row.append(q, a);
      box.append(row);
    }
    box.scrollTop = box.scrollHeight;
  }
  function focusEnd() { expr.focus(); expr.setSelectionRange(expr.value.length, expr.value.length); }

  function drawModes() {
    $("angle").textContent = state.angle === "deg" ? "Angles: degrees" : "Angles: radians";
    $("sci").setAttribute("aria-pressed", state.sci);
    $("scikeys").hidden = !state.sci;
  }
  $("angle").onclick = () => { state.angle = state.angle === "deg" ? "rad" : "deg"; save(); drawModes(); if (!finished) preview(); };
  $("sci").onclick = () => { state.sci = !state.sci; save(); drawModes(); };
  $("copy").onclick = async () => {
    if (current === null) { note.textContent = "Nothing to copy yet"; return; }
    try { await navigator.clipboard.writeText(String(Engine.clean(current))); note.textContent = "Answer copied"; } catch { note.textContent = "Your browser blocked copying. Select the answer and copy it by hand."; }
  };
  // On touch screens the on-screen keys are enough, until someone wants to type words.
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch) expr.inputMode = "none";
  $("words").onclick = () => {
    const words = expr.inputMode === "none";
    expr.inputMode = words ? "text" : "none";
    $("words").textContent = words ? "Use keypad" : "Type words";
    expr.blur(); if (words) focusEnd();
  };

  /* Everyday tools */
  const forms = [...document.querySelectorAll("[data-tool]")];
  function rows(form, list) {
    const dl = form.querySelector("dl");
    dl.replaceChildren(...list.flatMap(([k, v], i) => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k; dd.textContent = v;
      if (i === 0) dt.className = dd.className = "main";
      return [dt, dd];
    }));
  }
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const TOOL = {
    emi(f) {
      const months = Math.max(1, Math.round(f.y * 12)), e = Tools.emi(f.p, f.r, months);
      return { rows: [["Each month", money(e.monthly)], ["Loan", money(f.p)], ["Interest", money(e.interest)], ["You pay in all", money(e.total)]], share: f.p / e.total };
    },
    gst(f) {
      const g = Tools.gst(f.a, f.r, f.inc === 1);
      return { rows: [f.inc === 1 ? ["Before GST", money(g.base)] : ["With GST", money(g.total)], ["GST", money(g.tax)], ["CGST and SGST, each", money(g.half)], f.inc === 1 ? ["With GST", money(g.total)] : ["Before GST", money(g.base)]] };
    },
    discount(f) { const d = Tools.discount(f.a, f.p); return { rows: [["You pay", money(d.final)], ["You save", money(d.saved)]] }; },
  };
  function runTool(form) {
    const dl = form.querySelector("dl"), bar = form.querySelector(".split");
    const bad = (m) => { const p = document.createElement("p"); p.textContent = m; dl.replaceChildren(p); if (bar) bar.hidden = true; };
    const field = [...form.elements].find((el) => el.value === "" || !el.checkValidity());
    if (field) {
      const name = field.closest("label").firstChild.textContent.trim();
      return bad(field.value === "" ? `Fill in "${name}"` : `"${name}" must be from ${field.min} to ${field.max}`);
    }
    if (form.dataset.tool === "age") {
      const a = Tools.age(form.elements.b.value, form.elements.on.value);
      if (!a) return bad("The date of birth is after the other date");
      return rows(form, [["Age", plural(a.years, "year")], ["And", `${plural(a.months, "month")}, ${plural(a.days, "day")}`], ["Days in all", fmt(a.totalDays)], ["Next birthday", a.untilBirthday ? `in ${plural(a.untilBirthday, "day")}` : "Today"]]);
    }
    const out = TOOL[form.dataset.tool](Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, Number(v)])));
    rows(form, out.rows);
    if (bar) { bar.hidden = false; bar.firstChild.style.width = `${out.share * 100}%`; }
  }
  const today = new Date();
  document.querySelector("[name=on]").value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  for (const f of forms) { f.addEventListener("input", () => runTool(f)); f.addEventListener("submit", (e) => e.preventDefault()); }

  /* Units */
  const conv = $("converter"), c = conv.elements;
  const option = (value, text) => new Option(text, value);
  c.kind.append(...Object.keys(Tools.UNITS).map((k) => option(k, k)));
  function fillUnits() {
    const units = Object.entries(Tools.UNITS[c.kind.value]);
    for (const el of [c.from, c.to]) el.replaceChildren(...units.map(([id, u]) => option(id, u[0])));
    c.to.selectedIndex = 1;
  }
  function convert() {
    const v = c.value.valueAsNumber, kind = c.kind.value, ok = Number.isFinite(v);
    $("converted").textContent = ok ? fmt(Tools.convert(kind, v, c.from.value, c.to.value)) : "Enter a number";
    $("all-units").replaceChildren(...Object.entries(Tools.UNITS[kind]).filter(([id]) => ok && id !== c.from.value).flatMap(([id, u]) => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = u[0]; dd.textContent = fmt(Tools.convert(kind, v, c.from.value, id));
      return [dt, dd];
    }));
  }
  c.kind.addEventListener("change", () => { fillUnits(); convert(); });
  conv.addEventListener("input", convert);
  conv.addEventListener("submit", (e) => e.preventDefault());
  $("flip").onclick = () => { [c.from.value, c.to.value] = [c.to.value, c.from.value]; convert(); };

  /* Tabs, theme and commas */
  const tabs = [...document.querySelectorAll("[role=tab]")];
  function open(tab, focus) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !on;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((t, i) => {
    t.onclick = () => open(t);
    t.addEventListener("keydown", (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); open(tabs[(to + tabs.length) % tabs.length], true); }
    });
  });
  function drawTheme() { $("theme").textContent = document.documentElement.dataset.theme === "dark" ? "Notebook theme" : "Chalkboard theme"; }
  $("theme").onclick = () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("theme", t); } catch { /* not saved */ }
    drawTheme(); Graph.redraw();
  };
  $("grouping").value = state.grouping;
  $("grouping").onchange = (e) => {
    state.grouping = e.target.value; save(); drawHistory();
    if (current !== null) show(fmt(current));
    forms.forEach(runTool); convert();
  };

  drawTheme(); drawModes(); drawMemory(); drawHistory(); fillUnits(); convert(); forms.forEach(runTool);
  if (!touch) expr.focus();
})();
