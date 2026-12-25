/**
 * 缓存绘制路径：
 * 第一层把每张海报烘焙成固定高度的离屏单格；
 * 第二层把一行的一个重复周期合成一条条带，滚动时整条贴图。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})
  const { CONFIG, wrap, visibleCopyRange, createSurface } = ns

  /** 返回一张烘焙好的单格离屏画布；首次访问时同步烘焙并写入缓存。 */
  function cachedPosterCell(poster, state, model) {
    const existing = state.cells.get(poster.id)
    if (existing !== undefined) return existing
    const image = ns.getImageData(poster, model)
    if (image === undefined || image === null) return null

    const height = CONFIG.CELL_BAKE_HEIGHT
    const width = Math.max(1, Math.round((height * poster.width) / CONFIG.ROW_HEIGHT))
    const surface = createSurface(width, height)
    const ctx = surface.getContext('2d')
    if (ctx === null) return null

    // 圆角裁剪只在这里做一次；之后所有副本贴的都是这张已经裁好的小图。
    const radius = (CONFIG.POSTER_RADIUS * height) / CONFIG.ROW_HEIGHT
    ctx.clearRect(0, 0, width, height)
    ctx.beginPath()
    ctx.roundRect(0, 0, width, height, radius)
    ctx.clip()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, width, height)
    state.cells.set(poster.id, surface)
    state.cachedDraws += 1
    return surface
  }

  /**
   * 从缓存获取一张图片数据（离屏单格）；未命中时返回 null，
   * 供绘制路径调用层使用。完整实现见 cachedPosterCell。
   */
  function getCachedImageData(id, state, model) {
    const poster = model.postersById.get(id)
    if (poster === undefined) return null
    return cachedPosterCell(poster, state, model)
  }

  /** 返回一行一个完整周期的条带画布；超预算时返回 null。 */
  function cachedRowStrip(row, state, model) {
    const key = row.posters.map((poster) => poster.id).join(',')
    const existing = state.strips.get(row.index)
    if (existing !== undefined && existing.key === key) return existing.surface

    const scale = CONFIG.CELL_BAKE_HEIGHT / CONFIG.ROW_HEIGHT
    const stripWidth = Math.max(1, Math.ceil(row.period * scale))
    const stripHeight = CONFIG.CELL_BAKE_HEIGHT

    // 尺寸预算：超边长或超面积就不合成，调用方退回逐格贴缓存格。
    if (
      stripWidth > CONFIG.MAX_STRIP_EDGE
      || stripHeight > CONFIG.MAX_STRIP_EDGE
      || stripWidth * stripHeight > CONFIG.MAX_STRIP_PIXELS
    ) {
      return null
    }

    const surface = createSurface(stripWidth, stripHeight)
    if (surface === null) return null
    const ctx = surface.getContext('2d')
    if (ctx === null) return null
    ctx.clearRect(0, 0, stripWidth, stripHeight)

    // 一行内所有单格都已烘焙完成，一次性把整行周期画进条带。
    for (const poster of row.posters) {
      const cell = cachedPosterCell(poster, state, model)
      if (cell === null) return null
      ctx.drawImage(cell, poster.x * scale, 0, poster.width * scale, stripHeight)
      state.cachedDraws += 1
    }
    state.strips.set(row.index, { surface, key })
    return surface
  }

  /** 贴一张缓存好的单格。 */
  function blitCachedPoster(ctx, poster, x, y, state, model) {
    const cell = cachedPosterCell(poster, state, model)
    if (cell === null) return
    ctx.drawImage(cell, x, y, poster.width, CONFIG.ROW_HEIGHT)
    state.cachedDraws += 1
  }

  /** 右侧路径：优先整条贴一个周期；条带不可用时退回逐格贴缓存格。 */
  function paintCached(ctx, state, model) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, CONFIG.W, CONFIG.H)
    ctx.save()
    ctx.translate(CONFIG.W / 2, CONFIG.H / 2)
    ctx.scale(state.zoom, state.zoom)
    const halfWidth = CONFIG.W / (2 * state.zoom)

    for (const row of model.rows) {
      const offset = wrap(row.phase + row.direction * state.drift + state.manualPan, row.period)
      const { first, last } = visibleCopyRange(row.period, offset, halfWidth)
      const top = row.centerY - CONFIG.ROW_HEIGHT / 2
      const strip = state.stripsEnabled ? cachedRowStrip(row, state, model) : null

      if (strip !== null) {
        // 滚动只改 copyStart，每个重复周期只调用一次 drawImage。
        for (let k = first; k <= last; k++) {
          const copyStart = k * row.period + offset
          ctx.drawImage(strip, copyStart, top, row.period, CONFIG.ROW_HEIGHT)
          state.cachedDraws += 1
        }
        continue
      }

      // 兜底：条带超预算或关闭整行条带时，逐张贴已经烘焙好的单格。
      for (let k = first; k <= last; k++) {
        const copyStart = k * row.period + offset
        for (const poster of row.posters) {
          const x = copyStart + poster.x
          if (x + poster.width <= -halfWidth || x >= halfWidth) continue
          blitCachedPoster(ctx, poster, x, top, state, model)
        }
      }
    }
    ctx.restore()
  }

  /** 清空两级缓存，下次绘制时重新烘焙。 */
  function clearCache(state) {
    state.cells.clear()
    state.strips.clear()
  }

  ns.cachedPosterCell = cachedPosterCell
  ns.getCachedImageData = getCachedImageData
  ns.cachedRowStrip = cachedRowStrip
  ns.blitCachedPoster = blitCachedPoster
  ns.paintCached = paintCached
  ns.clearCache = clearCache
})()
