/**
 * 参照 winui3/release/2.7.1-experimental (b237d09) src/controls/dev/ScrollPresenter/
 * ScrollPresenter.cpp 的 SetupVisualInteractionSourceChainingMode 和
 * SetupVisualInteractionSourceRedirectionMode。Windows 由系统区分精密触控板和滚轮，
 * 浏览器将二者统一发送为 wheel。Web 约定 auto / never 在可滚动轴上保留归属，
 * always 把边界处未消化的增量或倍率交给上一层。未启用的轴由冒泡交给父视图。
 */
/* oxlint-disable max-statements, max-params, no-ternary, no-magic-numbers, id-length --
 * 增量归一化使用 WheelEvent 的 0/1/2 单位，坐标和四个引擎参数与 API 对应。
 */
import { onMounted, onScopeDispose } from 'vue'
import { WHEEL_LINE_HEIGHT, WHEEL_ZOOM_FACTOR_STEP, WHEEL_ZOOM_STEP_DIVISOR } from './constants'
import type { ScrollViewCore } from './core'
import {
  claimInput,
  findParentScroller,
  hasNativeScroller,
  isInputClaimed,
  isInputIgnored,
  registerScrollChain,
  unregisterScrollChain,
  viewportPoint,
} from './scroll-chain'
import type { ClientPoint, ScrollChainHandle } from './scroll-chain'
import type { AnimationEngine } from './use-animation'
import type { ScrollApi } from './use-scroll-api'
import type { ScrollBars } from './use-scroll-bars'

interface WheelInput {
  onWheel: (event: WheelEvent) => void
  chainHandle: ScrollChainHandle
}

// DOM 没有 wheelend。短暂停顿后才对累计目标吸附，避免触控板小增量逐帧被吸回。
const WHEEL_IDLE_MS = 120

const useWheelInput = (
  core: ScrollViewCore,
  bars: ScrollBars,
  api: ScrollApi,
  animation: AnimationEngine,
): WheelInput => {
  const { rootEl, viewportEl, viewportWidth, viewportHeight, offsetX, offsetY, props } = core
  let settleTimer: ReturnType<typeof setTimeout> | undefined = undefined
  let pending: { id: number; from: ClientPoint | number } | undefined = undefined

  const scheduleSnap = (
    previousId: number,
    start: ClientPoint | number,
    center?: ClientPoint,
  ): void => {
    clearTimeout(settleTimer)
    if (!core.hasSnapPoints()) {
      pending = undefined
      return
    }
    // 同一串增量共用初始目标。间隔很大的吸附点也能由一次短滚轮冲量离开。
    const id = core.lastId()
    const from =
      pending?.id === previousId && typeof pending.from === typeof start ? pending.from : start
    pending = { id, from }
    const requested = animation.getScrollTarget()
    const zoom = animation.getZoomTarget()
    settleTimer = setTimeout(() => {
      pending = undefined
      const target = animation.getScrollTarget()
      if (
        id !== core.lastId() ||
        core.interactionState.value === 'interaction' ||
        core.interactionState.value === 'inertia' ||
        zoom !== animation.getZoomTarget() ||
        isInputIgnored(core, 'mouseWheel')
      ) {
        return
      }
      if (typeof from === 'number') {
        const snapped = core.snapZoom(zoom, from)
        if (props.zoomMode === 'enabled' && zoom !== snapped) {
          api.zoomTo(snapped, center, { snapPointsMode: 'ignore' })
        }
      } else if (target.x === requested.x && target.y === requested.y) {
        const x = target.x === from.x ? target.x : core.snapX(target.x, from.x)
        const y = target.y === from.y ? target.y : core.snapY(target.y, from.y)
        if (x !== target.x || y !== target.y) {
          api.scrollTo(x, y, { snapPointsMode: 'ignore' })
        }
      }
    }, WHEEL_IDLE_MS)
  }

  const parent = () => findParentScroller(rootEl.value)

  const chainScrollBy = (dx: number, dy: number): void => {
    // 显式链式传递不会再次触发 DOM 事件，各层必须单独检查输入过滤。
    if (isInputIgnored(core, 'mouseWheel')) {
      return
    }
    const direction = core.isRtl() ? -1 : 1
    const direct = animation.resolveAnimationMode('auto') === 'disabled'
    const canX = core.canScrollHorizontal()
    const canY = core.canScrollVertical()
    const target = animation.getScrollTarget()
    const start = direct
      ? { x: offsetX.value, y: offsetY.value }
      : animation.getScrollTarget(canX ? dx * direction : 0, canY ? dy : 0)
    const x = canX ? core.clampX(start.x + dx * direction) : start.x
    const y = canY ? core.clampY(start.y + dy) : start.y
    if (x !== target.x || y !== target.y) {
      const previousId = core.lastId()
      if (direct) {
        animation.cancelActiveAnimation()
        core.setState('idle')
        offsetX.value = x
        offsetY.value = y
        core.commitView()
      } else {
        animation.animateScrollTo(x, y, core.nextId(), true)
      }
      scheduleSnap(previousId, start)
      bars.showBars(true, 'mouse')
    }
    const remainingX =
      !canX || props.horizontalScrollChainMode === 'always' ? dx - (x - start.x) * direction : 0
    const remainingY = !canY || props.verticalScrollChainMode === 'always' ? dy - (y - start.y) : 0
    if (remainingX || remainingY) {
      parent()?.chainScrollBy(remainingX, remainingY)
    }
  }

  const chainZoomBy = (factor: number, client: ClientPoint): void => {
    if (isInputIgnored(core, 'mouseWheel')) {
      return
    }
    if (props.zoomMode !== 'enabled' || !viewportEl.value) {
      parent()?.chainZoomBy?.(factor, client)
      return
    }
    // zoomBy 接受加数，滚轮是乘数。以尚在运行的缩放目标续接，避免帧间输入丢失。
    const start = animation.getZoomTarget()
    const requested = start * factor
    const next = core.clampZoom(requested)
    if (next !== start) {
      const center = viewportPoint(viewportEl.value, client)
      const previousId = core.lastId()
      api.zoomTo(next, center, { snapPointsMode: 'ignore' })
      scheduleSnap(previousId, start, center)
    }
    if (requested !== next && props.zoomChainMode === 'always') {
      parent()?.chainZoomBy?.(requested / next, client)
    }
  }

  const onWheel = (event: WheelEvent): void => {
    if (isInputIgnored(core, 'mouseWheel') || isInputClaimed(event)) {
      return
    }
    let { deltaX, deltaY } = event
    if (event.deltaMode === 1) {
      deltaX *= WHEEL_LINE_HEIGHT
      deltaY *= WHEEL_LINE_HEIGHT
    } else if (event.deltaMode === 2) {
      deltaX *= viewportWidth.value
      deltaY *= viewportHeight.value
    }
    if (event.ctrlKey || event.metaKey) {
      if (props.zoomMode !== 'enabled' || !deltaY) {
        return
      }
      claimInput(event)
      event.preventDefault()
      chainZoomBy(WHEEL_ZOOM_FACTOR_STEP ** (-deltaY / WHEEL_ZOOM_STEP_DIVISOR), {
        x: event.clientX,
        y: event.clientY,
      })
      return
    }
    if (event.shiftKey && !deltaX) {
      deltaX = deltaY
      deltaY = 0
    }
    const vertical = Math.abs(deltaY) >= Math.abs(deltaX)
    if (
      (!deltaX && !deltaY) ||
      !(vertical ? core.canScrollVertical() : core.canScrollHorizontal()) ||
      hasNativeScroller(event.target, rootEl.value, vertical ? 'vertical' : 'horizontal')
    ) {
      return
    }
    claimInput(event)
    event.preventDefault()
    chainScrollBy(core.canScrollHorizontal() ? deltaX : 0, core.canScrollVertical() ? deltaY : 0)
  }

  const chainHandle: ScrollChainHandle = { chainScrollBy, chainZoomBy }
  onMounted(() => {
    if (rootEl.value) {
      registerScrollChain(rootEl.value, chainHandle)
    }
  })
  onScopeDispose(() => {
    clearTimeout(settleTimer)
    if (rootEl.value) {
      unregisterScrollChain(rootEl.value)
    }
  })
  return { onWheel, chainHandle }
}

export { useWheelInput, type WheelInput }
