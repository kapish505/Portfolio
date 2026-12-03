// Drives the page: scroll-linked network morphs, colour per section, and the small interactive details.
import Lenis from "lenis";
import gsap from "gsap";
import * as THREE from "three";
import { createScene, SHAPES } from "./scene";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const mobile = matchMedia("(max-width: 900px)").matches;
const fine = matchMedia("(pointer: fine)").matches;
const root = document.documentElement;

// [background, network ink, accent]. Quiet neutrals that alternate light/dark; goal-lamp red is the only colour.
export const PALETTES: Record<string, [string, string, string]> = {
  home: ["#ecebe6", "#1a1a1e", "#ff3b1f"],
  hydrawatch: ["#111618", "#a3adb0", "#ff4d2e"],
  poec: ["#e7e4db", "#2a2a2e", "#ff3b1f"],
  hallmark: ["#161614", "#b4b1a7", "#ff4d2e"],
  ibea: ["#dfdfdb", "#1f2124", "#ff3b1f"],
  dnr: ["#ebe5df", "#2b2421", "#ff3b1f"],
  rdo: ["#0f0f10", "#c9c9c9", "#ff4d2e"],
};
const SHAPE_OF: Record<string, number> = { home: 0, hydrawatch: 1, poec: 2, hallmark: 3, ibea: 4, dnr: 5, rdo: 6 };

const col = (h: string) => new THREE.Color(h);
const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

type Stop = { el: HTMLElement; shape: number; dim: number; bg: THREE.Color; ink: THREE.Color; hot: THREE.Color; label: string; caption: string };
const stopFor = (el: HTMLElement): Stop => {
  const key = el.dataset.palette || "home";
  const p = PALETTES[key];
  return {
    el,
    shape: el.dataset.scene ? Number(el.dataset.scene) : SHAPE_OF[key] ?? 0,
    dim: Number(el.dataset.dim || 1),
    bg: col(p[0]),
    ink: col(p[1]),
    hot: col(p[2]),
    label: el.dataset.label || "",
    caption: el.dataset.caption || "",
  };
};
const stops = [...document.querySelectorAll<HTMLElement>("[data-palette]")].map(stopFor);

const canvas = document.querySelector<HTMLCanvasElement>("#scene");
if (canvas && stops.length) run(canvas);

function run(canvas: HTMLCanvasElement) {
  const S = createScene(canvas, { mobile });
  const lenis = reduce ? null : new Lenis({ lerp: 0.09 });
  (window as any).__lenis = lenis;
  const tmp = { bg: new THREE.Color(), ink: new THREE.Color(), hot: new THREE.Color() };
  const DARK = "#141416", LIGHT = "#f1f0ec";
  const offsetX = mobile ? 0 : Number(document.body.dataset.sceneX ?? 1.6);
  const baseScatter = Number(document.body.dataset.scatter || 0);

  // ---- pointer: hover push, drag to spin, click to ping ----
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, on: false };
  const spin = { x: 0, y: 0, vx: 0, vy: 0, dragging: false, moved: 0, lx: 0, ly: 0, down: 0 };
  const isEmpty = (t: EventTarget | null) => {
    const el = t as HTMLElement | null;
    if (!el || !(el instanceof Element)) return false;
    if (el.closest("a, button, input, textarea, img, h1, h2, h3, p, li, dl, dt, dd, figure, .shot, .card, pre, code")) return false;
    return true;
  };
  addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    mouse.on = e.pointerType === "mouse";
    if (spin.dragging) {
      const dx = e.clientX - spin.lx, dy = e.clientY - spin.ly;
      spin.lx = e.clientX; spin.ly = e.clientY;
      spin.moved += Math.abs(dx) + Math.abs(dy);
      // On touch, a moving finger means scrolling, so it never spins the network.
      if (e.pointerType === "mouse") {
        spin.vy = dx * 0.006; spin.vx = dy * 0.004;
        spin.y += spin.vy; spin.x += spin.vx;
      }
    }
    hint(e);
  });
  addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !isEmpty(e.target)) return;
    spin.dragging = true; spin.moved = 0; spin.lx = e.clientX; spin.ly = e.clientY; spin.down = performance.now();
    if (e.pointerType === "mouse") root.classList.add("is-grabbing");
  });
  addEventListener("pointerup", (e) => {
    if (!spin.dragging) return;
    spin.dragging = false;
    root.classList.remove("is-grabbing");
    if (spin.moved < 6) {
      const held = performance.now() - spin.down;
      if (held > 650) WORDS["505"]();
      else { ping(e.clientX, e.clientY); tapped(); }
    } else {
      learned();
      if (spin.moved > 2600) say(pick(SPIN_LINES));
    }
  });

  addEventListener("pointercancel", () => {
    spin.dragging = false;
    root.classList.remove("is-grabbing");
  });
  // Three quick taps on empty space: the network blows apart (works on phones, where there's no keyboard).
  let taps: number[] = [];
  function tapped() {
    const t = performance.now();
    taps = [...taps.filter((x) => t - x < 900), t];
    if (taps.length >= 3) {
      taps = [];
      say("Triple ping. That's basically a DDoS for a graph this size.");
      if (!reduce) gsap.timeline().to(burst, { m: 1.5, duration: 0.35 }).to(burst, { m: 0, duration: 2, ease: "expo.out" });
    }
  }

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  const toLocal = (cx: number, cy: number) => {
    ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1), S.camera);
    return ray.ray.intersectPlane(plane, hit) ? S.group.worldToLocal(hit.clone()) : null;
  };
  function ping(cx: number, cy: number) {
    const p = toLocal(cx, cy);
    if (!p) return;
    S.uniforms.uRipple.value.set(p.x, p.y, p.z, S.uniforms.uTime.value);
    learned();
    if (++pings % 5 === 0) say(pick(PING_LINES));
  }
  function pingCentre() {
    ping(innerWidth / 2 + (mobile ? 0 : innerWidth * 0.18), innerHeight * (mobile ? 0.31 : 0.5));
  }

  // A small label that follows the cursor over empty space until the visitor has tried it once.
  const tip = document.querySelector<HTMLElement>("[data-hint]");
  let taught = sessionStorage.getItem("kb-taught") === "1";
  function learned() {
    if (taught) return;
    taught = true;
    sessionStorage.setItem("kb-taught", "1");
    tip?.classList.remove("on");
  }
  function hint(e: PointerEvent) {
    if (!tip || taught || !fine || reduce) return;
    const show = isEmpty(e.target) && !spin.dragging;
    tip.classList.toggle("on", show);
    tip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
  }

  // Double-click empty space: the network flies apart and pulls itself back together.
  const burst = { m: reduce ? 0 : 1 };
  gsap.to(burst, { m: 0, duration: 2.4, ease: "expo.out", delay: 0.15 });
  addEventListener("dblclick", (e) => {
    if (!isEmpty(e.target) || reduce) return;
    gsap.timeline().to(burst, { m: 1.4, duration: 0.35, ease: "power2.out" }).to(burst, { m: 0, duration: 1.8, ease: "expo.out" });
    if (++rebuilds === 3) say("Rebuilt the graph three times. Still no cycles, promise.");
  });

  // ---- Hidden extras. Nothing here is announced on the page; the console drops a hint. ----
  const quip = { text: "", until: 0, rush: 0 };
  let pings = 0, rebuilds = 0;
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  function say(text: string, ms = 4200) {
    quip.text = text;
    quip.until = performance.now() + ms;
  }
  function rush(ms = 2400) {
    gsap.killTweensOf(quip);
    gsap.timeline().to(quip, { rush: 1.6, duration: 0.3 }).to(quip, { rush: 0, duration: ms / 1000, ease: "power2.out" });
  }
  const PING_LINES = [
    "Ping. Pong. 0% packet loss.",
    "ACK received.",
    "That one made it all the way to localhost and back.",
    "Five pings. The network is starting to recognise you.",
    "No packets were harmed in the making of this ripple.",
  ];
  const SPIN_LINES = [
    "Careful, this graph isn't load-balanced for that.",
    "Spun up. Not to be confused with a spin-up.",
    "Dizzy nodes, same edges. Graphs are good like that.",
  ];
  const WORDS: Record<string, () => void> = {
    "505": () => { say("505: the last track on Favourite Worst Nightmare. Hence the handle.", 6000); rush(3600); pingCentre(); },
    hockey: () => { say("Three national titles. Still can't skate around a merge conflict.", 6000); pingCentre(); },
    sudo: () => say("Nice try. Permission denied."),
    hello: () => { say("Hello back. The email's at the bottom, I promise I reply."); pingCentre(); },
    hire: () => { say("Good instinct. Scroll to the bottom and say hello.", 5000); rush(); },
    coffee: () => say("Brewing… 418: I'm a teapot."),
  };
  const KONAMI = "ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a";
  let typed = "", keys: string[] = [];
  addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (e.metaKey || e.ctrlKey || e.altKey || t.closest?.("input, textarea, [contenteditable]")) return;
    keys = [...keys, e.key].slice(-10);
    if (keys.join(" ") === KONAMI) {
      keys = [];
      say("Cheat code accepted. Nothing unlocked, but the graph is impressed.", 5000);
      rush(4000);
      if (!reduce) gsap.timeline().to(burst, { m: 1.6, duration: 0.4 }).to(burst, { m: 0, duration: 2.2, ease: "expo.out" });
      return;
    }
    if (e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-12);
    for (const w in WORDS) if (typed.endsWith(w)) { typed = ""; WORDS[w](); break; }
  });

  // Sit still long enough and the network checks on you.
  let idleTimer = 0;
  const resetIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => say("Still there? Keeping the connection alive.", 5000), 45000);
  };
  ["pointermove", "keydown", "scroll", "touchstart"].forEach((ev) => addEventListener(ev, resetIdle, { passive: true }));
  resetIdle();

  // Switch tabs and the title notices.
  const realTitle = document.title;
  document.addEventListener("visibilitychange", () => {
    document.title = document.hidden ? "Packet lost. Come back?" : realTitle;
  });

  // Hovering a link that leads to another project previews that project's network.
  const preview = { stop: null as Stop | null, amt: 0, target: 0 };
  document.querySelectorAll<HTMLElement>("[data-preview]").forEach((el) => {
    const probe = document.createElement("i");
    probe.dataset.palette = el.dataset.preview!;
    const s = stopFor(probe);
    el.addEventListener("pointerenter", () => { preview.stop = s; preview.target = 1; });
    el.addEventListener("pointerleave", () => (preview.target = 0));
  });

  // Hovering a project title speeds its signals up.
  let energy = 0, energyTarget = 0;
  document.querySelectorAll("[data-energy]").forEach((el) => {
    el.addEventListener("pointerenter", () => (energyTarget = 1));
    el.addEventListener("pointerleave", () => (energyTarget = 0));
  });

  function where() {
    // A section "holds" while the middle of the screen is inside it (minus half a screen at each end),
    // and morphs into the next one across the gap. Tall pinned sections stay put the whole way through.
    const mid = innerHeight / 2, half = innerHeight / 2;
    const spans = stops.map((st) => {
      const r = st.el.getBoundingClientRect();
      const pad = Math.min(r.height / 2, half);
      return [r.top + pad, r.bottom - pad];
    });
    let i = 0;
    for (let k = 0; k < stops.length; k++) if (spans[k][0] <= mid) i = k;
    const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)];
    if (a === b || mid <= spans[i][1]) return { a, b: a, t: 0 };
    const from = spans[i][1], to = spans[i + 1][0];
    return { a, b, t: smooth(0.15, 0.85, (mid - from) / Math.max(1, to - from)) };
  }

  // Section dots on the right edge.
  const dotWrap = document.querySelector<HTMLElement>("[data-dots]");
  const dotTargets = [...document.querySelectorAll<HTMLElement>("[data-dot]")];
  const dots = dotTargets.map((el) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", el.dataset.dot!);
    b.innerHTML = `<span class="dot-l mono">${el.dataset.dot}</span>`;
    b.addEventListener("click", () => (lenis ? lenis.scrollTo(el, { duration: 1.4 }) : el.scrollIntoView({ behavior: "smooth" })));
    dotWrap?.appendChild(b);
    return b;
  });
  const markDots = () => {
    const mid = innerHeight / 2;
    let on = 0;
    dotTargets.forEach((el, k) => { if (el.getBoundingClientRect().top <= mid) on = k; });
    dots.forEach((d, k) => d.classList.toggle("on", k === on));
  };

  const progress = document.querySelector<HTMLElement>("[data-progress]");
  const whereEl = document.querySelector<HTMLElement>("[data-where]");
  const cap = document.querySelector<HTMLElement>("[data-caption-out]");
  let shownLabel = "", shownCap = cap?.textContent || "";

  // Phones: the network sits inside "stage" gaps in the page and moves with them, so it never
  // sits behind text you're reading. Between stages it fades to a faint texture.
  const stages = [...document.querySelectorAll<HTMLElement>("[data-stage]")];
  let vis = 1, lastY = scrollY, stageY = 0.9;
  const HALF_H = 2.27; // half the visible height at z=0 (fov 35°, camera z 7.2)
  const stageState = () => {
    const vh = innerHeight;
    if (!stages.length) return { v: 0.12, y: 0 }; // pages without stages (404) keep a faint backdrop
    let best: DOMRect | null = null, v = 0;
    for (const st of stages) {
      const r = st.getBoundingClientRect();
      const o = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) / r.height;
      if (o > v) { v = o; best = r; }
    }
    // Centre the network a little above the stage's middle, leaving room for its caption.
    const cy = best ? best.top + best.height * 0.42 : vh * 0.3;
    return { v: smooth(0.5, 0.95, v), y: HALF_H * (1 - (2 * Math.min(vh * 1.2, Math.max(-vh * 0.2, cy))) / vh) };
  };
  if (mobile) S.group.scale.setScalar(0.4);

  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  let themeHex = "";

  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    lenis?.raf(now);

    const { a, b, t } = where();
    preview.amt += (preview.target - preview.amt) * Math.min(1, dt * 5);
    const w = new Array(SHAPES).fill(0);
    const keep = 1 - preview.amt;
    w[a.shape] += (1 - t) * keep;
    w[b.shape] += t * keep;
    if (preview.stop) w[preview.stop.shape] += preview.amt;
    S.uniforms.uW.value = w;
    const morph = a.shape === b.shape ? 0 : Math.sin(t * Math.PI) * 0.5;
    S.uniforms.uMorph.value = Math.max(burst.m, baseScatter, morph, Math.sin(preview.amt * Math.PI) * 0.35);

    // Colours switch over a shorter stretch than the shape so there's no long muddy middle.
    const tc = smooth(0.3, 0.7, t);
    tmp.bg.copy(a.bg).lerp(b.bg, tc);
    tmp.ink.copy(a.ink).lerp(b.ink, tc);
    tmp.hot.copy(a.hot).lerp(b.hot, tc);
    S.setColors(tmp.bg, tmp.ink, tmp.hot);
    const dark = lum(tmp.bg) < 0.35;
    root.style.setProperty("--bg", `#${tmp.bg.getHexString()}`);
    root.style.setProperty("--fg", dark ? LIGHT : DARK);
    root.style.setProperty("--hot", `#${tmp.hot.getHexString()}`);
    root.dataset.tone = dark ? "dark" : "light";
    const hex = `#${tmp.bg.getHexString()}`;
    if (themeMeta && hex !== themeHex) { themeHex = hex; themeMeta.content = hex; } // phone browser bar follows the section
    if (mobile) {
      const st = stageState();
      vis += (st.v - vis) * Math.min(1, dt * 6);
      stageY = st.y; // follow the page exactly, like the network is printed on it
      S.uniforms.uAlpha.value = 0.06 + 0.9 * vis;
    } else {
      S.uniforms.uAlpha.value = Math.max(a.dim + (b.dim - a.dim) * t, preview.amt * 0.55);
    }

    const cur = t < 0.5 ? a : b;
    if (whereEl && cur.label !== shownLabel) {
      shownLabel = cur.label;
      whereEl.textContent = cur.label;
      whereEl.classList.toggle("on", !!cur.label);
    }
    const want = now < quip.until ? quip.text : cur.caption;
    if (cap) {
      // Tuck the caption away once the footer is on screen so they don't overlap.
      const atEnd = scrollY + innerHeight > document.documentElement.scrollHeight - 160;
      cap.classList.toggle("away", atEnd);
      cap.classList.toggle("quip", now < quip.until);
    }
    if (cap && want && want !== shownCap) {
      shownCap = want;
      cap.classList.add("swap");
      setTimeout(() => { cap.textContent = shownCap; cap.classList.remove("swap"); }, 300);
    }
    markDots();
    if (progress) {
      const max = document.documentElement.scrollHeight - innerHeight;
      progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    }

    energy += (Math.max(energyTarget, quip.rush) - energy) * Math.min(1, dt * 4);
    S.uniforms.uEnergy.value = energy;
    if (!reduce) S.uniforms.uTime.value += dt;
    const time = S.uniforms.uTime.value;

    if (mobile) {
      // Scrolling gives the network a gentle turn, since a finger can't drag it.
      spin.vy += Math.max(-40, Math.min(40, scrollY - lastY)) * 0.00018;
      lastY = scrollY;
    }
    if (!spin.dragging || mobile) {
      spin.vx *= 0.94; spin.vy *= 0.94;
      spin.x += spin.vx; spin.y += spin.vy;
      spin.x *= 0.985; // tilt eases back to level; the turn stays where it was left
    }
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 3);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 3);
    S.group.rotation.y = Math.sin(time * 0.12) * 0.35 + mouse.sx * 0.3 + spin.y;
    S.group.rotation.x = Math.sin(time * 0.09) * 0.08 - mouse.sy * 0.15 + spin.x;
    S.group.position.x = offsetX;
    if (mobile) S.group.position.y = stageY;

    if (mouse.on && !reduce) {
      const p = toLocal(((mouse.x + 1) / 2) * innerWidth, ((1 - mouse.y) / 2) * innerHeight);
      if (p) S.uniforms.uMouse.value.copy(p);
    }

    S.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Pause rendering work when the tab is hidden.
  document.addEventListener("visibilitychange", () => (last = performance.now()));
}

// ---------- page details (work without WebGL too) ----------

// Entrances: once, never on long body copy.
const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    io.unobserve(e.target);
  }),
  { threshold: 0.2 },
);
document.querySelectorAll("[data-rise]").forEach((el) => io.observe(el));

// Numbers count up the first time they appear, keeping their prefix/suffix and decimals.
const countIO = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    countIO.unobserve(e.target);
    const el = e.target as HTMLElement;
    const m = (el.textContent || "").match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
    if (!m || reduce) return;
    const [, pre, num, post] = m;
    const dec = num.includes(".") ? num.split(".")[1].length : 0;
    const o = { v: 0 };
    gsap.to(o, {
      v: Number(num), duration: 1.4, ease: "expo.out",
      onUpdate: () => (el.textContent = pre + o.v.toFixed(dec) + post),
    });
  }),
  { threshold: 0.6 },
);
document.querySelectorAll("[data-count]").forEach((el) => countIO.observe(el));

// Anchor links scroll smoothly.
document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) =>
  a.addEventListener("click", (e) => {
    const target = document.querySelector(a.getAttribute("href")!) as HTMLElement | null;
    if (!target) return;
    e.preventDefault();
    const l = (window as any).__lenis;
    l ? l.scrollTo(target, { duration: 1.6 }) : target.scrollIntoView();
  }),
);

// Local time in Jaipur, with a guess at what I'm doing.
const clock = document.querySelector("[data-clock]");
const tick = () => {
  if (!clock) return;
  const now = new Date();
  const t = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(now);
  const h = Number(t.slice(0, 2));
  const mood = h >= 2 && h < 8 ? "probably asleep" : h >= 22 || h < 2 ? "probably still coding" : "probably building something";
  clock.textContent = `${t} in Jaipur · ${mood}`;
};
tick();
setInterval(tick, 20000);

// Copy email.
document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((b) =>
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(b.dataset.copy!);
      const old = b.textContent;
      b.textContent = "Copied ✓";
      setTimeout(() => (b.textContent = old), 1400);
    } catch {}
  }),
);

// Buttons lean slightly toward the cursor.
if (fine && !reduce) {
  document.querySelectorAll<HTMLElement>(".pill, [data-magnet]").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
    });
    el.addEventListener("pointerleave", () => (el.style.transform = ""));
  });

  // Screenshots tilt toward the cursor.
  document.querySelectorAll<HTMLElement>(".shot").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateY(${x * 10}deg) rotateX(${-y * 8}deg) scale(1.02)`;
    });
    el.addEventListener("pointerleave", () => (el.style.transform = ""));
  });
}

// Decrypted text: labels unscramble from random glyphs the first time they appear.
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>";
const scrambleIO = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    scrambleIO.unobserve(e.target);
    if (reduce) return;
    const el = e.target as HTMLElement;
    const nodes: Text[] = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) nodes.push(walk.currentNode as Text);
    const finals = nodes.map((n) => n.data);
    const total = finals.reduce((a, f) => a + f.length, 0);
    const start = performance.now(), dur = 700 + total * 12;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      let seen = 0;
      nodes.forEach((n, k) => {
        n.data = [...finals[k]].map((ch) => {
          const pos = seen++ / total;
          if (ch === " " || pos < p) return ch;
          return GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }).join("");
      });
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }),
  { threshold: 0.6 },
);
document.querySelectorAll("[data-scramble]").forEach((el) => scrambleIO.observe(el));

// Spotlight: cards light up where the cursor is.
document.querySelectorAll<HTMLElement>("[data-spot]").forEach((el) =>
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  }),
);

// For people who open the console.
console.log(
  "%cHi, I'm Kapish.%c\nIf you're reading this, we'd probably get along. Say hello: bansalkapish5@gmail.com\nTry: drag the network, click empty space, double-click it.\nThe network also listens to the keyboard. Try my handle, or an old cheat code. Or hold it.",
  "font: 600 16px Geist, sans-serif",
  "font: 13px Geist, sans-serif",
);
