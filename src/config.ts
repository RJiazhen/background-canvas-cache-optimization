/**
 * 公共常量与小工具：三条绘制路径和统计模块共用。
 */
import type { Precision, State } from "./types";

// 演示画布固定 800×400；海报高度、间距等世界单位与海报墙保持一致。
export const CONFIG = {
  W: 800,
  H: 400,
  // 提高同屏海报数量：9 行 × 8 个副本，让无缓存路径的逐张裁剪与重采样代价真实可测。
  ROW_HEIGHT: 40,
  ROW_GAP: 2,
  POSTER_GAP: 4,
  POSTER_RADIUS: 6,
  ROW_COUNT: 9,
  ROW_POSTER_COUNT: 8,
  POSTER_COUNT: 16,
  // 默认缩放倍数（2.4×，仍处于低精度档）。
  DEFAULT_ZOOM: 2.4,
  // 两档烘焙精度与切换阈值：缩放达到阈值后改用高精度版本。
  PRECISION_ZOOM_THRESHOLD: 2.5,
  LOW_BAKE_HEIGHT: 320,
  HIGH_BAKE_HEIGHT: 640,
  // 准备阶段需要全量生成条带缓存的精度档位。
  PRECISIONS: ["low", "high"] as const,
} as const;

/** 把数值折回 [0, period) 区间。 */
export function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/** 找出与视口水平范围 [-halfWidth, halfWidth] 相交的周期副本下标。 */
export function visibleCopyRange(
  period: number,
  offset: number,
  halfWidth: number,
): { first: number; last: number } {
  const first = Math.floor((-halfWidth - offset - period) / period) + 1;
  const last = Math.ceil((halfWidth - offset) / period) - 1;
  return { first, last };
}

/** 把 #rrggbb 转成带透明度的 rgba 字符串。 */
export function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
}

/** 确定性伪随机数，保证每次打开生成的海报画面一致。 */
export function mulberry32(seed: number): () => number {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 按当前缩放返回应使用的烘焙精度档位：达到阈值用 high，否则用 low。 */
export function precisionForZoom(zoom: number): Precision {
  return zoom >= CONFIG.PRECISION_ZOOM_THRESHOLD ? "high" : "low";
}

/** 返回指定精度档位对应的单格 / 条带烘焙高度。 */
export function bakeHeightForPrecision(precision: Precision): number {
  return precision === "high" ? CONFIG.HIGH_BAKE_HEIGHT : CONFIG.LOW_BAKE_HEIGHT;
}

/** 创建一张离屏画布。 */
export function createSurface(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** 创建一份全新的共享运行时状态。 */
export function createState(): State {
  return {
    drift: 0,
    manualPan: 0,
    zoom: CONFIG.DEFAULT_ZOOM,
    precision: "low",
    speed: 52,
    paused: false,
    stripsEnabled: true,
    directDraws: 0,
    cellDraws: 0,
    cachedDraws: 0,
    // 键里带精度前缀（如 low:p0、high:0），两档单格与条带共存互不覆盖。
    cells: new Map(),
    strips: new Map(),
    rows: [],
    model: null,
  };
}
