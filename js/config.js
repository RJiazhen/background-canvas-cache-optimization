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
    // 单格烘焙高度、条带尺寸预算、每帧烘焙上限。
    CELL_BAKE_HEIGHT: 640,
    MAX_STRIP_PIXELS: 4_000_000,
    MAX_STRIP_EDGE: 8192,
    // Demo 把每帧上限压低到 2，让补位过程在慢速下也肉眼可辨；线上实现是 6。
    MAX_BAKES_PER_FRAME: 2,
    // 模拟海报解码：每张海报错开 140 ms 就绪。
    READY_STAGGER: 140,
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

  /** 创建一张离屏画布。 */
  function createSurface(width, height) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
  }

  /** 画一个圆角占位块，用于图像尚未就绪或尚未烘焙完成的格子。 */
  function paintSlot(ctx, x, y, width, height, radius) {
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, radius)
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)'
    ctx.fill()
  }

  /** 创建一份全新的共享运行时状态。 */
  function createState() {
    return {
      drift: 0,
      manualPan: 0,
      zoom: 1,
      speed: 52,
      paused: false,
      stripsEnabled: true,
      loadEpoch: 0,
      directDraws: 0,
      sourceDraws: 0,
      cachedDraws: 0,
      cells: new Map(),
      strips: new Map(),
      bakedThisFrame: 0,
      estimatedBakeMs: 0.5,
      deferredBake: false,
    }
  }

  ns.CONFIG = CONFIG
  ns.wrap = wrap
  ns.visibleCopyRange = visibleCopyRange
  ns.hexA = hexA
  ns.mulberry32 = mulberry32
  ns.createSurface = createSurface
  ns.paintSlot = paintSlot
  ns.createState = createState
})()
