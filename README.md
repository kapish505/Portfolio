# kapish505.tech

Kapish Bansal's portfolio. Astro, Three.js, GSAP and Lenis; every page is static HTML.

```bash
npm install
npm run data     # refresh GitHub stats into src/data/github.json
npm run dev
npm run build    # static site in dist/
```

Set `GITHUB_TOKEN` when running `npm run data` if GitHub rate-limits you; without it the script falls back to `scripts/cache/`.

## How it works
One WebGL network sits behind every page. Every shape is the same set of threads, so the network can morph from one shape to any other. As you scroll, it rebuilds into the structure behind each project. Each section sets the scene with three attributes:

- `data-palette="hydrawatch"`: the background, ink and accent colours, plus the shape. The palettes live in `src/scripts/site.ts`.
- `data-dim="0.14"`: fades the network behind full-width text.
- `data-preview="poec"` on a link: hovering it previews that project's network.

## Where things live
| What | File |
|---|---|
| Projects and case-study text | `src/data/projects.ts` |
| Scroll order, per-project labels and scene captions | `src/data/scenes.ts` |
| Name, email, links, résumé | `src/data/site.ts` |
| Network shapes and shaders | `src/scripts/scene.ts` |
| Scroll, colour, drag, ripple, previews, count-ups, clock | `src/scripts/site.ts` |
| Gooey pixel counter (About stats, 404) | `src/components/GooeyCounter.astro`, `src/scripts/gooey.ts` |
| Layout, header, base styles | `src/layouts/Layout.astro`, `src/styles/site.css` |

## Small things to find
- Drag empty space to spin the network.
- Click empty space to send a ripple through it.
- Double-click to scatter it.
- Hover a phrase in About to preview that project's network.
- Click the counter grid to see the next stat.
- Open the console.

## TODO (Kapish)
- [ ] LinkedIn URL in `src/data/site.ts`.
- [ ] Social share image at `public/og.png` (1200×630), then add the og:image tag in `Layout.astro`.
- [ ] Decide whether the public résumé should include your phone number.
