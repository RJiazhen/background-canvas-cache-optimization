/** 精度档位：low 为低精度，high 为高精度。 */
export type Precision = "low" | "high";

/** 程序化海报的生成规格。 */
export interface PosterSpec {
  id: string;
  aspect: number;
  title: string;
  sub: string;
  colors: string[];
}

/** 海报在布局模型中的基础信息。 */
export interface Poster {
  id: string;
  aspect: number;
  order: number;
  title: string;
  width: number;
}

/** 某一行中一张海报的位置信息。 */
export interface RowPoster {
  id: string;
  aspect: number;
  order: number;
  width: number;
  x: number;
}

/** 一行循环滚动队列的布局描述。 */
export interface Row {
  index: number;
  posters: RowPoster[];
  period: number;
  direction: 1 | -1;
  phase: number;
  centerY: number;
}

/** 全部海报母图与行布局数据。 */
export interface Model {
  images: Map<string, HTMLCanvasElement>;
  postersById: Map<string, Poster>;
  rows: Row[];
  specs: PosterSpec[];
}

/** 条带缓存项。 */
export interface StripCacheEntry {
  surface: HTMLCanvasElement;
}

/** 三条绘制路径共享的运行时状态。 */
export interface State {
  drift: number;
  manualPan: number;
  zoom: number;
  precision: Precision;
  speed: number;
  paused: boolean;
  stripsEnabled: boolean;
  directDraws: number;
  cellDraws: number;
  cachedDraws: number;
  cells: Map<string, HTMLCanvasElement>;
  strips: Map<string, StripCacheEntry>;
  rows: Row[];
  model: Model | null;
}

/** 单帧性能指标。 */
export interface FrameMetrics {
  directDraws: number;
  cellDraws: number;
  cachedDraws: number;
  directMs: number;
  cellMs: number;
  cachedMs: number;
  fps: number;
}

/** 三条路径的滑动窗口平均耗时。 */
export interface FrameAverages {
  direct: number;
  cell: number;
  cached: number;
}
