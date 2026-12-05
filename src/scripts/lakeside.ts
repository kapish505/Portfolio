// TypeScript bridge for the Go WebAssembly lakeside pixel simulation (public/lakeside.wasm).

export interface LakesideWasm {
  loopSec: number;
  fps: number;
  seasons: { summer: number; autumn: number; winter: number };
  step: (t: number, pw: number, ph: number, pixelDst: Uint8Array, seasonOverride?: number) => void;
}

declare global {
  interface Window {
    Go?: new () => { importObject: WebAssembly.Imports; run: (instance: WebAssembly.Instance) => Promise<void> };
    __lakesideWasm?: LakesideWasm;
  }
}

let wasmPromise: Promise<LakesideWasm> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      if (window.Go) resolve();
      else existing.addEventListener("load", () => resolve(), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

export function loadLakesideWasm(): Promise<LakesideWasm> {
  if (window.__lakesideWasm) return Promise.resolve(window.__lakesideWasm);
  if (wasmPromise) return wasmPromise;

  wasmPromise = (async () => {
    if (!window.Go) await loadScript("/wasm_exec.js");
    const GoCtor = window.Go;
    if (!GoCtor) throw new Error("Go Wasm runtime unavailable");

    const go = new GoCtor();
    let result: WebAssembly.WebAssemblyInstantiatedSource;
    if ("instantiateStreaming" in WebAssembly) {
      try {
        result = await WebAssembly.instantiateStreaming(fetch("/lakeside.wasm"), go.importObject);
      } catch {
        const bytes = await (await fetch("/lakeside.wasm")).arrayBuffer();
        result = await WebAssembly.instantiate(bytes, go.importObject);
      }
    } else {
      const bytes = await (await fetch("/lakeside.wasm")).arrayBuffer();
      result = await WebAssembly.instantiate(bytes, go.importObject);
    }

    void go.run(result.instance);
    if (!window.__lakesideWasm) throw new Error("Wasm module did not register __lakesideWasm");
    return window.__lakesideWasm;
  })();

  return wasmPromise;
}
