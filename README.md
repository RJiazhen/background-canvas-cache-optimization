# Background Canvas Cache Optimization

Interactive Canvas 2D demo comparing three drawing paths for stitched, mostly static backgrounds:

1. Per-item rounded clipping + high-quality resampling
2. Direct draw from already-decoded images
3. Offscreen cell bake + whole-row period strip cache

It also includes a pre-cache demo for switching between composed scenes.

## Run locally

Open `index.html` directly in a browser, or serve the directory with any static file server.

## Deploy

The demo is deployed as Cloudflare Workers Static Assets:

```bash
wrangler deploy
```

Online demo: https://background-canvas-cache-optimization.zc791.workers.dev/
