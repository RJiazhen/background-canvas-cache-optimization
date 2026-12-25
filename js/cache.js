/**
 * 缓存绘制路径：
 * 第一层把每张海报烘焙成固定高度的离屏单格；
 * 第二层把一行的一个重复周期合成一条条带，滚动时整条贴图。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})
  const { CONFIG, wrap, visibleCopyRange, createSurface, paintSlot } = ns

  /** 返回一张烘焙好的单格离屏画布；超出本帧预算时返回 null。 */
  function cachedPosterCell(poster, now, state, model) {
    const existing = state.cells.get(poster.id)
    if (existing !== undefined) return existing
    const image = ns.imageReady(poster, now, state, model)
    if (image === null) return null

    // 分帧限流：一帧最多烘焙 MAX_BAKES_PER_FRAME 个格子，剩余的留给后续帧。
    if (state.bakedThisFrame >= CONFIG.MAX_BAKES_PER_FRAME) {
      state.deferredBake = true
      return null
    }
    state.bakedThisFrame += 1

    const started = performance.now()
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
    state.estimatedBakeMs = 0.75 * state.estimatedBakeMs + 0.25 * (performance.now() - started)
    return surface
  }

  /**
   * 从缓存获取一张图片数据（离屏单格）；未命中时返回 null，
   * 供绘制路径调用层使用。完整实现见 cachedPosterCell。
   */
  function getCachedImageData(id, now, state, model) {
    const poster = model.rows.flatMap((row) => row.posters).find((item) => item.id === id)
    if (poster === undefined) return null
    return cachedPosterCell(poster, now, state, model)
  }

  /** 返回一行一个完整周期的条带画布；超预算返回 null，未完成时逐帧增量补位。 */
  function cachedRowStrip(row, now, state, model) {
    const key = row.posters.map((poster) => poster.id).join(',')
    const existing = state.strips.get(row.index)
    const scale = CONFIG.CELL_BAKE_HEIGHT / CONFIG.ROW_HEIGHT
    const stripWidth = Math.max(1, Math.ceil(row.period * scale))
    const stripHeight = CONFIG.CELL_BAKE_HEIGHT

    // 已经画满整行且海报顺序没变，直接命中缓存。
    if (existing !== undefined && existing.key === key && existing.complete) return existing.surface

    // 尺寸预算：超边长或超面积就不合成，调用方退回逐格贴缓存格。
    if (
      stripWidth > CONFIG.MAX_STRIP_EDGE
      || stripHeight > CONFIG.MAX_STRIP_EDGE
      || stripWidth * stripHeight > CONFIG.MAX_STRIP_PIXELS
    ) {
      return null
    }

    // 条带已经存在但还没画满：只把新就绪 / 新烘焙好的格子补进去，不整条重建。
    if (existing !== undefined && existing.key === key) {
      const ctx = existing.surface.getContext('2d')
      if (ctx === null) return existing.surface
      for (const poster of row.posters) {
        if (existing.drawn.has(poster.id)) continue
        const cell = cachedPosterCell(poster, now, state, model)
        if (cell === null) continue
        ctx.drawImage(cell, poster.x * scale, 0, poster.width * scale, stripHeight)
        existing.drawn.add(poster.id)
        state.cachedDraws += 1
      }
      existing.complete = row.posters.every((poster) => existing.drawn.has(poster.id))
      return existing.surface
    }

    // 第一次构建：就绪的格子画上去，没就绪的先画占位块，后面按帧补位。
    const surface = createSurface(stripWidth, stripHeight)
    if (surface === null) return null
    const ctx = surface.getContext('2d')
    if (ctx === null) return null
    ctx.clearRect(0, 0, stripWidth, stripHeight)
    const drawn = new Set()
    for (const poster of row.posters) {
      const x = poster.x * scale
      const width = poster.width * scale
      const cell = cachedPosterCell(poster, now, state, model)
      if (cell !== null) {
        ctx.drawImage(cell, x, 0, width, stripHeight)
        drawn.add(poster.id)
        state.cachedDraws += 1
        continue
      }
      paintSlot(ctx, x, 0, width, stripHeight, CONFIG.POSTER_RADIUS * scale)
    }
    state.strips.set(row.index, {
      surface,
      complete: drawn.size === row.posters.length,
      key,
      drawn,
    })
    return surface
  }

  /** 贴一张缓存好的单格；格子还没烘焙好时画圆角占位块。 */
  function blitCachedPoster(ctx, poster, x, y, now, state, model) {
    const cell = cachedPosterCell(poster, now, state, model)
    if (cell === null) {
      paintSlot(ctx, x, y, poster.width, CONFIG.ROW_HEIGHT, CONFIG.POSTER_RADIUS)
      state.cachedDraws += 1
      return
    }
    ctx.drawImage(cell, x, y, poster.width, CONFIG.ROW_HEIGHT)
    state.cachedDraws += 1
  }

  /** 右侧路径：优先整条贴一个周期；条带不可用时退回逐格贴缓存格。 */
  function paintCached(ctx, now, state, model) {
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
      const strip = state.stripsEnabled ? cachedRowStrip(row, now, state, model) : null

      if (strip !== null) {
        // 滚动只改 copyStart，每个重复周期只调用一次 drawImage。
        for (let k = first; k <= last; k++) {
          const copyStart = k * row.period + offset
          ctx.drawImage(strip, copyStart, top, row.period, CONFIG.ROW_HEIGHT)
          state.cachedDraws += 1
        }
        continue
      }

      // 兜底：条带超预算、关闭整行条带或需要留洞时，逐张贴已经烘焙好的单格。
      for (let k = first; k <= last; k++) {
        const copyStart = k * row.period + offset
        for (const poster of row.posters) {
          const x = copyStart + poster.x
          if (x + poster.width <= -halfWidth || x >= halfWidth) continue
          blitCachedPoster(ctx, poster, x, top, now, state, model)
        }
      }
    }
    ctx.restore()
  }

  /** 清空两级缓存，并重置分帧预算。 */
  function clearCache(state) {
    state.cells.clear()
    state.strips.clear()
    state.bakedThisFrame = 0
    state.deferredBake = false
  }

  ns.cachedPosterCell = cachedPosterCell
  ns.getCachedImageData = getCachedImageData
  ns.cachedRowStrip = cachedRowStrip
  ns.blitCachedPoster = blitCachedPoster
  ns.paintCached = paintCached
  ns.clearCache = clearCache
})()
