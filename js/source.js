/**
 * 源图直绘路径：不经过任何离屏缓存，每帧直接从已解码的 Image 对象
 * （这里用 Canvas 模拟解码后的位图）drawImage 到主画布。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})
  const { CONFIG, wrap, visibleCopyRange, paintSlot } = ns

  /**
   * 从已解码的图像数据直接绘制一张海报到主画布。
   * 不创建离屏缓存，也不做圆角裁剪，用来对照「源图 Image vs 缓存纹理」的差异。
   */
  function drawFromSource(ctx, image, x, y, width, height) {
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'low'
    ctx.drawImage(image, x, y, width, height)
  }

  /** 第三条路径：每帧对每个可见副本直接贴已解码源图。 */
  function paintSource(ctx, now, state, model) {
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
          const image = ns.imageReady(poster, now, state, model)
          if (image === null) {
            paintSlot(ctx, x, top, poster.width, CONFIG.ROW_HEIGHT, CONFIG.POSTER_RADIUS)
            state.sourceDraws += 1
            continue
          }
          drawFromSource(ctx, image, x, top, poster.width, CONFIG.ROW_HEIGHT)
          state.sourceDraws += 1
        }
      }
    }
    ctx.restore()
  }

  ns.drawFromSource = drawFromSource
  ns.paintSource = paintSource
})()
