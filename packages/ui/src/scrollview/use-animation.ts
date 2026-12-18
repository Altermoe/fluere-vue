import { useReducedMotion } from '@fluere-vue/hooks'
/**
 * 离散滚动和缩放按 ScrollPresenter 的距离公式确定时长。连续滚轮、滚动条
 * 按住连发时改为逐帧追踪目标，重定向不需要重启动画。
 * 同一时刻仅允许一个动画或一段惯性写入视图。
 */
/* oxlint-disable max-statements, max-params, no-magic-numbers, no-ternary, id-length, capitalized-comments --
 * 动画状态机属于 FluereScrollView 的复杂交互流程（对齐 WinUI 3 ScrollView）：
 * 结构性的 0/1 字面量（贝塞尔系数、进度边界）与 Vector2 风格 { x, y }
 * 分量名属 API 对齐需要；SSR 探测注释以 API 名（matchMedia）开头，
 * 强行套用结构风格规则会把单帧流程拆成碎片。
 */
import { onScopeDispose } from 'vue'
import {
  DECELERATE_P0_X,
  DECELERATE_P0_Y,
  DECELERATE_P1_X,
  DECELERATE_P1_Y,
  NEWTON_DERIVATIVE_TOLERANCE,
  NEWTON_MAX_ITERATIONS,
  NEWTON_TOLERANCE,
  SCROLL_CHASE_DECAY,
  SCROLL_CHASE_EPSILON,
} from './constants'
import type { ScrollViewCore } from './core'
import { frameElapsedMs, frameStepSeconds } from './frame-timing'
import type { ScrollingAnimationMode } from './types'
import type { ScrollBars } from './use-scroll-bars'

/** 动画引擎暴露给其他模块的对象 */
interface AnimationEngine {
  /** 解析动画模式：enabled/disabled 直通，auto 按 reduced-motion 判定 */
  resolveAnimationMode: (mode: ScrollingAnimationMode | undefined) => ScrollingAnimationMode
  /**
   * 取消进行中的滚动动画、缩放动画与惯性，并补发对应的 completed 事件。
   * 返回是否确实打断了某个正在推进的活动（调用方据此把 interactionState 归位）。
   *
   * 三者共用同一组 offset / zoom 写入通道（单一写入者），因此任何「接管」动作都
   * 应通过本方法先停住旧的推进，再启动自己的推进。
   */
  cancelActiveAnimation: () => boolean
  /**
   * 由惯性引擎注册自身的取消回调（返回是否确实取消了惯性）。use-animation 先于
   * use-inertia 创建，且不应反向依赖它，故取消惯性通过注册回调实现。
   */
  registerInertiaCancel: (cancel: () => boolean) => void
  /**
   * 统一滚动原语：把目标偏移交给滚动驱动缓动。
   *  - retarget=false（scrollTo / scrollBy / 键盘 / 轨道翻页 / bringIntoView）：
   *    取消旧动画，从当前位置向新目标缓动；
   *  - retarget=true（滚轮连续增量）：在运行中的动画上平滑续接目标；无进行中
   *    动画时启动一段不补发 scroll-completed 的连续动画。
   */
  animateScrollTo: (
    toX: number,
    toY: number,
    correlationId: number,
    retarget?: boolean,
    options?: AnimationOptions,
  ) => void
  /** 读取当前滚动目标（无滚动动画时即当前 offset），供滚轮 / 链式计算实际增量 */
  getScrollTarget: (dx?: number, dy?: number) => { x: number; y: number }
  getZoomTarget: () => number
  /** 启动一段围绕中心点不变的 zoom 动画（内部取消旧动画） */
  animateZoomTo: (
    nextZoom: number,
    centerPoint: { x: number; y: number },
    correlationId: number,
    options?: AnimationOptions,
  ) => void
}

interface AnimationOptions {
  duration: number
  easing?: (progress: number) => number
}

interface AnimationBase extends AnimationOptions {
  correlationId: number
  startTime: number
  raf: number
  baseOffsetX: number
  baseOffsetY: number
}

interface ScrollAnimation extends AnimationBase {
  kind: 'scroll'
  targetX: number
  targetY: number
  emitCompletion: boolean
  continuous: boolean
  lastTime: number
}

interface ZoomAnimation extends AnimationBase {
  kind: 'zoom'
  fromZoom: number
  toZoom: number
  centerX: number
  centerY: number
}

type ActiveAnimation = ScrollAnimation | ZoomAnimation

// ScrollPresenter::GetPositionAnimation / GetZoomFactorAnimation 先截断距离再乘单位时间。
const durationFor = (distance: number, msPerUnit: number): number =>
  Math.min(1000, Math.max(50, Math.trunc(distance) * msPerUnit))
const scrollDuration = (dx: number, dy: number): number => durationFor(Math.hypot(dx, dy), 5)
const zoomDuration = (delta: number): number => durationFor(Math.abs(delta), 250)

/* ---- 缓动曲线（Fluent decelerate cubic-bezier(0.1, 0.9, 0.2, 1)） ---- */

/** 三次贝塞尔采样：给定 x 求 y（用于自定义缓动曲线） */
const cubicBezierSampleX = (
  progress: number,
  coefficients: { cubic: number; quadratic: number; linear: number },
): number =>
  ((coefficients.cubic * progress + coefficients.quadratic) * progress + coefficients.linear) *
  progress

const decelerateEase = (progress: number): number => {
  const coefficientCx = 3 * DECELERATE_P0_X
  const coefficientBx = 3 * (DECELERATE_P1_X - DECELERATE_P0_X) - coefficientCx
  const coefficientAx = 1 - coefficientCx - coefficientBx
  const coefficientCy = 3 * DECELERATE_P0_Y
  const coefficientBy = 3 * (DECELERATE_P1_Y - DECELERATE_P0_Y) - coefficientCy
  const coefficientAy = 1 - coefficientCy - coefficientBy

  // 用牛顿法解 x(t) = 给定进度
  let sample = Math.min(Math.max(progress, 0), 1)
  for (let index = 0; index < NEWTON_MAX_ITERATIONS; index++) {
    const value = cubicBezierSampleX(sample, {
      cubic: coefficientAx,
      quadratic: coefficientBx,
      linear: coefficientCx,
    })
    if (Math.abs(value - progress) < NEWTON_TOLERANCE) {
      break
    }
    const derivative = (3 * coefficientAx * sample + 2 * coefficientBx) * sample + coefficientCx
    if (Math.abs(derivative) < NEWTON_DERIVATIVE_TOLERANCE) {
      break
    }
    sample -= (value - progress) / derivative
    sample = Math.min(Math.max(sample, 0), 1)
  }
  return cubicBezierSampleX(sample, {
    cubic: coefficientAy,
    quadratic: coefficientBy,
    linear: coefficientCy,
  })
}

const sampleProgress = (current: ActiveAnimation, now: number): number => {
  const elapsed = frameElapsedMs(now, current.startTime)
  if (elapsed >= current.duration) {
    return 1
  }
  const progress = elapsed / current.duration
  const eased = current.easing?.(progress)
  return eased !== undefined && Number.isFinite(eased) ? eased : decelerateEase(progress)
}

const useAnimation = (core: ScrollViewCore, bars: ScrollBars): AnimationEngine => {
  const { offsetX, offsetY, zoomFactor, clampX, clampY, commitView, setState } = core
  const reducedMotion = useReducedMotion()
  const resolveAnimationMode = (
    mode: ScrollingAnimationMode | undefined,
  ): ScrollingAnimationMode =>
    mode && mode !== 'auto' ? mode : reducedMotion.value ? 'disabled' : 'enabled'

  let active: ActiveAnimation | undefined = undefined
  let inertiaCancel: (() => boolean) | undefined = undefined

  const registerInertiaCancel = (cancel: () => boolean): void => {
    inertiaCancel = cancel
  }

  const complete = (current: ActiveAnimation): void => {
    if (current.kind === 'zoom') {
      core.emitZoomCompleted(current.correlationId)
    } else if (current.emitCompletion) {
      core.emitScrollCompleted(current.correlationId)
    }
  }

  const cancelActiveAnimation = (): boolean => {
    const current = active
    if (!current) {
      return inertiaCancel?.() ?? false
    }
    active = undefined
    globalThis.cancelAnimationFrame(current.raf)
    complete(current)
    return true
  }

  const applyScrollFrame = (current: ScrollAnimation, now: number): boolean => {
    current.targetX = clampX(current.targetX)
    current.targetY = clampY(current.targetY)
    const deltaTime = frameStepSeconds(now, current.lastTime)
    current.lastTime = now
    if (current.continuous) {
      const dx = current.targetX - offsetX.value
      const dy = current.targetY - offsetY.value
      if (Math.abs(dx) > SCROLL_CHASE_EPSILON || Math.abs(dy) > SCROLL_CHASE_EPSILON) {
        const step = 1 - Math.exp(-SCROLL_CHASE_DECAY * deltaTime)
        offsetX.value = clampX(offsetX.value + dx * step)
        offsetY.value = clampY(offsetY.value + dy * step)
        return false
      }
    } else if (frameElapsedMs(now, current.startTime) < current.duration) {
      const eased = sampleProgress(current, now)
      offsetX.value = clampX(current.baseOffsetX + (current.targetX - current.baseOffsetX) * eased)
      offsetY.value = clampY(current.baseOffsetY + (current.targetY - current.baseOffsetY) * eased)
      return false
    }
    offsetX.value = current.targetX
    offsetY.value = current.targetY
    return true
  }

  const applyZoomFrame = (current: ZoomAnimation, now: number): boolean => {
    current.toZoom = core.clampZoom(current.toZoom)
    const finished = frameElapsedMs(now, current.startTime) >= current.duration
    const nextZoom = finished
      ? current.toZoom
      : core.clampZoom(
          current.fromZoom + (current.toZoom - current.fromZoom) * sampleProgress(current, now),
        )
    zoomFactor.value = nextZoom
    const ratio = nextZoom / current.fromZoom
    offsetX.value = clampX(core.scaleAboutCenter(current.baseOffsetX, current.centerX, ratio))
    offsetY.value = clampY(core.scaleAboutCenter(current.baseOffsetY, current.centerY, ratio))
    return finished
  }

  const tick = (now: number): void => {
    const current = active
    if (!current) {
      return
    }
    const beforeX = offsetX.value
    const beforeY = offsetY.value
    const beforeZoom = zoomFactor.value
    const finished =
      current.kind === 'scroll' ? applyScrollFrame(current, now) : applyZoomFrame(current, now)
    if (offsetX.value !== beforeX || offsetY.value !== beforeY || zoomFactor.value !== beforeZoom) {
      commitView()
    }
    // 事件处理函数可能在当前帧同步发起另一条命令。
    if (active !== current) {
      return
    }
    if (finished) {
      active = undefined
      setState('idle')
      complete(current)
    } else {
      current.raf = globalThis.requestAnimationFrame(tick)
    }
  }

  const start = (current: ActiveAnimation): void => {
    cancelActiveAnimation()
    active = current
    current.raf = globalThis.requestAnimationFrame(tick)
    setState('animation')
    bars.showBars(true)
  }

  const animateScrollTo = (
    toX: number,
    toY: number,
    correlationId: number,
    retarget = false,
    options?: AnimationOptions,
  ): void => {
    const targetX = clampX(toX)
    const targetY = clampY(toY)
    if (retarget && active?.kind === 'scroll') {
      active.targetX = targetX
      active.targetY = targetY
      active.continuous = true
      return
    }
    const now = globalThis.performance.now()
    start({
      kind: 'scroll',
      correlationId,
      raf: 0,
      targetX,
      targetY,
      baseOffsetX: offsetX.value,
      baseOffsetY: offsetY.value,
      continuous: retarget,
      emitCompletion: !retarget,
      startTime: now,
      lastTime: now,
      duration:
        options?.duration ?? scrollDuration(targetX - offsetX.value, targetY - offsetY.value),
      easing: options?.easing,
    })
  }

  const animateZoomTo = (
    nextZoom: number,
    centerPoint: { x: number; y: number },
    correlationId: number,
    options?: AnimationOptions,
  ): void => {
    const toZoom = core.clampZoom(nextZoom)
    start({
      kind: 'zoom',
      correlationId,
      raf: 0,
      startTime: globalThis.performance.now(),
      duration: options?.duration ?? zoomDuration(toZoom - zoomFactor.value),
      easing: options?.easing,
      fromZoom: zoomFactor.value,
      toZoom,
      baseOffsetX: offsetX.value,
      baseOffsetY: offsetY.value,
      centerX: centerPoint.x,
      centerY: centerPoint.y,
    })
  }

  // 同向的连续输入按目标累加，反向时立即从实际位置调头。
  const getScrollTarget = (dx = 0, dy = 0): { x: number; y: number } => {
    const x = offsetX.value
    const y = offsetY.value
    if (active?.kind !== 'scroll') {
      return { x, y }
    }
    return {
      x: (active.targetX - x) * dx < 0 ? x : active.targetX,
      y: (active.targetY - y) * dy < 0 ? y : active.targetY,
    }
  }

  const getZoomTarget = (): number => (active?.kind === 'zoom' ? active.toZoom : zoomFactor.value)

  onScopeDispose(() => {
    if (active) {
      globalThis.cancelAnimationFrame(active.raf)
      active = undefined
    }
  })

  return {
    resolveAnimationMode,
    cancelActiveAnimation,
    registerInertiaCancel,
    animateScrollTo,
    getScrollTarget,
    getZoomTarget,
    animateZoomTo,
  }
}

export { useAnimation, decelerateEase, scrollDuration, zoomDuration, type AnimationEngine }
