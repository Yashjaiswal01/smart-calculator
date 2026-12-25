const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluate, compile, format } = require("../js/engine.js");
const T = require("../js/tools.js");
const { understand } = require("../js/phrases.js");

const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${msg}: got ${a}, wanted ${b}`);

test("sums follow the usual order", () => {
  const cases = {
    "2+3*4": 14, "(2+3)*4": 20, "2^3^2": 512, "-2^2": -4, "(-2)^2": 4, "2^-1": 0.5, "10-4-3": 3, "8/4/2": 1,
    "2(3+4)": 14, "(1+2)(3+4)": 21, "2pi": 2 * Math.PI, "5!": 120, "3!!": 720, "2^3!": 64, "17 mod 5": 2, "-7 mod 3": 2,
    "2 × 3 ÷ 4": 1.5, "5 − 8": -3, "2**5": 32, "1.5e3+1": 1501, ".5+.5": 1, "1,00,000+1": 100001, "100,000*2": 200000,
    "2*-3": -6, "--5": 5, "(2+3": 5, "√16": 4, "√(9+16)": 5, "2sqrt(9)": 6, "2e": 2 * Math.E,
  };
  for (const [q, a] of Object.entries(cases)) near(evaluate(q), a, q);
});

test("percent works like a pocket calculator", () => {
  const cases = { "50%": 0.5, "200+10%": 220, "200-10%": 180, "200*10%": 20, "50+50+10%": 110, "200+(10%)": 200.1, "2500*18%": 450 };
  for (const [q, a] of Object.entries(cases)) near(evaluate(q), a, q);
});

test("functions, degrees and radians", () => {
  near(evaluate("sin(30)"), 0.5, "sin 30"); near(evaluate("sin 30 + 1"), 1.5, "no brackets");
  assert.equal(evaluate("sin(180)"), 0); assert.ok(Math.abs(evaluate("cos(90)")) < 1e-15);
  near(evaluate("sin(pi/2)", { angle: "rad" }), 1, "rad"); near(evaluate("asin(1)"), 90, "asin");
  near(evaluate("ln(e^2)+log(1000)"), 5, "logs"); near(evaluate("ans*2", { ans: 21 }), 42, "ans");
});

test("mistakes give a clear message", () => {
  const cases = {
    "1/0": /divide by zero/, "tan(90)": /undefined/, "tan(270)": /undefined/, "sqrt(-1)": /negative/, "ln(0)": /above 0/, "2.5!": /whole number/, "171!": /too big/,
    "2+": /Unfinished/, "2 3": /wrong place/, "2)": /extra \)/, "": /Type/, "hello": /understand/, "1,2": /understand/, "10^400": /too big/, "(-8)^0.5": /no real/, "x+1": /Graph/, "alert(1)": /understand/,
  };
  for (const [q, re] of Object.entries(cases)) assert.throws(() => evaluate(q), re, q);
});

test("answers are shown cleanly", () => {
  assert.equal(format(evaluate("0.1+0.2")), "0.3"); assert.equal(format(1234567.5), "12,34,567.5");
  assert.equal(format(1234567.5, "us"), "1,234,567.5"); assert.equal(format(2 ** 70), "1.180591621e21");
  assert.equal(format(123456789012345), "12,34,56,78,90,12,345"); assert.equal(format(-0), "0"); assert.equal(format(0.0000001), "1e-7");
});

test("graph functions leave gaps where undefined", () => {
  near(compile("x^2-4")(3), 5, "parabola"); assert.ok(Number.isNaN(compile("1/x")(0))); assert.ok(Number.isNaN(compile("sqrt(x)")(-1)));
});

test("plain-English sums", () => {
  const cases = {
    "18% GST on 2500": 2950, "2950 including 18% gst": 2500, "what is 15% of 640?": 96, "20% off ₹1,999": 1599.2, "split 1840 between 4": 460,
    "split 1000 between 4 people with 10% tip": 275, "increase 80 by 25%": 100, "reduce 80 by 25 percent": 60, "45 is what percent of 60": 75,
    "percentage change from 80 to 100": 25, "average of 10, 20 and 60": 30, "average of 10,20,60": 30, "sum of 1 2 3": 6, "5 km to miles": 5 / 1.609344, "100 f to c": 340 / 9,
    "10 ft in cm": 304.8, "2 lakh plus 50k": 250000, "1.5 crore / 3": 5000000, "square root of 144": 12, "5 squared": 25, "12 times 12": 144, "factorial of 5": 120,
  };
  for (const [q, a] of Object.entries(cases)) near((understand(q) || {}).value, a, q);
  assert.equal(understand("emi 5 lakh at 9% for 5 years").value.toFixed(2), "10379.18");
  for (const q of ["sin(30)", "2+2", "hello", "5 km to kg", "split 100 between 0"]) assert.equal(understand(q), null, q);
});

test("money tools", () => {
  const e = T.emi(500000, 9, 60);
  near(Math.round(e.monthly * 100) / 100, 10379.18, "emi"); near(e.total - e.interest, 500000, "principal");
  near(T.emi(1200, 0, 12).monthly, 100, "no interest");
  near(T.gst(1180, 18, true).base, 1000, "gst included"); near(T.gst(1000, 18).half, 90, "cgst");
});

test("age handles month ends and leap days", () => {
  const pick = (a, b) => { const r = T.age(a, b); return [r.years, r.months, r.days, r.untilBirthday]; };
  assert.deepEqual(pick("2005-03-15", "2026-12-25"), [21, 9, 10, 80]);
  assert.deepEqual(pick("2004-02-29", "2026-02-28"), [22, 0, 0, 0]);
  assert.deepEqual(pick("2020-01-31", "2020-03-01"), [0, 1, 1, 336]);
  assert.equal(T.age("2000-01-01", "2000-01-31").totalDays, 30);
  assert.equal(T.age("2030-01-01", "2026-01-01"), null);
});

test("every unit converts there and back", () => {
  for (const [kind, units] of Object.entries(T.UNITS)) {
    for (const a of Object.keys(units)) for (const b of Object.keys(units)) near(T.convert(kind, T.convert(kind, 37, a, b), b, a), 37, `${a} ${b}`);
  }
  near(T.convert("Temperature", -40, "c", "f"), -40, "-40");
});
