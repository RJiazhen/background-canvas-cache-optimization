# Background Canvas Cache Optimization

Interactive Canvas 2D demo comparing three drawing paths for stitched, mostly static backgrounds:

1. **A 无缓存** — per-item rounded clipping + high-quality resampling (no cache)
2. **B 单格缓存** — cell-only offscreen cache (rounded clip + resampling done once per poster cell)
3. **C 整行条带缓存** — offscreen cell bake + whole-row period strip cache

All paths render identical output at the same precision tier. Zoom below 2.5× uses the 320 px tier; zoom at or above 2.5× switches to 640 px. Path A works directly from the original master posters: every frame it rounds off the corners and dynamically downsamples to the current tier without using any pre-generated source image or cache. Paths B and C read pre-generated caches only. During preparation, each master poster is rounded and then downsampled into low and high precision cell caches, and row strips are assembled from those cell caches. Low and high precision cells and strips are cached side by side and reused directly when switching back and forth. All 12 poster cells and all row strips for both tiers are generated before the first frame, so runtime painting only reads the caches with no hit checks, lazy baking, strip budget, or miss fallback; disabling the strip toggle falls back to the pregenerated cell cache path.

## Tech stack

TypeScript source in `src/`, bundled by Vite through Vite+ (`vp`). Both HTML pages are built as multi-page entries into `dist/`.

## Run locally

```bash
vp install
vp dev
```

Build and preview the production bundle:

```bash
vp build
vp preview
```

## Deploy

The demo is deployed as Cloudflare Workers Static Assets from the Vite build output in `dist/`:

```bash
vp build
wrangler deploy
```

Online demo: https://background-canvas-cache-optimization.zc791.workers.dev/
