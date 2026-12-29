import { ref, onMounted, onUnmounted } from 'vue'

const DESKTOP_MAX_PARTICLES = 72
const MOBILE_MAX_PARTICLES = 24
const MOBILE_BREAKPOINT = 640

/**
 * 粒子背景 Canvas 引擎：
 * - 自动响应 prefers-reduced-motion: reduce（跳过动画并清空画布）
 * - 页面切到后台（document.visibilityState !== 'visible'）自动暂停 RAF 循环
 * - 粒子数量封顶（桌面 <= 72，手机 <= 24），避免 4K 高分屏下高 CPU/GPU 耗电
 */
export function useParticles(externalCanvasRef = null) {
  const particleCanvas = externalCanvasRef || ref(null)

  let animationId = null
  let particles = []
  let running = false

  const reducedMotionMql =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null

  function isReducedMotion() {
    return Boolean(reducedMotionMql && reducedMotionMql.matches)
  }

  function isPageVisible() {
    return typeof document === 'undefined' || document.visibilityState === 'visible'
  }

  function computeParticleCount(width, height) {
    if (width < MOBILE_BREAKPOINT) {
      return Math.min(MOBILE_MAX_PARTICLES, Math.floor((width * height) / 18000))
    }
    return Math.min(DESKTOP_MAX_PARTICLES, Math.floor((width * height) / 15000))
  }

  function createParticles(width, height) {
    const count = computeParticleCount(width, height)
    const list = []
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 3 + 1,
        speedX: (Math.random() - 0.5) * 0.5,
        speedY: (Math.random() - 0.5) * 0.5,
        opacity: Math.random() * 0.5 + 0.2,
        hue: 210 + Math.random() * 30
      })
    }
    return list
  }

  function clearCanvas() {
    const canvas = particleCanvas.value
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
  }

  function stopLoop() {
    running = false
    if (animationId != null) {
      cancelAnimationFrame(animationId)
      animationId = null
    }
  }

  function startLoop() {
    if (running || isReducedMotion() || !isPageVisible()) return
    const canvas = particleCanvas.value
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    running = true

    const animate = () => {
      if (!running || isReducedMotion() || !isPageVisible()) {
        running = false
        animationId = null
        return
      }

      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        p.x += p.speedX
        p.y += p.speedY

        if (p.x < 0 || p.x > w) p.speedX *= -1
        if (p.y < 0 || p.y > h) p.speedY *= -1

        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        ctx.fillStyle = `hsla(${p.hue}, 70%, 70%, ${p.opacity})`
        ctx.fill()

        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size * 2, 0, Math.PI * 2)
        ctx.fillStyle = `hsla(${p.hue}, 60%, 75%, ${p.opacity * 0.3})`
        ctx.fill()
      }

      for (let i = 0; i < particles.length; i++) {
        const p1 = particles[i]
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j]
          const dx = p1.x - p2.x
          const dy = p1.y - p2.y
          const distSq = dx * dx + dy * dy
          if (distSq < 14400) {
            const distance = Math.sqrt(distSq)
            ctx.beginPath()
            ctx.moveTo(p1.x, p1.y)
            ctx.lineTo(p2.x, p2.y)
            ctx.strokeStyle = `hsla(210, 60%, 70%, ${0.08 * (1 - distance / 120)})`
            ctx.lineWidth = 0.5
            ctx.stroke()
          }
        }
      }

      animationId = requestAnimationFrame(animate)
    }

    animationId = requestAnimationFrame(animate)
  }

  function initParticles() {
    const canvas = particleCanvas.value
    if (!canvas) return
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    if (isReducedMotion()) {
      stopLoop()
      particles = []
      clearCanvas()
      return
    }

    particles = createParticles(canvas.width, canvas.height)
    if (isPageVisible()) {
      startLoop()
    }
  }

  function handleResize() {
    const canvas = particleCanvas.value
    if (!canvas) return
    const nextW = window.innerWidth
    const nextH = window.innerHeight
    canvas.width = nextW
    canvas.height = nextH

    if (isReducedMotion()) {
      stopLoop()
      particles = []
      clearCanvas()
      return
    }

    const targetCount = computeParticleCount(nextW, nextH)
    if (particles.length > targetCount) {
      particles.length = targetCount
    } else if (particles.length < targetCount) {
      const extra = createParticles(nextW, nextH).slice(0, targetCount - particles.length)
      particles.push(...extra)
    }
    for (const p of particles) {
      if (p.x > nextW) p.x = Math.random() * nextW
      if (p.y > nextH) p.y = Math.random() * nextH
    }
  }

  function handleVisibilityChange() {
    if (isPageVisible()) {
      if (!isReducedMotion()) startLoop()
    } else {
      stopLoop()
    }
  }

  function handleMotionPreferenceChange() {
    if (isReducedMotion()) {
      stopLoop()
      particles = []
      clearCanvas()
    } else {
      initParticles()
    }
  }

  onMounted(() => {
    initParticles()
    window.addEventListener('resize', handleResize, { passive: true })
    document.addEventListener('visibilitychange', handleVisibilityChange)
    if (reducedMotionMql) {
      if (typeof reducedMotionMql.addEventListener === 'function') {
        reducedMotionMql.addEventListener('change', handleMotionPreferenceChange)
      } else if (typeof reducedMotionMql.addListener === 'function') {
        reducedMotionMql.addListener(handleMotionPreferenceChange)
      }
    }
  })

  onUnmounted(() => {
    stopLoop()
    window.removeEventListener('resize', handleResize)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    if (reducedMotionMql) {
      if (typeof reducedMotionMql.removeEventListener === 'function') {
        reducedMotionMql.removeEventListener('change', handleMotionPreferenceChange)
      } else if (typeof reducedMotionMql.removeListener === 'function') {
        reducedMotionMql.removeListener(handleMotionPreferenceChange)
      }
    }
  })

  return {
    particleCanvas,
    initParticles
  }
}
