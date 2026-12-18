/**
 * 触摸和笔共用的平移、捏合与链式传递。对照 microsoft-ui-xaml
 * winui3/release/2.7.1-experimental (b237d09) src/controls/dev/ScrollPresenter/
 * ScrollPresenter.cpp 的 OnPointerPressed、SetupVisualInteractionSourceRailingMode
 * 与 SetupVisualInteractionSourceChainingMode。
 *
 * Web 没有 InteractionTracker。起点所属视图采样，各层只消耗未处理的位移或倍率。
 * 触摸和笔的 auto / always 到边界后继续交接，never 截止。锁轴阈值和速度滤波
 * 属于 Web 手势实现，不对应 Windows 系统内部的物理参数。
 */
/* oxlint-disable max-statements, max-params, no-ternary, no-magic-numbers, id-length --
 * 手势采样、二维坐标及各层累积速度需要结构性的 0/1、短坐标名及滚动引擎参数。
 */
import { onScopeDispose, watch } from 'vue'
import {
  DEFAULT_INERTIA_DECAY,
  INERTIA_SPEED_THRESHOLD,
  MIN_POINTER_DELTA_TIME,
  MS_PER_SECOND,
  RAIL_THRESHOLD,
  VELOCITY_SMOOTHING_ALPHA,
  VELOCITY_SMOOTHING_BETA,
} from './constants'
import type { ScrollViewCore } from './core'
import { createScrollChain, isInputIgnored } from './scroll-chain'
import type { ClientPoint } from './scroll-chain'
import type { AnimationEngine } from './use-animation'
import type { InertiaEngine } from './use-inertia'
import { applyPinch, samplePinch } from './use-pinch-input'
import type { PinchSample } from './use-pinch-input'
import { useScrollApi, type ScrollApi } from './use-scroll-api'
import type { ScrollBars } from './use-scroll-bars'

type Source = 'touch' | 'pen'
interface PanSample extends ClientPoint {
  id: number
  /** 在原生滚动区等待主轴判定时，保留实际按下时刻用于计算首帧速度。 */
  time?: number
}

interface PanGesture {
  begin: (sample: PanSample, source: Source) => boolean
  move: (samples: PanSample[]) => void
  end: (id: number, cancelled: boolean) => void
}

interface Layer {
  core: ScrollViewCore
  bars: ScrollBars
  animation: AnimationEngine
  inertia: InertiaEngine
  api: ScrollApi
}

interface Motion {
  vx: number
  vy: number
  moved: boolean
  zoomCenter?: ClientPoint
}

const chain = createScrollChain<Layer>()
// 浏览器没有原生 InteractionTracker 速度，超过本采样窗口不再续滑。
const PAN_RELEASE_PAUSE_MS = 100

const dominantAxis = (core: ScrollViewCore, dx: number, dy: number) => {
  if (Math.abs(dx) > Math.abs(dy)) {
    return core.props.horizontalScrollRailMode === 'enabled' ? 'horizontal' : 'both'
  }
  return core.props.verticalScrollRailMode === 'enabled' ? 'vertical' : 'both'
}

/** 仅对停止时的结果吸附。抬手后仍将滑行的视图由惯性引擎收尾。 */
const settle = (layer: Layer, motion: Motion, cancelled: boolean): void => {
  const { core, bars, animation, inertia } = layer
  const { offsetX, offsetY, zoomFactor, setState } = core
  bars.panningActive.value = false
  if (core.interactionState.value !== 'interaction') {
    return
  }
  if (!cancelled && motion.moved) {
    const velocityX =
      core.canScrollHorizontal() && core.clampX(offsetX.value + motion.vx) !== offsetX.value
        ? motion.vx * MS_PER_SECOND
        : 0
    const velocityY =
      core.canScrollVertical() && core.clampY(offsetY.value + motion.vy) !== offsetY.value
        ? motion.vy * MS_PER_SECOND
        : 0
    if (
      !motion.zoomCenter &&
      animation.resolveAnimationMode('auto') === 'enabled' &&
      Math.hypot(velocityX, velocityY) > INERTIA_SPEED_THRESHOLD
    ) {
      inertia.startInertia({
        velocityX,
        velocityY,
        decayX: DEFAULT_INERTIA_DECAY,
        decayY: DEFAULT_INERTIA_DECAY,
        emitCompletion: false,
      })
      return
    }
    if (motion.zoomCenter) {
      if (core.snapZoom(zoomFactor.value) !== zoomFactor.value) {
        layer.api.zoomTo(zoomFactor.value, motion.zoomCenter)
        return
      }
    } else if (
      core.snapX(offsetX.value) !== offsetX.value ||
      core.snapY(offsetY.value) !== offsetY.value
    ) {
      layer.api.scrollTo(offsetX.value, offsetY.value)
      return
    }
  }
  setState('idle')
}

/** 输入与传给父层的增量采用屏幕坐标。每层各自还原变换比例和 RTL 偏移。 */
const consumePan = (core: ScrollViewCore, delta: ClientPoint) => {
  const { offsetX, offsetY, viewportEl } = core
  const viewport = viewportEl.value
  if (!delta.x && !delta.y) {
    return { x: 0, y: 0, remaining: delta }
  }
  const bounds = viewport?.getBoundingClientRect()
  const scaleX = viewport?.clientWidth && bounds?.width ? bounds.width / viewport.clientWidth : 1
  const scaleY =
    viewport?.clientHeight && bounds?.height ? bounds.height / viewport.clientHeight : 1
  const factorX = core.isRtl() ? -scaleX : scaleX
  const requestedX = offsetX.value + delta.x / factorX
  const requestedY = offsetY.value + delta.y / scaleY
  const nextX = core.canScrollHorizontal() ? core.clampX(requestedX) : offsetX.value
  const nextY = core.canScrollVertical() ? core.clampY(requestedY) : offsetY.value
  const x = nextX - offsetX.value
  const y = nextY - offsetY.value
  return {
    x,
    y,
    remaining: {
      x: core.props.horizontalScrollChainMode === 'never' ? 0 : (requestedX - nextX) * factorX,
      y: core.props.verticalScrollChainMode === 'never' ? 0 : (requestedY - nextY) * scaleY,
    },
  }
}

const usePanGesture = (
  core: ScrollViewCore,
  bars: ScrollBars,
  animation: AnimationEngine,
  inertia: InertiaEngine,
  api: ScrollApi = useScrollApi(core, animation, inertia),
): PanGesture => {
  const owner = { core, bars, animation, inertia, api }
  const active = new Map<number, PanSample>()
  const participating = new Map<Layer, Motion>()
  let source: Source = 'touch'
  let start: PanSample | undefined = undefined
  let previous: PanSample | undefined = undefined
  let pinch: PinchSample | undefined = undefined
  let lastTime = 0
  let axis: 'horizontal' | 'vertical' | 'both' | undefined = undefined

  watch(
    core.rootEl,
    (root, _, cleanup) => {
      if (root) {
        chain.register(root, owner)
        cleanup(() => chain.unregister(root))
      }
    },
    { flush: 'sync', immediate: true },
  )

  const join = (layer: Layer): Motion => {
    const current = participating.get(layer)
    if (current && layer.core.interactionState.value === 'interaction') {
      return current
    }
    layer.animation.cancelActiveAnimation()
    layer.bars.panningActive.value = true
    layer.core.setState('interaction')
    layer.bars.showBars(true, source)
    const motion = { vx: 0, vy: 0, moved: false }
    participating.set(layer, motion)
    return motion
  }

  const finish = (cancelled: boolean): void => {
    for (const [layer, motion] of participating) {
      settle(layer, motion, cancelled || isInputIgnored(layer.core, source))
    }
    participating.clear()
  }
  onScopeDispose(() => finish(true))

  const pan = (point: PanSample): void => {
    if (!previous || !start) {
      return
    }
    const now = globalThis.performance.now()
    const elapsed = Math.max(MIN_POINTER_DELTA_TIME, now - lastTime)
    const dx = start.x - point.x
    const dy = start.y - point.y
    if (!axis && Math.hypot(dx, dy) > RAIL_THRESHOLD) {
      axis = dominantAxis(core, dx, dy)
    }
    let delta = {
      x: axis === 'vertical' ? 0 : previous.x - point.x,
      y: axis === 'horizontal' ? 0 : previous.y - point.y,
    }
    previous = point
    lastTime = now

    // 速度只计入实际移动量。碰到边界后，内层不能在松手时再沿同一轴启动惯性。
    let layer: Layer | undefined = owner
    while (layer) {
      const view = layer.core
      if (!isInputIgnored(view, source)) {
        const { x, y, remaining } = consumePan(view, delta)
        if (x || y) {
          const motion = join(layer)
          motion.moved = true
          motion.vx = x
            ? VELOCITY_SMOOTHING_ALPHA * motion.vx + (VELOCITY_SMOOTHING_BETA * x) / elapsed
            : 0
          motion.vy = y
            ? VELOCITY_SMOOTHING_ALPHA * motion.vy + (VELOCITY_SMOOTHING_BETA * y) / elapsed
            : 0
          view.offsetX.value += x
          view.offsetY.value += y
          view.commitView()
        } else {
          const motion = participating.get(layer)
          if (motion) {
            motion.vx = 0
            motion.vy = 0
          }
        }
        delta = remaining
      }
      layer = chain.parent(view.rootEl.value)
    }
  }

  const zoom = (before: PinchSample, after: PinchSample): void => {
    let layer: Layer | undefined = owner
    const delta = {
      factor: after.distance / before.distance,
      previous: before.center,
      center: after.center,
    }
    while (layer) {
      const view = layer.core
      const viewport = view.viewportEl.value
      if (viewport && !isInputIgnored(view, source)) {
        if (view.props.zoomMode === 'enabled') {
          const motion = join(layer)
          const { remaining, center } = applyPinch(view, viewport, delta)
          motion.moved = true
          motion.zoomCenter = center
          if (remaining === 1) {
            break
          }
          delta.factor = remaining
          delta.previous = delta.center
        }
        if (view.props.zoomChainMode === 'never') {
          break
        }
      }
      layer = chain.parent(view.rootEl.value)
    }
  }

  const preparePan = (point: PanSample | undefined, time = globalThis.performance.now()): void => {
    start = point
    previous = point
    axis = undefined
    lastTime = time
  }

  const begin = (sample: PanSample, kind: Source): boolean => {
    if (active.size && kind !== source) {
      return false
    }
    source = kind
    active.set(sample.id, sample)
    if (active.size === 1) {
      preparePan(sample, sample.time)
      join(owner)
    } else if (active.size === 2) {
      for (const motion of participating.values()) {
        motion.vx = 0
        motion.vy = 0
      }
      pinch = samplePinch(active)
    }
    return true
  }

  const move = (samples: PanSample[]): void => {
    for (const sample of samples) {
      active.set(sample.id, sample)
    }
    if (pinch) {
      const next = samplePinch(active)
      if (next) {
        zoom(pinch, next)
        pinch = next
      }
    } else if (samples[0]) {
      pan(samples[0])
    }
  }

  const end = (id: number, cancelled: boolean): void => {
    if (!active.delete(id)) {
      return
    }
    if (active.size >= 2) {
      pinch = samplePinch(active)
      return
    }
    // 用户停住后再抬手不应使用最后一次快速移动的残留速度。
    if (globalThis.performance.now() - lastTime > PAN_RELEASE_PAUSE_MS) {
      for (const motion of participating.values()) {
        motion.vx = 0
        motion.vy = 0
      }
    }
    pinch = undefined
    finish(cancelled)
    preparePan(active.values().next().value)
  }

  return { begin, move, end }
}

export { usePanGesture, type PanGesture, type PanSample }
