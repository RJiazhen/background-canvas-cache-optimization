/**
 * 缓存绘制路径：
 * 第一层把每张海报按当前精度档位烘焙成离屏单格；
 * 第二层把一行的一个重复周期按同一档位合成条带，滚动时整条贴图。
 * 单格与条带缓存都以「精度档位:id」为键，低精度与高精度两份缓存同时保留。
 * 准备阶段会为所有精度档位全量生成单格与条带缓存，运行时绘制只读缓存。
 */
import {
  CONFIG,
  bakeHeightForPrecision,
  createSurface,
  precisionForZoom,
  visibleCopyRange,
  wrap,
} from "./config";
import { getImageData } from "./direct";
import type { Model, Poster, Precision, Row, State } from "./types";

/** 组合缓存键，把精度档位写进键里，保证两档缓存互不覆盖。 */
function cacheKey(precision: Precision, id: string | number): string {
  return precision + ":" + id;
}

/**
 * 烘焙指定精度档位下的一张单格离屏画布并写入 cells 缓存；
 * 仅在准备阶段调用：先对原始母图做圆角裁剪，再按目标档位下采样。
 */
function bakePosterCell(
  poster: Poster,
  state: State,
  model: Model,
  precision: Precision,
): HTMLCanvasElement | null {
  const image = getImageData(poster, model);
  if (image === undefined || image === null) return null;

  const height = bakeHeightForPrecision(precision);
  const width = Math.max(1, Math.round((height * poster.width) / CONFIG.ROW_HEIGHT));
  const surface = createSurface(width, height);
  const ctx = surface.getContext("2d");
  if (ctx === null) return null;

  // 圆角裁剪只在这里做一次；之后所有副本贴的都是这张已经裁好的小图。
  const radius = (CONFIG.POSTER_RADIUS * height) / CONFIG.ROW_HEIGHT;
  ctx.clearRect(0, 0, width, height);
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, radius);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  state.cells.set(cacheKey(precision, poster.id), surface);
  return surface;
}

/**
 * 运行时读取指定精度档位下已预生成的单格离屏画布；
 * 准备阶段已保证全部命中，不再执行烘焙逻辑。
 */
function cachedPosterCell(
  poster: { id: string },
  state: State,
  precision: Precision = precisionForZoom(state.zoom),
): HTMLCanvasElement | null {
  return state.cells.get(cacheKey(precision, poster.id)) || null;
}

/** 在准备阶段合成一行在指定精度档位下完整周期的条带画布并写入 strips 缓存。 */
function cachedRowStrip(
  row: Row,
  state: State,
  precision: Precision = precisionForZoom(state.zoom),
): HTMLCanvasElement | null {
  const cacheId = cacheKey(precision, row.index);
  const height = bakeHeightForPrecision(precision);
  const scale = height / CONFIG.ROW_HEIGHT;
  const stripWidth = Math.max(1, Math.ceil(row.period * scale));
  const stripHeight = height;

  const surface = createSurface(stripWidth, stripHeight);
  const ctx = surface.getContext("2d");
  if (ctx === null) return null;
  ctx.clearRect(0, 0, stripWidth, stripHeight);

  // 单格已在准备阶段提前烘焙完成，这里直接把整行周期画进条带。
  for (const poster of row.posters) {
    const cell = cachedPosterCell(poster, state, precision);
    if (cell === null) return null;
    ctx.drawImage(cell, poster.x * scale, 0, poster.width * scale, stripHeight);
  }
  state.strips.set(cacheId, { surface });
  return surface;
}

/**
 * 准备阶段：清空并一次性生成所有海报、所有精度档位的单格缓存，
 * 再为所有行、所有精度档位生成整行条带缓存；运行时不再补生成任何缓存。
 */
export function prepareCaches(state: State, model: Model): void {
  state.cells.clear();
  state.strips.clear();
  state.cachedDraws = 0;
  for (const precision of CONFIG.PRECISIONS) {
    for (const poster of model.postersById.values()) {
      bakePosterCell(poster, state, model, precision);
    }
    for (const row of model.rows) {
      cachedRowStrip(row, state, precision);
    }
  }
  state.precision = precisionForZoom(state.zoom);
}

/** 贴一张对应精度档位的预生成单格缓存。 */
function blitCachedPoster(
  ctx: CanvasRenderingContext2D,
  poster: { id: string; width: number },
  x: number,
  y: number,
  state: State,
  precision: Precision = precisionForZoom(state.zoom),
): void {
  const cell = state.cells.get(cacheKey(precision, poster.id));
  if (cell === undefined) throw new Error("Missing cell cache: " + cacheKey(precision, poster.id));
  ctx.drawImage(cell, x, y, poster.width, CONFIG.ROW_HEIGHT);
  state.cachedDraws += 1;
}

/**
 * 仅单格缓存路径：按当前缩放选择低 / 高精度档位，
 * 每帧逐张读取准备阶段已烘焙的离屏单格贴图，不合成整行条带。
 */
export function paintCellCache(ctx: CanvasRenderingContext2D, state: State, model: Model): void {
  const precision = precisionForZoom(state.zoom);
  state.precision = precision;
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
        const cell = state.cells.get(cacheKey(precision, poster.id));
        if (cell === undefined)
          throw new Error("Missing cell cache: " + cacheKey(precision, poster.id));
        ctx.drawImage(cell, x, top, poster.width, CONFIG.ROW_HEIGHT);
        state.cellDraws += 1;
      }
    }
  }
  ctx.restore();
}

/**
 * 右侧路径：按当前缩放选择低 / 高精度档位；
 * 整行条带开启时直接复用准备阶段预生成的条带，关闭时逐张贴预生成单格。
 */
export function paintCached(ctx: CanvasRenderingContext2D, state: State, model: Model): void {
  const precision = precisionForZoom(state.zoom);
  state.precision = precision;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, CONFIG.W, CONFIG.H);
  ctx.save();
  ctx.translate(CONFIG.W / 2, CONFIG.H / 2);
  ctx.scale(state.zoom, state.zoom);
  const halfWidth = CONFIG.W / (2 * state.zoom);
  const useStrip = state.stripsEnabled;

  for (const row of model.rows) {
    const offset = wrap(row.phase + row.direction * state.drift + state.manualPan, row.period);
    const { first, last } = visibleCopyRange(row.period, offset, halfWidth);
    const top = row.centerY - CONFIG.ROW_HEIGHT / 2;

    if (useStrip) {
      // 条带已在准备阶段全量生成，运行时直接取用并按可见周期整条贴图。
      const stripEntry = state.strips.get(cacheKey(precision, row.index));
      if (stripEntry === undefined)
        throw new Error("Missing strip cache: " + cacheKey(precision, row.index));
      const strip = stripEntry.surface;
      for (let k = first; k <= last; k++) {
        const copyStart = k * row.period + offset;
        ctx.drawImage(strip, copyStart, top, row.period, CONFIG.ROW_HEIGHT);
        state.cachedDraws += 1;
      }
      continue;
    }

    // 关闭整行条带：直接读取准备阶段全量预生成的单格缓存并逐张绘制。
    for (let k = first; k <= last; k++) {
      const copyStart = k * row.period + offset;
      for (const poster of row.posters) {
        const x = copyStart + poster.x;
        if (x + poster.width <= -halfWidth || x >= halfWidth) continue;
        blitCachedPoster(ctx, poster, x, top, state, precision);
      }
    }
  }
  ctx.restore();
}
