// One WebGL scene for the whole page: a network of threads that rebuilds itself into the structure behind each project.
// Every shape is made of the same M chains of L points, so any shape can morph into any other.
import * as THREE from "three";

export type Palette = { bg: string; ink: string; hot: string };

const L = 28;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

type Shape = { pos: Float32Array; hot: Float32Array };
type Gen = (M: number, r: () => number) => Shape;

function make(M: number, fill: (c: number, put: (i: number, x: number, y: number, z: number) => void) => number): Shape {
  const pos = new Float32Array(M * L * 3);
  const hot = new Float32Array(M * L);
  for (let c = 0; c < M; c++) {
    const h = fill(c, (i, x, y, z) => {
      const k = (c * L + i) * 3;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
    });
    hot.fill(h, c * L, c * L + L);
  }
  return { pos, hot };
}

// 0 · Hero: a loose ball of fibres (a network, nothing specific yet).
const fibres: Gen = (M, r) =>
  make(M, (c, put) => {
    const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(u).normalize();
    const rad = 1.55 + r() * 0.35;
    const a0 = r() * Math.PI * 2;
    const span = 0.9 + r() * 1.6;
    for (let i = 0; i < L; i++) {
      const a = a0 + (i / (L - 1)) * span;
      const w = 1 + Math.sin(a * 3 + c) * 0.04;
      put(i, (Math.cos(a) * u.x + Math.sin(a) * v.x) * rad * w, (Math.cos(a) * u.y + Math.sin(a) * v.y) * rad * w, (Math.cos(a) * u.z + Math.sin(a) * v.z) * rad * w);
    }
    return r() < 0.06 ? 1 : 0;
  });

// 1 · HydraWatch: a city pipe network on a tilted plane; pipes near the leak glow.
const pipes: Gen = (M, r) => {
  const g = 0.28, leak = [0.55, 0.25];
  return make(M, (_c, put) => {
    let x = Math.round((r() * 4.2 - 2.1) / g) * g, y = Math.round((r() * 3 - 1.5) / g) * g;
    let dx = r() < 0.5 ? g : 0, dy = dx ? 0 : g;
    if (r() < 0.5) { dx = -dx; dy = -dy; }
    let mx = 0, my = 0;
    const per = 4;
    for (let i = 0; i < L; i++) {
      if (i % per === 0 && i > 0) {
        x += dx; y += dy;
        if (r() < 0.35) [dx, dy] = r() < 0.5 ? [dy, -dx] : [-dy, dx];
        if (Math.abs(x + dx) > 2.2) dx = -dx;
        if (Math.abs(y + dy) > 1.6) dy = -dy;
      }
      const f = (i % per) / per;
      const px = x + dx * f, py = y + dy * f;
      mx += px; my += py;
      put(i, px * 0.92, -0.1 + py * 0.72, py * 0.55);
    }
    mx /= L; my /= L;
    return Math.hypot(mx - leak[0], my - leak[1]) < 0.55 ? 1 : 0;
  });
};

// 2 · PoEC: a transaction graph between wallet hubs; one circular-trading loop glows.
const ledger: Gen = (M, r) => {
  const hubs = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + r() * 0.4, rad = 0.7 + r() * 1.2;
    return new THREE.Vector3(Math.cos(a) * rad, (r() - 0.5) * 1.6, Math.sin(a) * rad * 0.8);
  });
  const loop = [0, 3, 6, 9];
  return make(M, (c, put) => {
    let a: number, b: number, hot = 0;
    if (c < 32) { const k = c % 4; a = loop[k]; b = loop[(k + 1) % 4]; hot = 1; }
    else { a = Math.floor(r() * 14); b = (a + 1 + Math.floor(r() * 13)) % 14; }
    const A = hubs[a], B = hubs[b];
    const mid = A.clone().add(B).multiplyScalar(0.5).add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(hot ? 0.25 : 0.9));
    for (let i = 0; i < L; i++) {
      const t = i / (L - 1), s = 1 - t;
      put(i, s * s * A.x + 2 * s * t * mid.x + t * t * B.x, s * s * A.y + 2 * s * t * mid.y + t * t * B.y, s * s * A.z + 2 * s * t * mid.z + t * t * B.z);
    }
    return hot;
  });
};

// 3 · Hallmark: evidence streams spiral in to one output; a committee of three rings checks it.
const committee: Gen = (M, r) =>
  make(M, (c, put) => {
    if (c % 5 < 2) {
      const k = c % 3, ca = (k / 3) * Math.PI * 2;
      const cx = Math.cos(ca) * 1.05, cy = Math.sin(ca) * 1.05;
      const a0 = r() * Math.PI * 2, rad = 0.5 + r() * 0.08;
      for (let i = 0; i < L; i++) {
        const a = a0 + (i / (L - 1)) * 2.6;
        put(i, cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, Math.sin(a * 2) * 0.15);
      }
      return 1;
    }
    const a0 = r() * Math.PI * 2, z0 = (r() - 0.5) * 2;
    for (let i = 0; i < L; i++) {
      const t = i / (L - 1), rad = 2.3 * (1 - t) + 0.02;
      const a = a0 + t * 2.4;
      put(i, Math.cos(a) * rad, Math.sin(a) * rad, z0 * (1 - t));
    }
    return 0;
  });

// 4 · IBEA: a shield dome over the pool; evacuation routes arc out to a safe harbour.
const shield: Gen = (M, r) =>
  make(M, (c, put) => {
    const R = 1.6;
    if (c % 7 === 0) {
      const a = (r() - 0.5) * 0.5;
      for (let i = 0; i < L; i++) {
        const t = i / (L - 1);
        put(i, t * 2.6, -0.2 + Math.sin(t * Math.PI) * 1.4 + R * 0.5 * (1 - t), Math.sin(a) * t * 2);
      }
      return 1;
    }
    if (c % 7 === 1) {
      const rad = r() * R, a0 = r() * Math.PI * 2;
      for (let i = 0; i < L; i++) { const a = a0 + (i / (L - 1)) * 1.8; put(i, Math.cos(a) * rad, -0.7, Math.sin(a) * rad); }
      return 0;
    }
    const phi = r() * Math.PI * 2, th0 = r() * 0.4;
    for (let i = 0; i < L; i++) {
      const th = th0 + (i / (L - 1)) * (Math.PI / 2 - th0);
      put(i, Math.sin(th) * Math.cos(phi) * R, -0.7 + Math.cos(th) * R, Math.sin(th) * Math.sin(phi) * R);
    }
    return 0;
  });

// 5 · DNR: a double helix — a person's identity — with consent rungs lit.
const helix: Gen = (M, r) =>
  make(M, (c, put) => {
    if (c % 4 === 0) {
      const y = (r() - 0.5) * 3.8, a = y * 1.9;
      for (let i = 0; i < L; i++) {
        const t = i / (L - 1), x0 = Math.cos(a) * 0.85, z0 = Math.sin(a) * 0.85;
        put(i, x0 * (1 - 2 * t), y, z0 * (1 - 2 * t));
      }
      return Math.abs(Math.sin(y * 2.2)) > 0.92 ? 1 : 0;
    }
    const s = c % 2, y0 = (r() - 0.5) * 3.4, rad = 0.85 + (r() - 0.5) * 0.12, len = 0.5 + r() * 0.4;
    for (let i = 0; i < L; i++) {
      const y = y0 + (i / (L - 1)) * len, a = y * 1.9 + s * Math.PI;
      put(i, Math.cos(a) * rad, y, Math.sin(a) * rad);
    }
    return 0;
  });

// 6 · RDO: nested vaults; the inner key cube glows.
const vault: Gen = (M, r) => {
  const corners = [-1, 1];
  const edges: [number[], number[]][] = [];
  for (const a of corners) for (const b of corners) {
    edges.push([[-1, a, b], [1, a, b]], [[a, -1, b], [a, 1, b]], [[a, b, -1], [a, b, 1]]);
  }
  return make(M, (c, put) => {
    const layer = c % 3, s = [0.45, 0.95, 1.45][layer] + (r() - 0.5) * 0.03;
    const [A, B] = edges[Math.floor(r() * 12)];
    const j = () => (r() - 0.5) * 0.02;
    for (let i = 0; i < L; i++) {
      const t = i / (L - 1);
      put(i, (A[0] + (B[0] - A[0]) * t) * s + j(), (A[1] + (B[1] - A[1]) * t) * s + j(), (A[2] + (B[2] - A[2]) * t) * s + j());
    }
    return layer === 0 ? 1 : 0;
  });
};

const GENS = [fibres, pipes, ledger, committee, shield, helix, vault];
export const SHAPES = GENS.length;

const vert = /* glsl */ `
  attribute vec3 p0; attribute vec3 p1; attribute vec3 p2; attribute vec3 p3; attribute vec3 p4; attribute vec3 p5; attribute vec3 p6;
  attribute vec4 h0; attribute vec3 h1; attribute vec2 info;
  uniform float uW[7];
  uniform float uTime, uMorph, uSize, uDpr, uEnergy;
  uniform vec3 uMouse;
  uniform vec4 uRipple;
  varying float vHot, vPulse, vDepth, vRing;
  void main() {
    vec3 p = p0*uW[0] + p1*uW[1] + p2*uW[2] + p3*uW[3] + p4*uW[4] + p5*uW[5] + p6*uW[6];
    float hot = dot(h0, vec4(uW[0], uW[1], uW[2], uW[3])) + dot(h1, vec3(uW[4], uW[5], uW[6]));
    float s = info.y * 6.2831;
    vec3 dir = normalize(vec3(sin(s*1.3), cos(s*2.1), sin(s*3.7)) + 0.001);
    p += dir * uMorph * (0.9 + info.y);
    p += 0.025 * vec3(sin(uTime*0.7 + s + p.y*2.0), cos(uTime*0.6 + s + p.x*2.0), sin(uTime*0.5 + s));
    vec3 d = p - uMouse;
    p += normalize(d + 0.0001) * exp(-dot(d, d) * 2.5) * 0.35;
    float age = uTime - uRipple.w;
    vec3 rd = p - uRipple.xyz;
    float ring = exp(-pow(length(rd) - age * 3.0, 2.0) * 7.0) * exp(-age * 1.3) * step(0.0, age);
    p += normalize(rd + 0.0001) * ring * 0.3;
    vRing = ring;
    float ph = fract(info.x - uTime * (0.18 + uEnergy * 0.5) + info.y);
    vPulse = max(smoothstep(0.86, 1.0, ph), ring);
    vHot = clamp(hot, 0.0, 1.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDepth = clamp((-mv.z - 4.0) / 6.0, 0.0, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uDpr * (1.0 + vPulse * 1.8 + vHot * 0.7) * (7.0 / -mv.z);
  }
`;

const fragPoints = /* glsl */ `
  uniform vec3 uInk, uHot; uniform float uAlpha;
  varying float vHot, vPulse, vDepth, vRing;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    vec3 c = mix(uInk, uHot, clamp(max(vHot, vRing * 1.6), 0.0, 1.0));
    float a = smoothstep(0.5, 0.2, d) * (0.55 + vPulse * 0.45 + vHot * 0.3) * (1.0 - vDepth * 0.6) * uAlpha;
    gl_FragColor = vec4(c, a);
  }
`;

const fragLines = /* glsl */ `
  uniform vec3 uInk, uHot; uniform float uAlpha;
  varying float vHot, vPulse, vDepth, vRing;
  void main() {
    vec3 c = mix(uInk, uHot, clamp(max(vHot, vRing * 1.6), 0.0, 1.0));
    float a = (0.14 + vHot * 0.3 + vPulse * 0.35) * (1.0 - vDepth * 0.6) * uAlpha;
    gl_FragColor = vec4(c, a);
  }
`;

export function createScene(canvas: HTMLCanvasElement, opts: { mobile: boolean }) {
  const M = opts.mobile ? 140 : 240;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  const dpr = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 7.2);
  const group = new THREE.Group();
  scene.add(group);

  const shapes = GENS.map((g, i) => g(M, rng(505 + i * 97)));
  const geo = new THREE.BufferGeometry();
  shapes.forEach((s, i) => geo.setAttribute(`p${i}`, new THREE.BufferAttribute(s.pos, 3)));
  geo.setAttribute("position", geo.getAttribute("p0"));
  const N = M * L;
  const h0 = new Float32Array(N * 4), h1 = new Float32Array(N * 3), info = new Float32Array(N * 2);
  const r = rng(7);
  for (let c = 0; c < M; c++) {
    const seed = r();
    for (let i = 0; i < L; i++) {
      const n = c * L + i;
      for (let k = 0; k < 4; k++) h0[n * 4 + k] = shapes[k].hot[n];
      for (let k = 0; k < 3; k++) h1[n * 3 + k] = shapes[k + 4].hot[n];
      info[n * 2] = i / (L - 1);
      info[n * 2 + 1] = seed;
    }
  }
  geo.setAttribute("h0", new THREE.BufferAttribute(h0, 4));
  geo.setAttribute("h1", new THREE.BufferAttribute(h1, 3));
  geo.setAttribute("info", new THREE.BufferAttribute(info, 2));

  const lineGeo = new THREE.BufferGeometry();
  for (const name of Object.keys(geo.attributes)) lineGeo.setAttribute(name, geo.getAttribute(name));
  const idx: number[] = [];
  for (let c = 0; c < M; c++) for (let i = 0; i < L - 1; i++) idx.push(c * L + i, c * L + i + 1);
  lineGeo.setIndex(idx);
  // Bounds never change much; skip per-frame culling maths on morphing geometry.
  geo.boundingSphere = lineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);

  const uniforms = {
    uW: { value: [1, 0, 0, 0, 0, 0, 0] },
    uTime: { value: 0 },
    uMorph: { value: 1 },
    uSize: { value: opts.mobile ? 2.4 : 2.8 },
    uDpr: { value: dpr },
    uEnergy: { value: 0 },
    uMouse: { value: new THREE.Vector3(99, 99, 0) },
    uRipple: { value: new THREE.Vector4(0, 0, 0, -99) },
    uInk: { value: new THREE.Color() },
    uHot: { value: new THREE.Color() },
    uAlpha: { value: opts.mobile ? 0.5 : 1 },
  };
  const common = { uniforms, vertexShader: vert, transparent: true, depthWrite: false };
  group.add(new THREE.LineSegments(lineGeo, new THREE.ShaderMaterial({ ...common, fragmentShader: fragLines })));
  group.add(new THREE.Points(geo, new THREE.ShaderMaterial({ ...common, fragmentShader: fragPoints })));

  const bg = new THREE.Color();
  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  return {
    uniforms,
    group,
    camera,
    setColors(b: THREE.Color, ink: THREE.Color, hot: THREE.Color) {
      bg.copy(b);
      renderer.setClearColor(bg, 1);
      uniforms.uInk.value.copy(ink);
      uniforms.uHot.value.copy(hot);
    },
    render() {
      renderer.render(scene, camera);
    },
  };
}
