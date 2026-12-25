// Everyday sums: EMI, GST, discount, age and unit conversion.
(function (root) {
  "use strict";

  function emi(principal, yearlyRate, months) {
    const r = yearlyRate / 1200;
    const monthly = r === 0 ? principal / months : (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
    const total = monthly * months;
    return { monthly, total, interest: total - principal };
  }

  function gst(amount, rate, included) {
    const base = included ? amount / (1 + rate / 100) : amount;
    const tax = (base * rate) / 100;
    return { base, tax, half: tax / 2, total: base + tax };
  }

  function discount(price, percent) {
    const saved = (price * percent) / 100;
    return { saved, final: price - saved };
  }

  const DAY = 86400000;
  const utc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  function age(bornIso, onIso) {
    const b = utc(bornIso), on = utc(onIso);
    if (b > on) return null;
    const by = b.getUTCFullYear(), bm = b.getUTCMonth(), bd = b.getUTCDate();
    // Months fully completed; a birthday on the 31st counts on the last day of shorter months.
    const point = (n) => {
      const y = by + Math.floor((bm + n) / 12), m = (bm + n) % 12;
      return new Date(Date.UTC(y, m, Math.min(bd, daysIn(y, m))));
    };
    let n = (on.getUTCFullYear() - by) * 12 + on.getUTCMonth() - bm;
    if (point(n) > on) n--;
    let next = Math.floor(n / 12) + 1;
    if (n % 12 === 0 && +point(n) === +on) next = n / 12;
    return {
      years: Math.floor(n / 12), months: n % 12, days: Math.round((on - point(n)) / DAY),
      totalDays: Math.round((on - b) / DAY), untilBirthday: Math.round((point(next * 12) - on) / DAY),
    };
  }

  // Each unit: [name, size in the base unit, other spellings]
  const UNITS = {
    Length: { m: ["Metres", 1, "m metre metres meter meters"], km: ["Kilometres", 1000, "km kilometre kilometres kilometer kilometers kms"], cm: ["Centimetres", 0.01, "cm centimetre centimetres centimeter centimeters"], mm: ["Millimetres", 0.001, "mm millimetre millimetres millimeter millimeters"], mi: ["Miles", 1609.344, "mi mile miles"], yd: ["Yards", 0.9144, "yd yard yards"], ft: ["Feet", 0.3048, "ft foot feet"], in: ["Inches", 0.0254, "in inch inches"] },
    Weight: { kg: ["Kilograms", 1, "kg kgs kilo kilos kilogram kilograms"], g: ["Grams", 0.001, "g gm gms gram grams"], mg: ["Milligrams", 1e-6, "mg milligram milligrams"], q: ["Quintals", 100, "quintal quintals"], t: ["Tonnes", 1000, "tonne tonnes"], lb: ["Pounds", 0.45359237, "lb lbs pound pounds"], oz: ["Ounces", 0.028349523125, "oz ounce ounces"], tola: ["Tolas", 0.0116638038, "tola tolas"] },
    Temperature: { c: ["Celsius", null, "c °c celsius"], f: ["Fahrenheit", null, "f °f fahrenheit"], k: ["Kelvin", null, "kelvin"] },
    Area: { sqm: ["Square metres", 1, "sqm sq_m m2"], sqft: ["Square feet", 0.09290304, "sqft sq_ft ft2"], sqyd: ["Square yards (gaj)", 0.83612736, "sqyd sq_yd gaj"], acre: ["Acres", 4046.8564224, "acre acres"], ha: ["Hectares", 10000, "ha hectare hectares"], sqkm: ["Square kilometres", 1e6, "sqkm sq_km km2"] },
    Volume: { l: ["Litres", 1, "l litre litres liter liters"], ml: ["Millilitres", 0.001, "ml millilitre millilitres milliliter milliliters"], m3: ["Cubic metres", 1000, "m3"], gal: ["US gallons", 3.785411784, "gal gallon gallons"], cup: ["Metric cups", 0.25, "cup cups"] },
    Speed: { kmh: ["km per hour", 1 / 3.6, "kmh km/h kmph"], ms: ["Metres per second", 1, "m/s"], mph: ["Miles per hour", 0.44704, "mph"], kn: ["Knots", 1852 / 3600, "knot knots"] },
    Data: { mb: ["Megabytes", 1, "mb megabyte megabytes"], kb: ["Kilobytes", 0.001, "kb kilobyte kilobytes"], gb: ["Gigabytes", 1000, "gb gigabyte gigabytes"], tb: ["Terabytes", 1e6, "tb terabyte terabytes"], mib: ["Mebibytes (1024 KiB)", 1.048576, "mib"], gib: ["Gibibytes (1024 MiB)", 1073.741824, "gib"] },
    Time: { min: ["Minutes", 1, "min mins minute minutes"], s: ["Seconds", 1 / 60, "s sec secs second seconds"], h: ["Hours", 60, "h hr hrs hour hours"], d: ["Days", 1440, "day days"], wk: ["Weeks", 10080, "week weeks"] },
  };

  const LOOKUP = {};
  for (const [kind, units] of Object.entries(UNITS)) {
    for (const [id, u] of Object.entries(units)) for (const w of u[2].split(" ")) LOOKUP[w.replace("_", " ")] = { kind, id, name: u[0] };
  }

  const toC = { c: (v) => v, f: (v) => ((v - 32) * 5) / 9, k: (v) => v - 273.15 };
  const fromC = { c: (v) => v, f: (v) => (v * 9) / 5 + 32, k: (v) => v + 273.15 };

  function convert(kind, value, from, to) {
    if (kind === "Temperature") return fromC[to](toC[from](value));
    return (value * UNITS[kind][from][1]) / UNITS[kind][to][1];
  }

  root.Tools = { emi, gst, discount, age, convert, UNITS, LOOKUP };
  if (typeof module !== "undefined") module.exports = root.Tools;
})(typeof window !== "undefined" ? window : globalThis);
