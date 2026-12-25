// Maths engine: turns text like "2(3+4)^2" into an answer. It never uses eval().
// Works in the browser (window.Engine) and in Node (require), so it can be tested.
(function (root) {
  "use strict";

  const D2R = Math.PI / 180;
  const CONSTANTS = { pi: Math.PI, "π": Math.PI, e: Math.E };
  const TRIG = ["sin", "cos", "tan"];
  const INVERSE = ["asin", "acos", "atan"];
  const PLAIN = {
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, ln: Math.log, log: Math.log10,
    sqrt: Math.sqrt, "√": Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp,
    round: Math.round, floor: Math.floor, ceil: Math.ceil,
  };
  const NAMES = [...TRIG, ...INVERSE, ...Object.keys(PLAIN), ...Object.keys(CONSTANTS), "ans", "mod", "x"]
    .sort((a, b) => b.length - a.length);
  const isFunction = (n) => TRIG.includes(n) || INVERSE.includes(n) || n in PLAIN;

  // 1,00,000 and 100,000 are both accepted; 1,2 is not.
  const NUMBER = /^(?:\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d+)?|\d{1,2}(?:,\d{2})*,\d{3}(?!\d)(?:\.\d+)?|\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;

  class MathError extends Error {}
  const fail = (m) => { throw new MathError(m); };

  function tokenize(text) {
    const s = text.toLowerCase().replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/\*\*/g, "^");
    const out = [];
    let i = 0;
    while (i < s.length) {
      const rest = s.slice(i);
      if (/^\s/.test(rest)) { i++; continue; }
      const num = rest.match(NUMBER);
      if (num) {
        out.push({ t: "num", v: Number(num[0].replace(/,/g, "")) });
        i += num[0].length;
        continue;
      }
      if ("+-*/^%!()".includes(s[i])) { out.push({ t: s[i] }); i++; continue; }
      const name = NAMES.find((n) => rest.startsWith(n));
      if (!name) fail(`I don't understand "${(rest.match(/^[a-z]+/) || [s[i]])[0]}"`);
      out.push({ t: name === "mod" ? "mod" : isFunction(name) ? "fn" : "name", v: name });
      i += name.length;
    }
    return out;
  }

  // Grammar, loosest first: sum, product, sign, power, postfix (! %), atom.
  function parse(text) {
    const tokens = tokenize(text);
    if (!tokens.length) fail("Type a sum first");
    let p = 0;
    const peek = () => (tokens[p] || {}).t;
    const take = (t) => (peek() === t ? tokens[p++] : null);

    function sum() {
      let left = product();
      for (;;) {
        const op = take("+") || take("-");
        if (!op) return left;
        left = { op: op.t, a: left, b: product() };
      }
    }
    function product() {
      let left = sign();
      for (;;) {
        const op = take("*") || take("/") || take("mod");
        if (op) left = { op: op.t, a: left, b: sign() };
        else if (["name", "fn", "("].includes(peek())) left = { op: "*", a: left, b: power() };
        else return left;
      }
    }
    function sign() {
      if (take("-")) return { op: "neg", a: sign() };
      if (take("+")) return sign();
      return power();
    }
    function power() {
      const base = postfix();
      return take("^") ? { op: "^", a: base, b: sign() } : base;
    }
    function postfix() {
      let a = atom();
      for (;;) {
        if (take("!")) a = { op: "!", a };
        else if (take("%")) a = { op: "%", a };
        else return a;
      }
    }
    function atom() {
      const n = take("num");
      if (n) return { num: n.v };
      const name = take("name");
      if (name) return { name: name.v };
      const fn = take("fn");
      if (fn) {
        if (take("(")) { const a = sum(); take(")"); return { fn: fn.v, a }; }
        return { fn: fn.v, a: power() };
      }
      if (take("(")) { const a = sum(); take(")"); return { op: "group", a }; }
      return fail(p >= tokens.length ? "Unfinished sum" : `"${tokens[p].v ?? tokens[p].t}" is in the wrong place`);
    }

    const tree = sum();
    if (p < tokens.length) {
      fail(peek() === ")" ? "There is an extra )" : `"${tokens[p].v ?? tokens[p].t}" is in the wrong place`);
    }
    return tree;
  }

  function factorial(n) {
    if (n < 0 || !Number.isInteger(n)) fail("Factorial needs a whole number, 0 or more");
    if (n > 170) fail("That factorial is too big");
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  const tidy = (v) => (Math.abs(v) < 1e-15 ? 0 : v);

  function run(node, ctx) {
    if ("num" in node) return node.num;
    if (node.name) {
      if (node.name === "ans") return ctx.ans || 0;
      if (node.name === "x") return ctx.x === undefined ? fail("x only works on the Graph page") : ctx.x;
      return CONSTANTS[node.name];
    }
    if (node.fn) {
      const v = run(node.a, ctx);
      const deg = ctx.angle !== "rad";
      if (TRIG.includes(node.fn)) {
        const r = deg ? (v % 360) * D2R : v;
        if (node.fn === "tan" && Math.abs(Math.cos(r)) < 1e-15) fail("tan is undefined at that angle");
        return tidy(Math[node.fn](r));
      }
      if (INVERSE.includes(node.fn)) {
        if (node.fn !== "atan" && Math.abs(v) > 1) fail(`${node.fn} needs a number from -1 to 1`);
        return deg ? Math[node.fn](v) / D2R : Math[node.fn](v);
      }
      if ((node.fn === "sqrt" || node.fn === "√") && v < 0) fail("Can't take the square root of a negative number");
      if ((node.fn === "ln" || node.fn === "log") && v <= 0) fail(`${node.fn} needs a number above 0`);
      return PLAIN[node.fn](v);
    }
    const a = run(node.a, ctx);
    switch (node.op) {
      case "group": return a;
      case "neg": return -a;
      case "%": return a / 100;
      case "!": return factorial(a);
    }
    // 200 + 10% means 10% of 200 is added, as on a pocket calculator.
    if ((node.op === "+" || node.op === "-") && node.b.op === "%") {
      const part = (a * run(node.b.a, ctx)) / 100;
      return node.op === "+" ? a + part : a - part;
    }
    const b = run(node.b, ctx);
    switch (node.op) {
      case "+": return a + b;
      case "-": return a - b;
      case "*": return a * b;
      case "/": return b === 0 ? fail("Can't divide by zero") : a / b;
      case "mod": return b === 0 ? fail("Can't divide by zero") : a - b * Math.floor(a / b);
      case "^": return a ** b;
    }
    return fail("Something went wrong");
  }

  function evaluate(text, ctx = {}) {
    const v = run(parse(text), ctx);
    if (Number.isNaN(v)) fail("That has no real answer");
    if (!Number.isFinite(v)) fail("That number is too big");
    return v;
  }

  // For graphs: parse once, then call many times. Undefined points give NaN.
  function compile(text) {
    const tree = parse(text);
    return (x) => {
      try { const v = run(tree, { x, angle: "rad" }); return Number.isFinite(v) ? v : NaN; } catch { return NaN; }
    };
  }

  // Hides floating-point noise: 0.1 + 0.2 shows 0.3.
  const clean = (v) => (Number.isSafeInteger(v) ? v : Number(v.toPrecision(12)));

  function format(v, grouping = "in") {
    v = clean(v);
    if (Object.is(v, -0)) v = 0;
    const size = Math.abs(v);
    if (size && (size >= 1e15 || size < 1e-6)) return String(Number(v.toPrecision(10)).toExponential()).replace("e+", "e");
    const locale = grouping === "in" ? "en-IN" : "en-US";
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 12 }).format(v);
  }

  root.Engine = { evaluate, compile, format, clean, MathError };
  if (typeof module !== "undefined") module.exports = root.Engine;
})(typeof window !== "undefined" ? window : globalThis);
