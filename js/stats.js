/**
 * 统计与数据展示：把三条绘制路径的每帧调用次数、单帧/平均耗时和缓存状态写到统计卡片，
 * 以及图像切换预缓存实验的调用次数与耗时。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})
  const { CONFIG } = ns

  // 滑动窗口的平均耗时采样窗口大小（约 2 秒）。
  const AVG_WINDOW = 120

  /** 把主线程耗时统一格式化为小数点后四位，例如 0.1234 ms。 */
  function formatMs(ms) {
    return ms.toFixed(4) + ' ms'
  }

  /** 统计某个精度前缀下的单格与条带缓存数量。 */
  function countPrecision(state, precision) {
    const prefix = precision + ':'
    let cells = 0
    let strips = 0
    for (const key of state.cells.keys()) {
      if (key.startsWith(prefix)) cells += 1
    }
    for (const key of state.strips.keys()) {
      if (key.startsWith(prefix)) strips += 1
    }
    return { cells, strips }
  }

  /** 滑动窗口平均器：维护最近若干帧的耗时，持续给出平均每帧耗时。 */
  function createAverager(windowSize) {
    const samples = []
    let total = 0
    let index = 0
    let filled = 0

    /** 追加一帧耗时并返回当前窗口平均值。 */
    function push(value) {
      if (filled < windowSize) {
        samples.push(value)
        total += value
        filled += 1
      } else {
        total -= samples[index]
        samples[index] = value
        total += value
        index = (index + 1) % windowSize
      }
      return total / filled
    }

    /** 清空窗口，重置平均耗时。 */
    function reset() {
      samples.length = 0
      total = 0
      index = 0
      filled = 0
    }

    return { push, reset }
  }

  /** 初始化统计卡片的 DOM 引用，并返回更新方法。 */
  function createStats() {
    const el = {
      direct: document.getElementById('stat-direct'),
      cell: document.getElementById('stat-cell'),
      cached: document.getElementById('stat-cached'),
      directAvg: document.getElementById('stat-direct-avg'),
      cellAvg: document.getElementById('stat-cell-avg'),
      cachedAvg: document.getElementById('stat-cached-avg'),
      cache: document.getElementById('stat-cache'),
      note: document.getElementById('stat-note'),
      switchLive: document.getElementById('stat-switch-live'),
      switchCached: document.getElementById('stat-switch-cached'),
      switchNote: document.getElementById('stat-switch-note'),
    }
    const avgDirect = createAverager(AVG_WINDOW)
    const avgCell = createAverager(AVG_WINDOW)
    const avgCached = createAverager(AVG_WINDOW)
    let updatedAt = 0

    /** 记录本帧三条路径的耗时，返回各自的滑动平均耗时。 */
    function recordFrame(metrics) {
      return {
        direct: avgDirect.push(metrics.directMs),
        cell: avgCell.push(metrics.cellMs),
        cached: avgCached.push(metrics.cachedMs),
      }
    }

    /** 清空平均耗时窗口，例如点击「清空缓存」时调用。 */
    function reset() {
      avgDirect.reset()
      avgCell.reset()
      avgCached.reset()
      updatedAt = 0
    }

    /** 刷新绘制路径统计卡片；节流到约 150 ms 一次，减少 DOM 抖动。 */
    function update(state, metrics, now, averages) {
      if (now - updatedAt < 150) return
      updatedAt = now

      el.direct.textContent = metrics.directDraws + ' 次 / ' + formatMs(metrics.directMs)
      if (el.cell) el.cell.textContent = metrics.cellDraws + ' 次 / ' + formatMs(metrics.cellMs)
      el.cached.textContent = metrics.cachedDraws + ' 次 / ' + formatMs(metrics.cachedMs)
      if (el.directAvg) el.directAvg.textContent = formatMs(averages.direct)
      if (el.cellAvg) el.cellAvg.textContent = formatMs(averages.cell)
      if (el.cachedAvg) el.cachedAvg.textContent = formatMs(averages.cached)

      const precision = state.precision
      const height = ns.bakeHeightForPrecision(precision)
      const active = countPrecision(state, precision)
      const low = countPrecision(state, 'low')
      const high = countPrecision(state, 'high')
      const posterCount = ns.POSTER_SPECS.length
      const rowCount = state.rows.length

      el.cache.textContent = '当前 ' + precision + '（' + height + ' px）· 单格 '
        + active.cells + '/' + posterCount + ' · 条带 ' + active.strips + '/' + rowCount

      const fpsText = '当前 ' + metrics.fps.toFixed(0) + ' fps'
      const modeText = state.stripsEnabled ? '整行条带开启' : '整行条带关闭，退回逐格贴缓存格'
      el.note.textContent = '低精 单格 ' + low.cells + '/' + posterCount + ' · 条带 ' + low.strips + '/' + rowCount
        + ' ｜ 高精 单格 ' + high.cells + '/' + posterCount + ' · 条带 ' + high.strips + '/' + rowCount
        + ' ｜ ' + modeText + '（' + fpsText + '）'
    }

    /** 刷新图像切换预缓存实验的统计卡片。 */
    function updateSwitching(switching) {
      if (!el.switchLive) return
      el.switchLive.textContent = switching.liveCalls + ' 次 / ' + formatMs(switching.liveMs)
      el.switchCached.textContent = switching.cachedCalls + ' 次 / ' + formatMs(switching.cachedMs)
      const cachedCount = switching.precache.size
      const status = switching.cacheHit ? '命中预缓存' : '未命中，已现场烘焙'
      el.switchNote.textContent = '已预缓存 ' + cachedCount + '/' + ns.VARIANTS.length + ' 套场景 · ' + status
    }

    return { recordFrame, reset, update, updateSwitching }
  }

  ns.createStats = createStats
})()
