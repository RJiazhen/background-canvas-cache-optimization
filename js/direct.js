/**
 * 逐张绘制路径：每帧对每个可见副本重新做圆角裁剪和高质量重采样。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})
  const { CONFIG, wrap, visibleCopyRange, paintSlot } = ns

  /** 在模拟的解码时间轴里，判断某张海报是否已经就绪并返回它的位图。 */
  function imageReady(poster, now, state, model) {
    if (now - state.loadEpoch < poster.order * CONFIG.READY_STAGGER) return null
    return model.images.get(poster.id) ?? null
  }

  /**
   * 逐张绘制一张海报：每次调用都重新建立圆角裁剪路径并做一次高质量重采样。
   * 这是逐张路径的核心绘制函数。
   */
  function drawPoster(ctx, image, x, y, width, height) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, CONFIG.POSTER_RADIUS)
    ctx.clip()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, x, y, width, height)
    ctx.restore()
  }

  /** 左侧路径：每帧逐张裁剪并重采样原始海报位图。 */
  function paintDirect(ctx, now, state, model) {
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
      for (let k = first; k <= last; k++) {
        const copyStart = k * row.period + offset
        for (const poster of row.posters) {
          const x = copyStart + poster.x
          if (x + poster.width <= -halfWidth || x >= halfWidth) continue
          const image = imageReady(poster, now, state, model)
          if (image === null) {
            paintSlot(ctx, x, top, poster.width, CONFIG.ROW_HEIGHT, CONFIG.POSTER_RADIUS)
            state.directDraws += 1
            continue
          }
          drawPoster(ctx, image, x, top, poster.width, CONFIG.ROW_HEIGHT)
          state.directDraws += 1
        }
      }
    }
    ctx.restore()
  }

  ns.imageReady = imageReady
  ns.drawPoster = drawPoster
  ns.paintDirect = paintDirect
})()
