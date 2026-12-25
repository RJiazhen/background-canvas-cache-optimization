/**
 * 图像切换预缓存示例：
 * 场景由 8 个圆角小图块拼接而成。切换图像时，
 * - 现场绘制路径每次切换都重新裁剪、重采样并绘制 8 块；
 * - 预缓存路径提前把整幅画面烘焙成离屏画布，切换只需一次 drawImage。
 */
(function () {
  'use strict'

  const ns = (window.CanvasCacheDemo = window.CanvasCacheDemo || {})
  const { CONFIG, createSurface } = ns

  const COLS = 4
  const ROWS = 2
  const TILE_SIZE = 180
  const TILE_GAP = 10
  const TILE_RADIUS = 14
  const GRID_W = COLS * TILE_SIZE + (COLS - 1) * TILE_GAP
  const GRID_H = ROWS * TILE_SIZE + (ROWS - 1) * TILE_GAP
  const GRID_X = (CONFIG.SWITCH_WIDTH - GRID_W) / 2
  const GRID_Y = (CONFIG.SWITCH_HEIGHT - GRID_H) / 2

  // 4 套主题，对应 4 个可切换的「场景」。
  const VARIANTS = [
    { name: '场景 01 · 极光', bg: ['#042f2e', '#0f766e'], tint: 'rgba(94, 234, 212, 0.25)', offset: 0 },
    { name: '场景 02 · 霓虹', bg: ['#1e1b4b', '#7c3aed'], tint: 'rgba(244, 114, 182, 0.25)', offset: 2 },
    { name: '场景 03 · 深海', bg: ['#0f172a', '#0369a1'], tint: 'rgba(125, 211, 252, 0.25)', offset: 4 },
    { name: '场景 04 · 落日', bg: ['#431407', '#c2410c'], tint: 'rgba(253, 186, 116, 0.25)', offset: 6 },
  ]

  /** 画一个圆角裁剪的小图块，使用 cover 方式填满正方形格子。 */
  function drawTile(ctx, image, variant, index, withClip) {
    const col = index % COLS
    const row = Math.floor(index / COLS)
    const x = GRID_X + col * (TILE_SIZE + TILE_GAP)
    const y = GRID_Y + row * (TILE_SIZE + TILE_GAP)
    const iw = image.width
    const ih = image.height
    const side = Math.min(iw, ih)
    const sx = (iw - side) / 2
    const sy = (ih - side) / 2

    ctx.save()
    if (withClip) {
      ctx.beginPath()
      ctx.roundRect(x, y, TILE_SIZE, TILE_SIZE, TILE_RADIUS)
      ctx.clip()
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, sx, sy, side, side, x, y, TILE_SIZE, TILE_SIZE)
    ctx.restore()
  }

  /** 画场景的底色、标题和装饰条。 */
  function drawSceneBackdrop(ctx, variant) {
    const w = CONFIG.SWITCH_WIDTH
    const h = CONFIG.SWITCH_HEIGHT
    const bg = ctx.createLinearGradient(0, 0, w, h)
    bg.addColorStop(0, variant.bg[0])
    bg.addColorStop(1, variant.bg[1])
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    ctx.fillStyle = variant.tint
    ctx.beginPath()
    ctx.arc(w - 110, 70, 120, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#f8fafc'
    ctx.font = '700 20px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(variant.name, 24, 14)
  }

  /**
   * 现场绘制路径：每次切换都把整幅场景重新画一遍。
   * 返回本次调用 drawImage 的次数（8 个小图块）。
   */
  function renderSceneLive(ctx, model, variantIndex, countCalls) {
    const variant = VARIANTS[variantIndex]
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, CONFIG.SWITCH_WIDTH, CONFIG.SWITCH_HEIGHT)
    drawSceneBackdrop(ctx, variant)

    let calls = 0
    for (let i = 0; i < COLS * ROWS; i++) {
      const image = model.images.get('p' + ((i + variant.offset) % model.specs.length))
      drawTile(ctx, image, variant, i, true)
      calls += 1
    }
    if (countCalls) return calls
    return calls
  }

  /** 把一套主题的完整场景烘焙到离屏画布上，供后续切换直接贴图。 */
  function bakeVariant(model, variantIndex) {
    const surface = createSurface(CONFIG.SWITCH_WIDTH, CONFIG.SWITCH_HEIGHT)
    const ctx = surface.getContext('2d')
    if (ctx === null) return null
    renderSceneLive(ctx, model, variantIndex, false)
    return surface
  }

  /** 初始化切换实验区，绑定控件并按帧外预算顺序预烘焙 4 套场景。 */
  function setupSwitching(model, state) {
    const liveCanvas = document.getElementById('switch-live')
    const cachedCanvas = document.getElementById('switch-cached')
    const liveCtx = liveCanvas.getContext('2d')
    const cachedCtx = cachedCanvas.getContext('2d')
    const select = document.getElementById('switch-target')
    const cycleButton = document.getElementById('switch-next')
    const precacheToggle = document.getElementById('switch-precache')
    const resetButton = document.getElementById('switch-reset')

    const switching = {
      current: 0,
      precacheEnabled: true,
      precache: new Map(),
      scheduled: [],
      liveCalls: 0,
      liveMs: 0,
      cachedCalls: 0,
      cachedMs: 0,
      cacheHit: true,
      lastSwitchAt: performance.now(),
    }

    // 填充下拉选项。
    for (let i = 0; i < VARIANTS.length; i++) {
      const option = document.createElement('option')
      option.value = String(i)
      option.textContent = VARIANTS[i].name
      select.appendChild(option)
    }

    /** 预烘焙下一套尚未缓存的场景；全部完成后停止。 */
    function schedulePrecache() {
      for (const timer of switching.scheduled) clearTimeout(timer)
      switching.scheduled = []
      if (!switching.precacheEnabled) return
      for (let i = 0; i < VARIANTS.length; i++) {
        if (switching.precache.has(i)) continue
        const timer = setTimeout(() => {
          if (!switching.precacheEnabled) return
          const surface = bakeVariant(model, i)
          if (surface !== null) switching.precache.set(i, surface)
        }, 120 * (i + 1))
        switching.scheduled.push(timer)
      }
    }

    /** 右侧预缓存路径：命中时一次 drawImage，未命中时临时烘焙再贴一次。 */
    function renderCached(ctx, variantIndex) {
      const started = performance.now()
      let calls = 0
      const sureEnabled = switching.precacheEnabled
      if (sureEnabled && switching.precache.has(variantIndex)) {
        const surface = switching.precache.get(variantIndex)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, CONFIG.SWITCH_WIDTH, CONFIG.SWITCH_HEIGHT)
        ctx.drawImage(surface, 0, 0)
        calls = 1
        switching.cacheHit = true
      } else {
        // 未命中：现场烘焙一份完整场景并存入缓存，再贴到画布。
        const surface = bakeVariant(model, variantIndex)
        if (surface !== null) switching.precache.set(variantIndex, surface)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, CONFIG.SWITCH_WIDTH, CONFIG.SWITCH_HEIGHT)
        renderSceneLive(ctx, model, variantIndex, false)
        if (surface !== null) {
          ctx.drawImage(surface, 0, 0)
          calls = 9 // 8 块烘焙 + 1 次贴图
        } else {
          calls = 8
        }
        switching.cacheHit = false
      }
      switching.cachedCalls = calls
      switching.cachedMs = performance.now() - started
    }

    /** 执行一次切换：两条路径同时切到目标场景，并记录调用次数与耗时。 */
    function switchTo(variantIndex) {
      switching.current = variantIndex
      select.value = String(variantIndex)
      switching.lastSwitchAt = performance.now()

      const liveStarted = performance.now()
      switching.liveCalls = renderSceneLive(liveCtx, model, variantIndex, true)
      switching.liveMs = performance.now() - liveStarted

      renderCached(cachedCtx, variantIndex)
    }

    // 交互控件。
    select.addEventListener('change', () => {
      switchTo(Number(select.value))
    })
    cycleButton.addEventListener('click', () => {
      switchTo((switching.current + 1) % VARIANTS.length)
    })
    precacheToggle.addEventListener('change', () => {
      switching.precacheEnabled = precacheToggle.checked
      if (!switching.precacheEnabled) {
        for (const timer of switching.scheduled) clearTimeout(timer)
        switching.scheduled = []
      } else {
        schedulePrecache()
      }
      switchTo(switching.current)
    })
    resetButton.addEventListener('click', () => {
      switching.precache.clear()
      schedulePrecache()
      switchTo(switching.current)
    })

    // 初始：先画第一帧（缓存路径首次会临时烘焙并存入），再按时间表预热剩余场景。
    switching.precacheEnabled = precacheToggle.checked
    switchTo(0)
    schedulePrecache()

    state.switching = switching
    return switching
  }

  ns.VARIANTS = VARIANTS
  ns.setupSwitching = setupSwitching
  ns.bakeVariant = bakeVariant
})()
