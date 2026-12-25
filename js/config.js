/**
 * 公共常量与小工具：两条绘制路径、图像切换预缓存和统计模块共用。
 * 所有模块通过 window.CanvasCacheDemo 命名空间通信，使用普通 script 标签，
 * 这样直接双击 demo.html（file://）也能离线运行。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})

  // 演示画布固定 800×400；海报高度、间距等世界单位与海报墙保持一致。
  const CONFIG = {
    W: 800,
    H: 400,
    // 提高默认海报数量：5 行 × 8 张，让逐张绘制与缓存绘制的耗时差异肉眼可辨。
    ROW_HEIGHT: 70,
    ROW_GAP: 8,
    POSTER_GAP: 10,
    POSTER_RADIUS: 6,
    ROW_COUNT: 5,
    POSTER_COUNT: 12,
    // 两档烘焙精度与切换阈值：缩放达到阈值后改用高精度版本。
    PRECISION_ZOOM_THRESHOLD: 2.5,
    LOW_BAKE_HEIGHT: 320,
    HIGH_BAKE_HEIGHT: 640,
    // 准备阶段需要全量生成条带缓存的精度档位。
    PRECISIONS: ['low', 'high'],
    // 图像切换实验画布尺寸。
    SWITCH_WIDTH: 800,
    SWITCH_HEIGHT: 400,
  }

  /** 把数值折回 [0, period) 区间。 */
  function wrap(value, period) {
    return ((value % period) + period) % period
  }

  /** 找出与视口水平范围 [-halfWidth, halfWidth] 相交的周期副本下标。 */
  function visibleCopyRange(period, offset, halfWidth) {
    const first = Math.floor((-halfWidth - offset - period) / period) + 1
    const last = Math.ceil((halfWidth - offset) / period) - 1
    return { first, last }
  }

  /** 把 #rrggbb 转成带透明度的 rgba 字符串。 */
  function hexA(hex, alpha) {
    const n = parseInt(hex.slice(1), 16)
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')'
  }

  /** 确定性伪随机数，保证每次打开生成的海报画面一致。 */
  function mulberry32(seed) {
    let a = seed
    return function () {
      a |= 0
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  /** 按当前缩放返回应使用的烘焙精度档位：达到阈值用 high，否则用 low。 */
  function precisionForZoom(zoom) {
    return zoom >= CONFIG.PRECISION_ZOOM_THRESHOLD ? 'high' : 'low'
  }

  /** 返回指定精度档位对应的单格 / 条带烘焙高度。 */
  function bakeHeightForPrecision(precision) {
    return precision === 'high' ? CONFIG.HIGH_BAKE_HEIGHT : CONFIG.LOW_BAKE_HEIGHT
  }

  /** 创建一张离屏画布。 */
  function createSurface(width, height) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
  }

  /** 创建一份全新的共享运行时状态。 */
  function createState() {
    return {
      drift: 0,
      manualPan: 0,
      zoom: 1,
      precision: 'low',
      speed: 52,
      paused: false,
      stripsEnabled: true,
      directDraws: 0,
      cellDraws: 0,
      cachedDraws: 0,
      // 键里带精度前缀（如 low:p0、high:0），两档单格与条带共存互不覆盖。
      cells: new Map(),
      strips: new Map(),
    }
  }

  ns.CONFIG = CONFIG
  ns.wrap = wrap
  ns.visibleCopyRange = visibleCopyRange
  ns.hexA = hexA
  ns.mulberry32 = mulberry32
  ns.precisionForZoom = precisionForZoom
  ns.bakeHeightForPrecision = bakeHeightForPrecision
  ns.createSurface = createSurface
  ns.createState = createState
})()
