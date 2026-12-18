/**
 * 捏合按相邻两帧的距离比缩放。两指中点本身也会移动，因此要把上一帧中心下方的
 * 内容映射到这一帧的中心。参考 winui3/release/2.7.1-experimental (b237d09)
 * src/controls/dev/ScrollPresenter/ScrollPresenter.cpp 的
 * SetupVisualInteractionSourceCenterPointModifier 与 RTL 坐标转换。
 */
import { HALF } from './constants'
import type { ScrollViewCore } from './core'
import { viewportPoint } from './scroll-chain'
import type { ClientPoint } from './scroll-chain'

interface PinchSample {
  distance: number
  center: ClientPoint
}

const samplePinch = (points: ReadonlyMap<number, ClientPoint>): PinchSample | undefined => {
  const [first, second] = points.values()
  if (!first || !second) {
    return undefined
  }
  return {
    distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
    center: { x: (first.x + second.x) * HALF, y: (first.y + second.y) * HALF },
  }
}

const logicalPoint = (
  core: ScrollViewCore,
  viewport: HTMLElement,
  client: ClientPoint,
): ClientPoint => {
  const point = viewportPoint(viewport, client)
  if (core.isRtl()) {
    point.x = core.viewportWidth.value - point.x
  }
  return point
}

interface PinchDelta {
  factor: number
  previous: ClientPoint
  center: ClientPoint
}

/** 返回本层未消化的倍率，跨层传递时只平移一次。 */
const applyPinch = (core: ScrollViewCore, viewport: HTMLElement, delta: PinchDelta) => {
  const { offsetX, offsetY, zoomFactor, props } = core
  const previous = logicalPoint(core, viewport, delta.previous)
  const physical = viewportPoint(viewport, delta.center)
  const center = {
    x: core.isRtl() ? core.viewportWidth.value - physical.x : physical.x,
    y: physical.y,
  }
  const from = zoomFactor.value
  const requested = from * delta.factor
  const next = core.clampZoom(requested)
  const ratio = next / from
  const startX = offsetX.value
  const startY = offsetY.value
  zoomFactor.value = next
  if (props.horizontalScrollMode === 'disabled') {
    center.x = previous.x
  }
  if (props.verticalScrollMode === 'disabled') {
    center.y = previous.y
  }
  offsetX.value = core.clampX((startX + previous.x) * ratio - center.x)
  offsetY.value = core.clampY((startY + previous.y) * ratio - center.y)
  if (from !== next || startX !== offsetX.value || startY !== offsetY.value) {
    core.commitView()
  }
  return { remaining: requested / next, center: physical }
}

export { applyPinch, samplePinch }
export type { PinchSample }
