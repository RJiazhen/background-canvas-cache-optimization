/**
 * 逐张绘制路径（A 无缓存）：每帧对每个可见副本从原始母图出发，
 * 先做圆角裁剪，再按当前精度档位动态下采样，最后直接绘制。
 */
import {
  CONFIG,
  bakeHeightForPrecision,
  createSurface,
  precisionForZoom,
  visibleCopyRange,
  wrap,
} from "./config";
import { getContext2d } from "./dom";
import type { Model, Precision, State } from "./types";

// 逐张路径复用的临时离屏画布，仅用于本帧的裁剪与下采样，不作为缓存保留。
let scratch: HTMLCanvasElement | null = null;

/** 返回原始母图；无缓存路径不使用准备阶段生成的分档缓存。 */
export function getImageData(poster: { id: string }, model: Model): HTMLCanvasElement | undefined {
  return model.images.get(poster.id);
}

/** 返回一张尺寸匹配临时画布，用于承载本轮圆角裁剪与下采样结果。 */
function getScratch(width: number, height: number): HTMLCanvasElement {
  if (scratch === null) scratch = createSurface(width, height);
  if (scratch.width !== width) scratch.width = width;
  if (scratch.height !== height) scratch.height = height;
  return scratch;
}

/**
 * 逐张绘制一张海报：每次调用都从原始母图重新做圆角裁剪，
 * 再按当前精度档位动态下采样到档位高度，最后直接贴到主画布。
 */
export function drawPoster(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number,
  precision: Precision,
): void {
  const targetHeight = bakeHeightForPrecision(precision);
  const targetWidth = Math.max(1, Math.round((targetHeight * width) / height));
  const surface = getScratch(targetWidth, targetHeight);
  const surfaceCtx = getContext2d(surface);

  const radius = (CONFIG.POSTER_RADIUS * targetHeight) / height;
  surfaceCtx.setTransform(1, 0, 0, 1, 0, 0);
  surfaceCtx.clearRect(0, 0, targetWidth, targetHeight);
  surfaceCtx.save();
  surfaceCtx.beginPath();
  surfaceCtx.roundRect(0, 0, targetWidth, targetHeight, radius);
  surfaceCtx.clip();
  surfaceCtx.imageSmoothingEnabled = true;
  surfaceCtx.imageSmoothingQuality = "high";
  surfaceCtx.drawImage(image, 0, 0, targetWidth, targetHeight);
  surfaceCtx.restore();

  ctx.drawImage(surface, x, y, width, height);
}

/** 左侧路径：每帧从原始母图重新裁剪，并按当前缩放对应的档位动态下采样。 */
export function paintDirect(ctx: CanvasRenderingContext2D, state: State, model: Model): void {
  const precision = precisionForZoom(state.zoom);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, CONFIG.W, CONFIG.H);
  ctx.save();
  ctx.translate(CONFIG.W / 2, CONFIG.H / 2);
  ctx.scale(state.zoom, state.zoom);
  const halfWidth = CONFIG.W / (2 * state.zoom);

  for (const row of model.rows) {
    const offset = wrap(row.phase + row.direction * state.drift + state.manualPan, row.period);
    const { first, last } = visibleCopyRange(row.period, offset, halfWidth);
    const top = row.centerY - CONFIG.ROW_HEIGHT / 2;
    for (let k = first; k <= last; k++) {
      const copyStart = k * row.period + offset;
      for (const poster of row.posters) {
        const x = copyStart + poster.x;
        if (x + poster.width <= -halfWidth || x >= halfWidth) continue;
        const image = getImageData(poster, model);
        if (image === undefined) continue;
        drawPoster(ctx, image, x, top, poster.width, CONFIG.ROW_HEIGHT, precision);
        state.directDraws += 1;
      }
    }
  }
  ctx.restore();
}
