// Plain-English sums, matched with rules (no AI model): "18% GST on 2500", "split 1840 between 4".
(function (root) {
  "use strict";
  const node = typeof module !== "undefined";
  const T = node ? require("./tools.js") : root.Tools;
  const E = node ? require("./engine.js") : root.Engine;

  const paise = (v) => Math.round(v * 100) / 100;
  const N = "(-?\\d+(?:\\.\\d+)?)";
  const P = `${N}\\s*%`;
  const SCALE = { k: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7 };

  function normalise(text) {
    return text.toLowerCase().trim()
      .replace(/₹|\brs\.?(?=\s*\d)|\binr\b|\brupees?\b/g, " ")
      .replace(/(?<![\d,.])(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?![\d,])/g, (m) => m.replace(/,/g, ""))
      .replace(/(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|cr|k)\b/g, (_, n, s) => String(E.clean(n * SCALE[s])))
      .replace(/\bper\s?cent\b/g, "%")
      .replace(/^(?:what(?:'s| is)|calculate|find|how much is|convert)\s+/, "")
      .replace(/[?=]+$/, "").replace(/\s+/g, " ").trim();
  }

  // Each rule returns { value, note(fmt) }.
  const RULES = [
    [`${P} (?:gst|tax|vat) (?:on|of) ${N}`, (r, a) => { const g = T.gst(a, r); return { value: g.total, note: (f) => `${f(g.tax)} tax, ${f(g.total)} in total` }; }],
    [`${N} (?:including|incl|with|inclusive of) ${P} (?:gst|tax|vat)`, (a, r) => { const g = T.gst(a, r, true); return { value: g.base, note: (f) => `${f(g.base)} before tax, ${f(g.tax)} tax` }; }],
    [`${P} of ${N}`, (p, a) => ({ value: (p * a) / 100, note: (f) => `${p}% of ${f(a)}` })],
    [`${P} (?:off|discount on|discount off) ${N}`, (p, a) => { const d = T.discount(a, p); return { value: d.final, note: (f) => `You save ${f(d.saved)}` }; }],
    [`${P} tip on ${N}`, (p, a) => ({ value: a * (1 + p / 100), note: (f) => `${f((a * p) / 100)} tip included` })],
    [`(?:split|divide) ${N} (?:between|among|by|for) ${N}(?: people| friends| persons)?(?: with ${P} tip)?`, (a, n, tip = 0) => {
      if (n <= 0) return null;
      const total = a * (1 + tip / 100);
      return { value: paise(total / n), note: (f) => `Each of ${n} pays this${tip ? `, ${tip}% tip included` : ""}` };
    }],
    [`increase ${N} by ${P}`, (a, p) => ({ value: a * (1 + p / 100), note: (f) => `Up by ${f((a * p) / 100)}` })],
    [`(?:decrease|reduce) ${N} by ${P}`, (a, p) => ({ value: a * (1 - p / 100), note: (f) => `Down by ${f((a * p) / 100)}` })],
    [`${N} is what (?:%|percentage) of ${N}`, (a, b) => (b ? { value: (a / b) * 100, note: (f) => `${f(a)} is this percent of ${f(b)}` } : null)],
    [`(?:%|percentage) change from ${N} to ${N}`, (a, b) => (a ? { value: ((b - a) / Math.abs(a)) * 100, note: () => (b >= a ? "Percent increase" : "Percent decrease") } : null)],
    [`emi (?:on |of |for )?${N} (?:at |@ ?)?${P} (?:for |over )?${N} (years?|yrs?|months?)`, (p, r, n, unit) => {
      const months = Math.round(unit.startsWith("m") ? n : n * 12);
      if (months < 1 || p <= 0 || r < 0) return null;
      const e = T.emi(p, r, months);
      return { value: paise(e.monthly), note: (f) => `A month for ${months} months, ${f(paise(e.interest))} interest in all` };
    }],
  ].map(([re, fn]) => [new RegExp(`^${re}$`), fn]);

  const WORDS = [
    [/\bsquare root of\b/g, "sqrt"], [/\bcube root of\b/g, "cbrt"], [/\bsquared\b/g, "^2"], [/\bcubed\b/g, "^3"],
    [/\bto the power(?: of)?\b/g, "^"], [/\bplus\b/g, "+"], [/\bminus\b/g, "-"], [/\b(?:times|multiplied by|into)\b/g, "*"],
    [/\bdivided by\b/g, "/"], [/\bfactorial of (\d+)/g, "$1!"], [/(\d) factorial\b/g, "$1!"],
  ];

  function understand(text, ctx = {}) {
    if (!/[a-z]/i.test(text)) return null;
    const s = normalise(text);
    for (const [re, fn] of RULES) {
      const m = s.match(re);
      if (m) {
        const out = fn(...m.slice(1).map((v) => (v !== undefined && /^-?\d/.test(v) ? Number(v) : v)));
        if (out && Number.isFinite(out.value)) return out;
      }
    }
    const list = s.match(/^(average|mean|sum|total) of (.+)$/);
    if (list) {
      const parts = list[2].split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s+/).filter(Boolean).map(Number);
      if (parts.length && parts.every(Number.isFinite)) {
        const sum = parts.reduce((a, b) => a + b, 0);
        const mean = /average|mean/.test(list[1]);
        return { value: mean ? sum / parts.length : sum, note: () => `${mean ? "Average" : "Sum"} of ${parts.length} numbers` };
      }
    }
    const unit = s.match(new RegExp(`^${N}\\s*(.+?) (?:to|in|into) (.+)$`));
    if (unit) {
      const a = T.LOOKUP[unit[2]], b = T.LOOKUP[unit[3]];
      if (a && b && a.kind === b.kind) {
        return { value: T.convert(a.kind, Number(unit[1]), a.id, b.id), note: () => `${a.name} to ${b.name.toLowerCase().replace("celsius", "Celsius").replace("fahrenheit", "Fahrenheit").replace("kelvin", "Kelvin")}` };
      }
    }
    let expr = s;
    for (const [re, to] of WORDS) expr = expr.replace(re, to);
    if (expr !== text.toLowerCase().trim()) {
      try { return { value: E.evaluate(expr, ctx), note: () => "" }; } catch { return null; }
    }
    return null;
  }

  root.Phrases = { understand };
  if (node) module.exports = root.Phrases;
})(typeof window !== "undefined" ? window : globalThis);
