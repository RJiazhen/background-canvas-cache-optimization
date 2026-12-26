/**
 * 统计与数据展示：把三条绘制路径的每帧调用次数、单帧/平均耗时和缓存状态写到统计卡片。
 */
import { POSTER_SPECS } from "./artwork";
import { bakeHeightForPrecision } from "./config";
import { getElement } from "./dom";
import type { FrameAverages, FrameMetrics, Precision, State } from "./types";

// 滑动窗口的平均耗时采样窗口大小（约 2 秒）。
const AVG_WINDOW = 120;

/** 把主线程耗时统一格式化为小数点后四位，例如 0.1234 ms。 */
function formatMs(ms: number): string {
  return ms.toFixed(4) + " ms";
}

/** 统计某个精度前缀下的单格与条带缓存数量。 */
function countPrecision(state: State, precision: Precision): { cells: number; strips: number } {
  const prefix = precision + ":";
  let cells = 0;
  let strips = 0;
  for (const key of state.cells.keys()) {
    if (key.startsWith(prefix)) cells += 1;
  }
  for (const key of state.strips.keys()) {
    if (key.startsWith(prefix)) strips += 1;
  }
  return { cells, strips };
}

/** 滑动窗口平均器：维护最近若干帧的耗时，持续给出平均每帧耗时。 */
function createAverager(windowSize: number): { push(value: number): number; reset(): void } {
  const samples: number[] = [];
  let total = 0;
  let index = 0;
  let filled = 0;

  /** 追加一帧耗时并返回当前窗口平均值。 */
  function push(value: number): number {
    if (filled < windowSize) {
      samples.push(value);
      total += value;
      filled += 1;
    } else {
      total -= samples[index];
      samples[index] = value;
      total += value;
      index = (index + 1) % windowSize;
    }
    return total / filled;
  }

  /** 清空窗口，重置平均耗时。 */
  function reset(): void {
    samples.length = 0;
    total = 0;
    index = 0;
    filled = 0;
  }

  return { push, reset };
}

/** 初始化统计卡片的 DOM 引用，并返回更新方法。 */
export function createStats() {
  const el = {
    direct: getElement<HTMLElement>("stat-direct"),
    cell: getElement<HTMLElement>("stat-cell"),
    cached: getElement<HTMLElement>("stat-cached"),
    directTime: getElement<HTMLElement>("stat-direct-time"),
    cellTime: getElement<HTMLElement>("stat-cell-time"),
    cachedTime: getElement<HTMLElement>("stat-cached-time"),
    directAvg: getElement<HTMLElement>("stat-direct-avg"),
    cellAvg: getElement<HTMLElement>("stat-cell-avg"),
    cachedAvg: getElement<HTMLElement>("stat-cached-avg"),
    cache: getElement<HTMLElement>("stat-cache"),
    note: getElement<HTMLElement>("stat-note"),
  };
  const avgDirect = createAverager(AVG_WINDOW);
  const avgCell = createAverager(AVG_WINDOW);
  const avgCached = createAverager(AVG_WINDOW);
  let updatedAt = 0;

  /** 记录本帧三条路径的耗时，返回各自的滑动平均耗时。 */
  function recordFrame(metrics: FrameMetrics): FrameAverages {
    return {
      direct: avgDirect.push(metrics.directMs),
      cell: avgCell.push(metrics.cellMs),
      cached: avgCached.push(metrics.cachedMs),
    };
  }

  /** 清空平均耗时窗口，例如点击「清空缓存」时调用。 */
  function reset(): void {
    avgDirect.reset();
    avgCell.reset();
    avgCached.reset();
    updatedAt = 0;
  }

  /** 刷新绘制路径统计卡片；节流到约 150 ms 一次，减少 DOM 抖动。 */
  function update(state: State, metrics: FrameMetrics, now: number, averages: FrameAverages): void {
    if (now - updatedAt < 150) return;
    updatedAt = now;

    el.direct.textContent = metrics.directDraws + " 次";
    el.cell.textContent = metrics.cellDraws + " 次";
    el.cached.textContent = metrics.cachedDraws + " 次";
    el.directTime.textContent = formatMs(metrics.directMs);
    el.cellTime.textContent = formatMs(metrics.cellMs);
    el.cachedTime.textContent = formatMs(metrics.cachedMs);
    el.directAvg.textContent = formatMs(averages.direct);
    el.cellAvg.textContent = formatMs(averages.cell);
    el.cachedAvg.textContent = formatMs(averages.cached);

    const precision = state.precision;
    const height = bakeHeightForPrecision(precision);
    const active = countPrecision(state, precision);
    const low = countPrecision(state, "low");
    const high = countPrecision(state, "high");
    const posterCount = POSTER_SPECS.length;
    const rowCount = state.rows.length;

    el.cache.textContent =
      "当前 " +
      precision +
      "（" +
      height +
      " px）· 单格 " +
      active.cells +
      "/" +
      posterCount +
      " · 条带 " +
      active.strips +
      "/" +
      rowCount;

    const fpsText = "当前 " + metrics.fps.toFixed(0) + " fps";
    const modeText = state.stripsEnabled ? "整行条带开启" : "整行条带关闭，退回逐格贴缓存格";
    el.note.textContent =
      "低精 单格 " +
      low.cells +
      "/" +
      posterCount +
      " · 条带 " +
      low.strips +
      "/" +
      rowCount +
      " ｜ 高精 单格 " +
      high.cells +
      "/" +
      posterCount +
      " · 条带 " +
      high.strips +
      "/" +
      rowCount +
      " ｜ " +
      modeText +
      "（" +
      fpsText +
      "）";
  }

  return { recordFrame, reset, update };
}
