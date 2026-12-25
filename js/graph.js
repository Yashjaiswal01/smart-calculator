// Graph page: draws up to three functions on a canvas you can pan and zoom.
(function () {
  "use strict";
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");
  const inputs = [...document.querySelectorAll("#functions input")];
  const note = document.getElementById("graph-note");
  const trace = document.getElementById("trace");
  const START = { x: 0, y: 0, scale: 40 }; // centre of the view, pixels per unit
  let view = { ...START };
  let functions = [];
  let w = 0, h = 0, queued = false;

  const toX = (px) => view.x + (px - w / 2) / view.scale;
  const toPx = (x) => w / 2 + (x - view.x) * view.scale;
  const toPy = (y) => h / 2 - (y - view.y) * view.scale;
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const label = (v) => String(Number(v.toPrecision(6)));

  function read() {
    const problems = [];
    functions = inputs.map((el, i) => {
      if (!el.value.trim()) return null;
      try { return Engine.compile(el.value); } catch (e) { problems.push(`Line ${i + 1}: ${e.message}`); return null; }
    });
    draw();
    note.textContent = problems.length ? problems.join("\n") : crossings();
  }

  // Finds where each curve crosses the x-axis on screen, by bisection.
  function crossings() {
    return functions.map((f, i) => {
      if (!f || !w) return null;
      const roots = [];
      const add = (r) => {
        r = Math.abs(r) < 1e-9 ? 0 : r;
        if (!roots.some((q) => Math.abs(q - r) < 1.5 / view.scale)) roots.push(r);
      };
      for (let px = 0; px < w; px++) {
        let a = toX(px), b = toX(px + 1), fa = f(a);
        const fb = f(b);
        if (fa === 0) { add(a); continue; }
        if (!(fa * fb < 0)) continue;
        for (let n = 0; n < 60; n++) {
          const m = (a + b) / 2, fm = f(m);
          if (fa * fm <= 0) b = m; else { a = m; fa = fm; }
        }
        if (Math.abs(f(a)) < 1e-6) add(a); // skips jumps such as tan(x)
      }
      if (!roots.length) return null;
      const shown = roots.slice(0, 6).map((r) => label(Number(r.toFixed(4)))).join(", ");
      return `Line ${i + 1} crosses zero at x = ${shown}${roots.length > 6 ? " and more" : ""}`;
    }).filter(Boolean).join("\n");
  }

  function draw() {
    queued = false;
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const dpr = window.devicePixelRatio || 1;
    w = box.width; h = box.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const raw = 70 / view.scale, pow = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].find((m) => m * pow >= raw) * pow;
    const axisX = Math.min(Math.max(toPy(0), 0), h - 20), axisY = Math.min(Math.max(toPx(0), 0), w - 44);
    ctx.font = "13px Hind, sans-serif"; ctx.lineWidth = 1;
    const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    ctx.strokeStyle = css("--rule"); ctx.fillStyle = css("--soft");
    for (let n = Math.ceil(toX(0) / step); n * step <= toX(w); n++) {
      line(toPx(n * step), 0, toPx(n * step), h);
      if (n) ctx.fillText(label(n * step), toPx(n * step) + 4, axisX + 15);
    }
    const low = view.y - h / 2 / view.scale, high = view.y + h / 2 / view.scale;
    for (let n = Math.ceil(low / step); n * step <= high; n++) {
      line(0, toPy(n * step), w, toPy(n * step));
      if (n) ctx.fillText(label(n * step), axisY + 5, toPy(n * step) - 4);
    }
    ctx.strokeStyle = css("--axis"); ctx.lineWidth = 1.5;
    line(0, toPy(0), w, toPy(0)); line(toPx(0), 0, toPx(0), h);

    ctx.lineWidth = 2.75; ctx.lineJoin = "round";
    functions.forEach((f, i) => {
      if (!f) return;
      ctx.strokeStyle = css(`--g${i}`);
      ctx.beginPath();
      let last = null;
      for (let px = 0; px <= w; px += 0.5) {
        const y = f(toX(px));
        if (Number.isNaN(y)) { last = null; continue; }
        const py = Math.min(Math.max(toPy(y), -4 * h), 5 * h);
        // A leap from one side of the screen to the other is a break, not a line.
        const jump = last !== null && ((last < 0 && py > h) || (last > h && py < 0));
        if (last === null || jump) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        last = py;
      }
      ctx.stroke();
    });
  }

  function redraw() {
    trace.hidden = true;
    if (!queued) { queued = true; requestAnimationFrame(draw); }
    clearTimeout(redraw.timer);
    redraw.timer = setTimeout(read, 200);
  }
  function zoom(by, px = w / 2, py = h / 2) {
    const scale = Math.min(Math.max(view.scale * by, 0.001), 1e6);
    const x = toX(px), y = view.y + (h / 2 - py) / view.scale;
    view = { scale, x: x - (px - w / 2) / scale, y: y - (h / 2 - py) / scale };
    redraw();
  }

  const pointers = new Map();
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, spot(e)); });
  canvas.addEventListener("pointermove", (e) => {
    const now = spot(e), was = pointers.get(e.pointerId);
    if (!was) return showTrace(now);
    const others = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    pointers.set(e.pointerId, now);
    if (others.length) {
      const o = others[0], dist = (p) => Math.hypot(p.x - o.x, p.y - o.y) || 1;
      zoom(dist(now) / dist(was), (now.x + o.x) / 2, (now.y + o.y) / 2);
    } else {
      view.x -= (now.x - was.x) / view.scale; view.y += (now.y - was.y) / view.scale;
      redraw();
    }
  });
  for (const name of ["pointerup", "pointercancel"]) canvas.addEventListener(name, (e) => pointers.delete(e.pointerId));
  canvas.addEventListener("pointerleave", () => { trace.hidden = true; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); const p = spot(e); zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (move) { view.x += (move[0] * 40) / view.scale; view.y += (move[1] * 40) / view.scale; redraw(); }
    else if (e.key === "+" || e.key === "=") zoom(1.3);
    else if (e.key === "-") zoom(1 / 1.3);
    else return;
    e.preventDefault();
  });

  function showTrace(p) {
    const x = toX(p.x);
    let best = null;
    functions.forEach((f, i) => {
      if (!f) return;
      const y = f(x), gap = Math.abs(toPy(y) - p.y);
      if (gap < 30 && (!best || gap < best.gap)) best = { y, gap, i };
    });
    trace.hidden = !best;
    if (!best) return;
    trace.textContent = `x ${label(Number(x.toPrecision(4)))}, y ${label(Number(best.y.toPrecision(4)))}`;
    trace.style.borderColor = css(`--g${best.i}`);
    trace.style.left = `${Math.min(p.x + 14, w - trace.offsetWidth - 8)}px`;
    trace.style.top = `${Math.max(toPy(best.y) - 42, 6)}px`;
  }

  document.getElementById("functions").addEventListener("input", read);
  document.getElementById("functions").addEventListener("submit", (e) => e.preventDefault());
  document.getElementById("zoom-in").onclick = () => zoom(1.5);
  document.getElementById("zoom-out").onclick = () => zoom(1 / 1.5);
  document.getElementById("zoom-reset").onclick = () => { view = { ...START }; redraw(); };
  new ResizeObserver(read).observe(canvas);
  window.Graph = { redraw: read };
})();
