/**
 * 惯性引擎：触控松手 / AddScrollVelocity / AddZoomVelocity 的减速滑行。
 *
 * 依赖动画引擎的 cancelActiveAnimation（惯性开始前须停掉进行中的动画），
 * 二者共享 completed 事件与 correlation ID 契约；反过来动画引擎也通过
 * registerInertiaCancel 注入的取消回调在启动新动画前停住惯性，确保同一时刻
 * 只有一路 rAF 在写 offset。逐帧积分用 frame-timing 的非负帧长：rAF 时间戳
 * 可能早于启动时读到的 performance.now()，负帧长会让惯性反向位移并放大速度。
 */
/* oxlint-disable max-statements, no-ternary, no-magic-numbers, id-length --
 * 惯性引擎属于 FluereScrollView 的复杂交互流程（对齐 WinUI 3 ScrollView）：
 * 结构性的 0/1 字面量（速度衰减边界）与 Vector2 风格的 { x, y } 分量名属
 * API 对齐需要，强行套用结构风格规则会把单帧流程拆成碎片。
 */
import { onScopeDispose, type Ref } from 'vue'
import { DEFAULT_INERTIA_DECAY, SCROLL_CHASE_EPSILON, ZOOM_INERTIA_EPSILON } from './constants'
import type { ScrollViewCore } from './core'
import { frameStepSeconds } from './frame-timing'
import type { AnimationEngine } from './use-animation'

/** 惯性引擎暴露给其他模块的对象 */
interface InertiaEngine {
  /** 取消进行中的惯性并（如配置了）补发 completed 事件；返回是否确实取消了惯性 */
  cancelInertia: () => boolean
  /** 以给定速度 / 衰减启动一段滚动或缩放惯性 */
  startInertia: (options: InertiaStartOptions) => void
}

interface InertiaStartOptions {
  /** 惯性类型：scroll（默认）或 zoom */
  kind?: 'scroll' | 'zoom'
  velocityX: number
  velocityY: number
  decayX: number
  decayY: number
  /** 缩放轴速度（zoom 时使用） */
  velocityZ?: number
  /** 缩放轴衰减率（zoom 时使用，默认 DEFAULT_INERTIA_DECAY） */
  decayZ?: number
  /** 缩放中心点（zoom 时使用） */
  centerX?: number
  centerY?: number
  /** 结束时是否补发 completed 事件（触控松手为 false，Add*Velocity 为 true） */
  emitCompletion?: boolean
  correlationId?: number
}

interface InertiaState {
  kind: 'scroll' | 'zoom'
  correlationId: number
  emitCompletion: boolean
  lastTime: number
  raf: number
  step: (seconds: number) => boolean
}

interface AxisOptions {
  velocity: number
  decay: number
  clamp: (value: number) => number
  snap: (value: number, from?: number) => number
  impulse: boolean
  epsilon: number
}

const finiteOrZero = (value = 0): number => (Number.isFinite(value) ? value : 0)

/**
 * WinUI 3 winui3/release/2.7.1-experimental（b237d09）
 * src/controls/dev/ScrollPresenter/ScrollPresenter.cpp 由 InteractionTracker 计算自然终点，
 * 再用 SnapPoint.cpp 的 RestingPoint 修正。Web 沿用本组件的指数衰减模型：
 * v(t) = v₀ · (1 - decay)ᵗ，积分得到自然位移 v₀ / -ln(1 - decay)。
 * 在首帧前选定终点，整段滑行平滑趋近它，避免临停时突然跳到相邻吸附点。
 */
const axisMotion = (position: Ref<number>, options: AxisOptions) => {
  const { velocity, decay, clamp, snap, epsilon } = options
  // 原生将衰减率限制在 [0, 1]。Web 零衰减没有有限终点，回退默认值。
  const valid = decay > 0 && decay < 1
  const rate = -Math.log1p(-(valid ? decay : DEFAULT_INERTIA_DECAY))
  const speed = Number.isFinite(decay) && decay >= 1 ? 0 : finiteOrZero(velocity)
  const projected = position.value + speed / rate
  const natural = clamp(projected)
  const target = snap(natural, options.impulse ? position.value : undefined)
  // 未改变落点时保留原速度，滑出范围就停在边界，无须在边界前缓慢减速。
  const coast = target === natural && Number.isFinite(projected)
  const end = coast ? projected : target
  // 吸附时的行程与原速度脱钩，避免极低的衰减率使视图长期停在两点之间。
  const approach = coast ? rate : -Math.log1p(-DEFAULT_INERTIA_DECAY)

  return (seconds: number): boolean => {
    const from = position.value
    const to = clamp(end)
    if (seconds === 0 || from === to) {
      return from === to
    }
    const next = clamp(from + (end - from) * -Math.expm1(-approach * seconds))
    // 大坐标下余量可能小于浮点分辨率，继续请求下一帧也不会再推进。
    position.value = Math.abs(to - from) <= epsilon || next === from ? to : next
    return position.value === to
  }
}

const useInertia = (core: ScrollViewCore, animation: AnimationEngine): InertiaEngine => {
  const { offsetX, offsetY, zoomFactor, clampX, clampY, commitView, setState } = core

  let inertia: InertiaState | undefined = undefined

  const complete = (current: InertiaState): void => {
    if (!current.emitCompletion) {
      return
    }
    if (current.kind === 'scroll') {
      core.emitScrollCompleted(current.correlationId)
    } else {
      core.emitZoomCompleted(current.correlationId)
    }
  }

  const cancelInertia = (): boolean => {
    if (!inertia) {
      return false
    }
    const cancelled = inertia
    globalThis.cancelAnimationFrame(cancelled.raf)
    inertia = undefined
    complete(cancelled)
    return true
  }

  animation.registerInertiaCancel(cancelInertia)

  const scrollMotion = (options: InertiaStartOptions) => {
    // 只有 Add*Velocity 会请求 completed，属于冲量输入。手势松开保持自然落点。
    const impulse = options.emitCompletion !== false
    const stepX = axisMotion(offsetX, {
      impulse,
      velocity: options.velocityX,
      decay: options.decayX,
      snap: core.snapX,
      clamp: clampX,
      epsilon: SCROLL_CHASE_EPSILON,
    })
    const stepY = axisMotion(offsetY, {
      impulse,
      velocity: options.velocityY,
      decay: options.decayY,
      snap: core.snapY,
      clamp: clampY,
      epsilon: SCROLL_CHASE_EPSILON,
    })
    return (seconds: number): boolean => {
      const doneX = stepX(seconds)
      const doneY = stepY(seconds)
      return doneX && doneY
    }
  }

  const zoomMotion = (options: InertiaStartOptions) => {
    const base = zoomFactor.value
    const x = offsetX.value
    const y = offsetY.value
    const cx = finiteOrZero(options.centerX)
    const cy = finiteOrZero(options.centerY)
    // 远离原点时极小的倍率变化也会放大成明显的平移，终帧同时限制像素误差。
    const distance = Math.max(1, Math.abs(x + cx), Math.abs(y + cy))
    const step = axisMotion(zoomFactor, {
      impulse: options.emitCompletion !== false,
      velocity: options.velocityZ ?? 0,
      decay: options.decayZ ?? DEFAULT_INERTIA_DECAY,
      snap: core.snapZoom,
      clamp: core.clampZoom,
      epsilon: Math.min(ZOOM_INERTIA_EPSILON, (SCROLL_CHASE_EPSILON * base) / distance),
    })
    return (seconds: number): boolean => {
      const previous = zoomFactor.value
      const done = step(seconds)
      if (zoomFactor.value !== previous) {
        const ratio = zoomFactor.value / base
        offsetX.value = clampX(core.scaleAboutCenter(x, cx, ratio))
        offsetY.value = clampY(core.scaleAboutCenter(y, cy, ratio))
      }
      return done
    }
  }

  const inertiaTick = (now: number): void => {
    const current = inertia
    if (!current) {
      return
    }
    const deltaTime = frameStepSeconds(now, current.lastTime)
    current.lastTime = now
    const x = offsetX.value
    const y = offsetY.value
    const zoom = zoomFactor.value
    const done = current.step(deltaTime)
    if (x !== offsetX.value || y !== offsetY.value || zoom !== zoomFactor.value) {
      commitView()
    }
    // viewChanged 回调可同步发起新操作，旧惯性不得覆盖新状态或再排一帧。
    if (inertia !== current) {
      return
    }
    if (done) {
      inertia = undefined
      setState('idle')
      complete(current)
      return
    }
    current.raf = globalThis.requestAnimationFrame(inertiaTick)
  }

  const startInertia = (options: InertiaStartOptions): void => {
    animation.cancelActiveAnimation()
    const kind = options.kind ?? 'scroll'
    inertia = {
      kind,
      correlationId: options.correlationId ?? core.nextId(),
      emitCompletion: options.emitCompletion ?? true,
      lastTime: globalThis.performance.now(),
      step: kind === 'scroll' ? scrollMotion(options) : zoomMotion(options),
      raf: globalThis.requestAnimationFrame(inertiaTick),
    }
    setState('inertia')
  }

  onScopeDispose(() => {
    if (inertia) {
      globalThis.cancelAnimationFrame(inertia.raf)
    }
    inertia = undefined
  })

  return { cancelInertia, startInertia }
}

export { axisMotion, useInertia, type InertiaEngine, type InertiaStartOptions }
