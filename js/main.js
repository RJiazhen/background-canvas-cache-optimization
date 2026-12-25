/**
 * 入口：创建模型与状态，初始化三条绘制路径的画布、切换预缓存实验、统计卡片与控件，
 * 然后用 requestAnimationFrame 驱动主循环。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})
  const { CONFIG } = ns

  const model = ns.createModel()
  const state = ns.createState()
  state.rows = model.rows
  state.model = model

  const directCanvas = document.getElementById('direct')
  const cellCanvas = document.getElementById('cell-cache')
  const cachedCanvas = document.getElementById('cached')
  const directCtx = directCanvas.getContext('2d')
  const cellCtx = cellCanvas.getContext('2d')
  const cachedCtx = cachedCanvas.getContext('2d')

  const stats = ns.createStats()
  const switching = ns.setupSwitching(model, state)

  const metrics = {
    directDraws: 0,
    cellDraws: 0,
    cachedDraws: 0,
    directMs: 0,
    cellMs: 0,
    cachedMs: 0,
    fps: 60,
  }
  let lastFrameTime = 0

  /** 清空并重新全量预生成两档缓存，同时重置滚动位置与耗时统计。 */
  function resetWall() {
    ns.prepareCaches(state, model)
    stats.reset()
    state.drift = 0
    state.manualPan = 0
    metrics.directMs = 0
    metrics.cellMs = 0
    metrics.cachedMs = 0
  }

  ns.bindControls(state, {
    speedInput: document.getElementById('speed'),
    speedOut: document.getElementById('speed-out'),
    zoomInput: document.getElementById('zoom'),
    zoomOut: document.getElementById('zoom-out'),
    stripsInput: document.getElementById('strips'),
    resetButton: document.getElementById('reset-cache'),
    toggleButton: document.getElementById('toggle'),
    canvases: [directCanvas, cellCanvas, cachedCanvas],
  }, {
    onReset: resetWall,
    onZoom: () => {},
    onToggle: () => {},
  })

  /** 每帧推进滚动、分别绘制三条路径并更新统计。 */
  function frame() {
    const now = performance.now()
    const dt = lastFrameTime === 0 ? 16.7 : Math.min(100, now - lastFrameTime)
    lastFrameTime = now
    if (!state.paused) state.drift += (state.speed * dt) / 1000

    state.directDraws = 0
    state.cellDraws = 0
    state.cachedDraws = 0

    const t0 = performance.now()
    ns.paintDirect(directCtx, state, model)
    const t1 = performance.now()
    ns.paintCellCache(cellCtx, state, model)
    const t2 = performance.now()
    ns.paintCached(cachedCtx, state, model)
    const t3 = performance.now()

    const ema = (prev, value) => (prev === 0 ? value : prev * 0.9 + value * 0.1)
    metrics.directMs = ema(metrics.directMs, t1 - t0)
    metrics.cellMs = ema(metrics.cellMs, t2 - t1)
    metrics.cachedMs = ema(metrics.cachedMs, t3 - t2)
    metrics.fps = metrics.fps === 0 ? 1000 / dt : metrics.fps * 0.92 + (1000 / dt) * 0.08
    metrics.directDraws = state.directDraws
    metrics.cellDraws = state.cellDraws
    metrics.cachedDraws = state.cachedDraws

    const averages = stats.recordFrame(metrics)
    stats.update(state, metrics, now, averages)
    stats.updateSwitching(switching)

    requestAnimationFrame(frame)
  }

  resetWall()
  requestAnimationFrame(frame)
})()
