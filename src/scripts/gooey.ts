// Canvas side of GooeyCounter: each lit pixel of a 5×7 digit is a block; between values the blocks
// fly to random cells, then settle into the next number. The SVG goo filter melts neighbours together.
const FONT: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};
const ROWS = 7;

type Block = { x: number; y: number; s: number; fx: number; fy: number; fs: number; mx: number; my: number; tx: number; ty: number; ts: number; delay: number };

function cellsFor(n: number, cols: number) {
  const str = String(n);
  const width = str.length * 5 + (str.length - 1);
  const x0 = Math.floor((cols - width) / 2);
  const out: [number, number][] = [];
  [...str].forEach((ch, d) =>
    FONT[ch].forEach((row, y) => [...row].forEach((bit, x) => bit === "1" && out.push([x0 + d * 6 + x, y]))),
  );
  return out;
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function mountGoo(root: HTMLElement) {
  const items: { value: number; label: string }[] = JSON.parse(root.dataset.goo || "[]");
  const digits = Number(root.dataset.cols || 3);
  const COLS = digits * 6 - 1;
  const auto = root.dataset.auto === "1";
  const stage = root.querySelector<HTMLElement>("[data-goo-stage]")!;
  const canvas = stage.querySelector("canvas")!;
  const ctx = canvas.getContext("2d")!;
  const label = root.querySelector<HTMLElement>("[data-goo-label]");
  const dots = [...root.querySelectorAll<HTMLButtonElement>("[data-goo-go]")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const ROWS_PAD = 0.3; // half a row of breathing room top and bottom
  stage.style.aspectRatio = `${COLS} / ${ROWS + ROWS_PAD * 2}`;
  stage.style.backgroundSize = `calc(100% / ${COLS}) calc(100% / ${ROWS + ROWS_PAD * 2})`;

  const pool = Math.max(...items.map((it) => cellsFor(it.value, COLS).length));
  const rand = (n: number) => Math.floor(Math.random() * n);
  const blocks: Block[] = Array.from({ length: pool }, () => {
    const x = rand(COLS), y = rand(ROWS);
    return { x, y, s: 0, fx: x, fy: y, fs: 0, mx: x, my: y, tx: x, ty: y, ts: 0, delay: 0 };
  });

  let index = 0, start = 0, dur = 1300, running = false, timer = 0;

  function go(i: number, instant = false) {
    index = (i + items.length) % items.length;
    const cells = cellsFor(items[index].value, COLS).sort(() => Math.random() - 0.5);
    blocks.forEach((b, k) => {
      b.fx = b.x; b.fy = b.y; b.fs = b.s;
      b.mx = rand(COLS); b.my = rand(ROWS);
      const c = cells[k];
      if (c) { b.tx = c[0]; b.ty = c[1]; b.ts = 1; }
      else { b.tx = b.mx; b.ty = b.my; b.ts = 0; }
      b.delay = Math.random() * 0.25;
      if (instant) { b.x = b.tx; b.y = b.ty; b.s = b.ts; }
    });
    if (label) label.textContent = `${items[index].value.toLocaleString("en-IN")} ${items[index].label}`;
    dots.forEach((d, k) => d.classList.toggle("on", k === index));
    start = performance.now();
    if (instant) draw();
    else if (!running) { running = true; requestAnimationFrame(loop); }
    schedule();
  }

  function schedule() {
    clearTimeout(timer);
    if (auto && items.length > 1 && !reduce && visible) timer = window.setTimeout(() => go(index + 1), 3600);
  }

  function step(now: number) {
    let done = true;
    for (const b of blocks) {
      const t = Math.min(1, Math.max(0, ((now - start) / dur - b.delay) / (1 - 0.25)));
      if (t < 1) done = false;
      if (t < 0.45) {
        const k = ease(t / 0.45);
        b.x = b.fx + (b.mx - b.fx) * k; b.y = b.fy + (b.my - b.fy) * k;
        b.s = b.fs + (0.55 - b.fs) * k;
      } else {
        const k = easeIO((t - 0.45) / 0.55);
        b.x = b.mx + (b.tx - b.mx) * k; b.y = b.my + (b.ty - b.my) * k;
        b.s = 0.55 + (b.ts - 0.55) * k;
      }
    }
    return done;
  }

  function draw() {
    const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cw = w / COLS, ch = h / (ROWS + ROWS_PAD * 2);
    ctx.fillStyle = getComputedStyle(root).color;
    for (const b of blocks) {
      if (b.s <= 0.02) continue;
      const sw = cw * 0.96 * b.s, sh = ch * 0.96 * b.s;
      const cx = (b.x + 0.5) * cw, cy = (b.y + ROWS_PAD + 0.5) * ch;
      ctx.beginPath();
      ctx.roundRect(cx - sw / 2, cy - sh / 2, sw, sh, Math.min(sw, sh) * 0.18);
      ctx.fill();
    }
  }

  function loop(now: number) {
    const done = step(now);
    draw();
    if (done) { running = false; return; }
    requestAnimationFrame(loop);
  }

  stage.addEventListener("click", () => go(index + 1));
  dots.forEach((d, k) => d.addEventListener("click", () => go(k)));
  root.addEventListener("pointerenter", () => clearTimeout(timer));
  root.addEventListener("pointerleave", schedule);
  addEventListener("resize", draw);

  // Start scattered; assemble when first seen; pause the cycle off-screen.
  let visible = false, seen = false;
  blocks.forEach((b) => (b.s = 0.5));
  draw();
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !seen) { seen = true; go(0, reduce); }
    else schedule();
  }, { threshold: 0.4 }).observe(root);

  // Repaint while colours change with the page's sections.
  let lastColor = "";
  setInterval(() => {
    const c = getComputedStyle(root).color;
    if (c !== lastColor && !running) { lastColor = c; draw(); }
  }, 250);
}
