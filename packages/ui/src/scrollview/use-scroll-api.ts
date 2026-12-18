/**
 * 程序化 API：对齐 WinUI ScrollView 方法签名，统一返回 correlation ID。
 *
 * 覆盖 scrollTo / scrollBy / zoomTo / zoomBy / addScrollVelocity /
 * addZoomVelocity，并负责动画 / 惯性取消与 completed 事件。
 * bringIntoView 独立见 ./use-bring-into-view。
 */
/* oxlint-disable max-statements, max-params, no-ternary, no-magic-numbers, id-length --
 * 程序化 API 属于 FluereScrollView 的复杂交互流程（对齐 WinUI 3 ScrollView）：
 * 结构性的 0/1 字面量（中心点回退）与 Vector2 风格的 { x, y } 分量名属
 * API 对齐需要，强行套用结构风格规则会把单次操作拆成碎片。
 */
import {
  DEFAULT_INERTIA_DECAY,
  HALF,
  OFFSET_VELOCITY_EPSILON,
  ZOOM_VELOCITY_EPSILON,
} from './constants'
import type { ScrollViewCore } from './core'
import type {
  ScrollingScrollOptions,
  ScrollingZoomOptions,
  ScrollingScrollAnimationStartingEventArgs,
  ScrollingZoomAnimationStartingEventArgs,
} from './types'
import { scrollDuration, zoomDuration, type AnimationEngine } from './use-animation'
import type { InertiaEngine } from './use-inertia'

/** 程序化 API 暴露给外部 / 输入模块的对象 */
interface ScrollApi {
  scrollTo: (
    horizontalOffset: number,
    verticalOffset: number,
    options?: ScrollingScrollOptions,
  ) => number
  scrollBy: (
    horizontalOffsetDelta: number,
    verticalOffsetDelta: number,
    options?: ScrollingScrollOptions,
  ) => number
  zoomTo: (
    zoom: number,
    centerPoint?: { x: number; y: number } | null,
    options?: ScrollingZoomOptions,
  ) => number
  zoomBy: (
    zoomFactorDelta: number,
    centerPoint?: { x: number; y: number } | null,
    options?: ScrollingZoomOptions,
  ) => number
  addScrollVelocity: (
    offsetsVelocity: { x: number; y: number },
    inertiaDecayRate?: { x: number; y: number } | null,
  ) => number
  addZoomVelocity: (
    zoomFactorVelocity: number,
    centerPoint?: { x: number; y: number } | null,
    inertiaDecayRate?: number | null,
  ) => number
}

const finiteOr = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback

/** BringIntoView 已在发出事件时分配 ID，后续滚动必须使用同一个 ID。 */
const scrollToWithId = (
  core: ScrollViewCore,
  animation: AnimationEngine,
  id: number,
  x: number,
  y: number,
  options?: ScrollingScrollOptions,
): number => {
  const { offsetX, offsetY, clampX, clampY } = core
  animation.cancelActiveAnimation()
  if (core.lastId() !== id) {
    core.emitScrollCompleted(id)
    return id
  }
  const fromX = offsetX.value
  const fromY = offsetY.value
  let toX = clampX(Number.isNaN(x) ? fromX : x)
  let toY = clampY(Number.isNaN(y) ? fromY : y)
  if (options?.snapPointsMode !== 'ignore') {
    toX = core.snapX(toX)
    toY = core.snapY(toY)
  }
  if (
    (toX !== fromX || toY !== fromY) &&
    animation.resolveAnimationMode(options?.animationMode) === 'enabled'
  ) {
    const duration = scrollDuration(toX - fromX, toY - fromY)
    const args: ScrollingScrollAnimationStartingEventArgs = {
      startPosition: { x: fromX, y: fromY },
      endPosition: { x: toX, y: toY },
      correlationId: id,
      duration,
    }
    core.events.scrollAnimationStarting(args)
    if (core.lastId() !== id) {
      core.emitScrollCompleted(id)
      return id
    }
    toX = clampX(finiteOr(args.endPosition.x, toX))
    toY = clampY(finiteOr(args.endPosition.y, toY))
    args.duration = finiteOr(args.duration, duration)
    if (args.duration > 0 && (toX !== fromX || toY !== fromY)) {
      animation.animateScrollTo(toX, toY, id, false, args)
      return id
    }
  }
  if (toX !== fromX || toY !== fromY) {
    offsetX.value = toX
    offsetY.value = toY
    core.commitView()
  }
  if (core.lastId() === id) {
    core.setState('idle')
  }
  core.emitScrollCompleted(id)
  return id
}

const useScrollApi = (
  core: ScrollViewCore,
  animation: AnimationEngine,
  inertia: InertiaEngine,
): ScrollApi => {
  const { offsetX, offsetY, zoomFactor, viewportWidth, viewportHeight, clampX, clampY, setState } =
    core

  const scrollTo: ScrollApi['scrollTo'] = (x, y, options) =>
    scrollToWithId(core, animation, core.nextId(), x, y, options)

  const scrollBy = (
    horizontalOffsetDelta: number,
    verticalOffsetDelta: number,
    options?: ScrollingScrollOptions,
  ): number =>
    scrollTo(offsetX.value + horizontalOffsetDelta, offsetY.value + verticalOffsetDelta, options)

  const centerOf = (point?: { x: number; y: number } | null): { x: number; y: number } => ({
    x: finiteOr(point?.x ?? Number.NaN, viewportWidth.value * HALF),
    y: finiteOr(point?.y ?? Number.NaN, viewportHeight.value * HALF),
  })
  // Web 的指针和公开中心点均从左上角算起，RTL 的逻辑偏移从右侧算起。
  const logicalX = (x: number): number => (core.isRtl() ? viewportWidth.value - x : x)

  const zoomTo: ScrollApi['zoomTo'] = (zoom, centerPoint, options) => {
    const id = core.nextId()
    animation.cancelActiveAnimation()
    if (core.lastId() !== id) {
      core.emitZoomCompleted(id)
      return id
    }
    const fromZoom = zoomFactor.value
    let toZoom = core.clampZoom(Number.isNaN(zoom) ? fromZoom : zoom)
    if (options?.snapPointsMode !== 'ignore') {
      toZoom = core.snapZoom(toZoom)
    }
    let center = centerOf(centerPoint)
    if (
      toZoom !== fromZoom &&
      animation.resolveAnimationMode(options?.animationMode) === 'enabled'
    ) {
      const duration = zoomDuration(toZoom - fromZoom)
      const args: ScrollingZoomAnimationStartingEventArgs = {
        centerPoint: center,
        startZoomFactor: fromZoom,
        endZoomFactor: toZoom,
        correlationId: id,
        duration,
      }
      core.events.zoomAnimationStarting(args)
      if (core.lastId() !== id) {
        core.emitZoomCompleted(id)
        return id
      }
      toZoom = core.clampZoom(finiteOr(args.endZoomFactor, toZoom))
      center = centerOf(args.centerPoint)
      args.duration = finiteOr(args.duration, duration)
      if (args.duration > 0 && toZoom !== fromZoom) {
        animation.animateZoomTo(toZoom, { x: logicalX(center.x), y: center.y }, id, args)
        return id
      }
    }
    if (toZoom !== fromZoom) {
      zoomFactor.value = toZoom
      offsetX.value = clampX(
        core.scaleAboutCenter(offsetX.value, logicalX(center.x), toZoom / fromZoom),
      )
      offsetY.value = clampY(core.scaleAboutCenter(offsetY.value, center.y, toZoom / fromZoom))
      core.commitView()
    }
    if (core.lastId() === id) {
      setState('idle')
    }
    core.emitZoomCompleted(id)
    return id
  }

  const zoomBy = (
    zoomFactorDelta: number,
    centerPoint?: { x: number; y: number } | null,
    options?: ScrollingZoomOptions,
  ): number => zoomTo(zoomFactor.value + zoomFactorDelta, centerPoint, options)

  const addScrollVelocity = (
    offsetsVelocity: { x: number; y: number },
    inertiaDecayRate?: { x: number; y: number } | null,
  ): number => {
    const id = core.nextId()
    const velocityX = finiteOr(offsetsVelocity.x, 0)
    const velocityY = finiteOr(offsetsVelocity.y, 0)
    if (
      Math.abs(velocityX) < OFFSET_VELOCITY_EPSILON &&
      Math.abs(velocityY) < OFFSET_VELOCITY_EPSILON
    ) {
      // 立即完成：必须先停住进行中的动画 / 惯性，否则「已 idle + 已 completed」
      // 的声明与仍在推进的视图相矛盾
      animation.cancelActiveAnimation()
      setState('idle')
      core.emitScrollCompleted(id)
      return id
    }
    inertia.startInertia({
      velocityX,
      velocityY,
      decayX: inertiaDecayRate?.x ?? DEFAULT_INERTIA_DECAY,
      decayY: inertiaDecayRate?.y ?? DEFAULT_INERTIA_DECAY,
      emitCompletion: true,
      correlationId: id,
    })
    return id
  }

  const addZoomVelocity = (
    zoomFactorVelocity: number,
    centerPoint?: { x: number; y: number } | null,
    inertiaDecayRate?: number | null,
  ): number => {
    const id = core.nextId()
    const center = centerOf(centerPoint)
    if (
      !Number.isFinite(zoomFactorVelocity) ||
      Math.abs(zoomFactorVelocity) < ZOOM_VELOCITY_EPSILON
    ) {
      // 同 addScrollVelocity：立即完成时先打断进行中的动画 / 惯性
      animation.cancelActiveAnimation()
      setState('idle')
      core.emitZoomCompleted(id)
      return id
    }
    inertia.startInertia({
      kind: 'zoom',
      velocityX: 0,
      velocityY: 0,
      decayX: DEFAULT_INERTIA_DECAY,
      decayY: DEFAULT_INERTIA_DECAY,
      velocityZ: zoomFactorVelocity,
      decayZ: inertiaDecayRate ?? DEFAULT_INERTIA_DECAY,
      centerX: logicalX(center.x),
      centerY: center.y,
      emitCompletion: true,
      correlationId: id,
    })
    return id
  }

  return {
    scrollTo,
    scrollBy,
    zoomTo,
    zoomBy,
    addScrollVelocity,
    addZoomVelocity,
  }
}

export { useScrollApi, scrollToWithId, type ScrollApi }
