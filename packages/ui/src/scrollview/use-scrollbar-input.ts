/**
 * 对照 microsoft-ui-xaml winui3/release/2.7.1-experimental（b237d09）：
 * - src/controls/dev/ScrollView/ScrollBarController.cpp#SetValues：LargeChange 是整页，
 *   SmallChange 是视口的 1/8，至少 1。两项均按所在轴当前视口重算。
 * - src/controls/dev/CommonStyles/ScrollBar_themeresources.xaml：步进与轨道都使用
 *   RepeatButton，Interval = 50。src/dxaml/xcp/components/DependencyObject/
 *   DependencyProperty.cpp 的 Delay 默认为 500，dxaml/lib/RepeatButton_Partial.cpp
 *   在按下和第一个计时点都触发，后续仅在指针留在原按钮上时继续。
 * - src/dxaml/xcp/dxaml/lib/ScrollBar_Partial.cpp#OnThumbDragDelta：
 *   用指针相对按下位置的差值映射偏移，过界时保留抓取点，回到原位不跳变。
 */
/* oxlint-disable max-statements, max-params, no-ternary, no-magic-numbers --
 * 两轴共用一套手势处理，-1/1 代表方向，结构性 0 代表行程边界。 */
import { onScopeDispose, watch } from 'vue'
import { PRIMARY_BUTTON } from './constants'
import type { ScrollViewCore } from './core'
import type { AnimationEngine } from './use-animation'
import type { InertiaEngine } from './use-inertia'
import type { ScrollApi } from './use-scroll-api'
import { thumbTravelInset, type ScrollBarAxis, type ScrollBars } from './use-scroll-bars'

type StepDirection = -1 | 1
type ScrollbarInput = ReturnType<typeof useScrollbarInput>
const REPEAT_DELAY = 500
const REPEAT_INTERVAL = 50
const VIEWPORT_TO_SMALL_CHANGE = 8

interface ThumbDrag {
  axis: ScrollBarAxis
  pointerId: number
  origin: number
  offset: number
}

interface Repeat {
  axis: ScrollBarAxis
  pointerId: number
  /** 按钮和轨道方向均为屏幕方向，RTL 在提交目标时转换。 */
  direction: StepDirection
  button: HTMLElement | undefined
  clientX: number
  clientY: number
}

// 滚动条可能随外层 ScrollView 一起缩放，屏幕指针坐标要与布局尺寸使用同一比例。
const barScale = (axis: ScrollBarAxis, bar: HTMLElement, rect: DOMRect): number => {
  const size = axis === 'vertical' ? bar.clientHeight : bar.clientWidth
  return size ? (axis === 'vertical' ? rect.height : rect.width) / size : 1
}

const useScrollbarInput = (
  core: ScrollViewCore,
  bars: ScrollBars,
  api: ScrollApi,
  animation: AnimationEngine,
  inertia: InertiaEngine,
) => {
  let drag: ThumbDrag | undefined = undefined
  let repeat: Repeat | undefined = undefined
  let timer: ReturnType<typeof setTimeout> | undefined = undefined

  const barFor = (axis: ScrollBarAxis) => (axis === 'vertical' ? core.vBarEl : core.hBarEl).value
  const thumbFor = (axis: ScrollBarAxis) =>
    (axis === 'vertical' ? core.vThumbEl : core.hThumbEl).value
  const canScroll = (axis: ScrollBarAxis) =>
    axis === 'vertical'
      ? core.computedVBarVisible.value && core.canScrollVertical()
      : core.computedHBarVisible.value && core.canScrollHorizontal()
  const orientation = (axis: ScrollBarAxis) => (axis === 'horizontal' && core.isRtl() ? -1 : 1)
  const canPress = (axis: ScrollBarAxis, event: PointerEvent) =>
    !drag &&
    event.button === PRIMARY_BUTTON &&
    event.isPrimary !== false &&
    canScroll(axis) &&
    (event.pointerType !== 'touch' ||
      (axis === 'vertical'
        ? core.props.verticalScrollBarVisibility
        : core.props.horizontalScrollBarVisibility) === 'visible')

  const moveBy = (axis: ScrollBarAxis, direction: StepDirection, page: boolean): void => {
    if (!canScroll(axis)) {
      return
    }
    const vertical = axis === 'vertical'
    const viewport = (vertical ? core.viewportHeight : core.viewportWidth).value
    const delta =
      direction *
      orientation(axis) *
      (page ? viewport : Math.max(1, viewport / VIEWPORT_TO_SMALL_CHANGE))
    // 原生开启动画时叠加速度。Web 复用连续输入的追随动画，在目标上累加，
    // 不让长按中的每一拍取消前一拍。以该轴上一个目标为起点做方向吸附，
    // 避免短步进总吸回原位。另一轴不参与本次吸附。
    const target = animation.getScrollTarget(vertical ? 0 : delta, vertical ? delta : 0)
    const nextX = vertical ? target.x : core.snapX(core.clampX(target.x + delta), target.x)
    const nextY = vertical ? core.snapY(core.clampY(target.y + delta), target.y) : target.y
    const pending = animation.getScrollTarget()
    if (pending.x === nextX && pending.y === nextY) {
      return
    }
    if (
      core.hasSnapPoints() ||
      (nextX === core.offsetX.value && nextY === core.offsetY.value) ||
      animation.resolveAnimationMode('auto') === 'disabled'
    ) {
      api.scrollTo(nextX, nextY, { snapPointsMode: 'ignore' })
    } else {
      animation.animateScrollTo(nextX, nextY, core.nextId(), true)
    }
    bars.showBars(true)
  }

  const stepOnce = (axis: ScrollBarAxis, direction: StepDirection): void => {
    moveBy(axis, direction, false)
  }

  const stopRepeat = (): void => {
    repeat = undefined
    if (timer !== undefined) {
      globalThis.clearTimeout(timer)
      timer = undefined
    }
  }

  // 捕获后事件 target 不随指针移动，逐次重测原命中区。翻页过程中滑块可能
  // 移到按住的位置，即使没有 pointermove，也要在下一拍停止。
  const stillPressed = (state: Repeat): boolean => {
    const { axis, direction, clientX, clientY, button } = state
    const bar = barFor(axis)
    const thumb = thumbFor(axis)
    if (!bar || !thumb || !canScroll(axis)) {
      return false
    }
    const rect = (button ?? bar).getBoundingClientRect()
    if (
      clientX < rect.left ||
      clientX >= rect.right ||
      clientY < rect.top ||
      clientY >= rect.bottom
    ) {
      return false
    }
    if (button) {
      return true
    }
    const current = thumb.getBoundingClientRect()
    const vertical = axis === 'vertical'
    const point = vertical ? clientY : clientX
    const start = vertical ? current.top : current.left
    const end = vertical ? current.bottom : current.right
    const inset = thumbTravelInset(thumb, axis) * barScale(axis, bar, rect)
    return direction < 0
      ? point < start && point >= (vertical ? rect.top : rect.left) + inset
      : point >= end && point < (vertical ? rect.bottom : rect.right) - inset
  }

  const tick = (): void => {
    const state = repeat
    if (!state || !stillPressed(state)) {
      stopRepeat()
      return
    }
    moveBy(state.axis, state.direction, !state.button)
    if (repeat === state) {
      timer = globalThis.setTimeout(tick, REPEAT_INTERVAL)
    }
  }

  const startRepeat = (
    axis: ScrollBarAxis,
    direction: StepDirection,
    event: PointerEvent,
    button?: HTMLElement,
  ): void => {
    stopRepeat()
    const { pointerId, clientX, clientY } = event
    const capture = button ?? barFor(axis)
    capture?.setPointerCapture?.(pointerId)
    repeat = { axis, direction, pointerId, button, clientX, clientY }
    timer = globalThis.setTimeout(tick, REPEAT_DELAY)
    moveBy(axis, direction, !button)
  }

  const onStepPointerDown = (
    axis: ScrollBarAxis,
    direction: StepDirection,
    event: PointerEvent,
  ): void => {
    event.stopPropagation()
    if (!canPress(axis, event)) {
      return
    }
    event.preventDefault()
    startRepeat(axis, direction, event, event.currentTarget as HTMLElement)
  }

  const onBarPointerDown = (axis: ScrollBarAxis, event: PointerEvent): void => {
    const bar = barFor(axis)
    const thumb = thumbFor(axis)
    if (!bar || !thumb || !canPress(axis, event) || thumb.style.visibility === 'hidden') {
      return
    }
    event.preventDefault()
    const vertical = axis === 'vertical'
    const origin = vertical ? event.clientY : event.clientX
    const rect = thumb.getBoundingClientRect()
    const start = vertical ? rect.top : rect.left
    const end = vertical ? rect.bottom : rect.right
    // 沿滚动轴命中滑块时，整条宽度都可拖，避免细滑块难以抓取。
    if (origin < start || origin >= end) {
      startRepeat(axis, origin < start ? -1 : 1, event)
      return
    }
    stopRepeat()
    bar.setPointerCapture?.(event.pointerId)
    animation.cancelActiveAnimation()
    inertia.cancelInertia()
    const offset = (vertical ? core.offsetY : core.offsetX).value
    drag = { axis, pointerId: event.pointerId, origin, offset }
    bars.thumbDragging.value = axis
    core.setState('interaction')
    bars.showBars(true)
  }

  const onBarPointerMove = (event: PointerEvent): void => {
    if (repeat && repeat.pointerId === event.pointerId) {
      repeat.clientX = event.clientX
      repeat.clientY = event.clientY
      if (!stillPressed(repeat)) {
        stopRepeat()
      }
      return
    }
    if (!drag || drag.pointerId !== event.pointerId || !canScroll(drag.axis)) {
      return
    }
    const { axis, origin, offset } = drag
    const bar = barFor(axis)
    const thumb = thumbFor(axis)
    if (!bar || !thumb) {
      return
    }
    const vertical = axis === 'vertical'
    const rect = bar.getBoundingClientRect()
    const scale = barScale(axis, bar, rect)
    const thumbLength = vertical ? thumb.offsetHeight : thumb.offsetWidth
    const travel =
      (vertical ? rect.height : rect.width) -
      (thumbLength + 2 * thumbTravelInset(thumb, axis)) * scale
    if (travel <= 0) {
      return
    }
    const delta = (vertical ? event.clientY : event.clientX) - origin
    const range = (vertical ? core.scrollableHeight : core.scrollableWidth).value
    const value = offset + ((orientation(axis) * delta) / travel) * range
    const next = vertical ? core.clampY(value) : core.clampX(value)
    const current = vertical ? core.offsetY : core.offsetX
    if (next !== current.value) {
      current.value = next
      core.commitView()
    }
  }

  const finishDrag = (): void => {
    if (!drag) {
      return
    }
    const { axis, pointerId } = drag
    drag = undefined
    const bar = barFor(axis)
    if (bar?.hasPointerCapture?.(pointerId)) {
      bar.releasePointerCapture(pointerId)
    }
    bars.thumbDragging.value = false
    core.setState('idle')
  }

  const onBarPointerUp = (event: PointerEvent): void => {
    if (repeat && repeat.pointerId === event.pointerId) {
      stopRepeat()
    }
    if (drag && drag.pointerId === event.pointerId) {
      const { axis } = drag
      finishDrag()
      if (event.type === 'pointerup' && core.hasSnapPoints()) {
        // 连续拖动在抬起时才就近吸附，不跳过当前最近点。
        const x = core.offsetX.value
        const y = core.offsetY.value
        api.scrollTo(
          axis === 'vertical' ? x : core.snapX(x),
          axis === 'vertical' ? core.snapY(y) : y,
          {
            snapPointsMode: 'ignore',
          },
        )
      }
    }
  }

  // 隐藏、禁用或换成自定义控制器时，原节点可能不再收到 pointerup。
  watch(
    [
      () => canScroll('horizontal') && core.hBarEl.value,
      () => canScroll('vertical') && core.vBarEl.value,
    ],
    () => {
      if (repeat && (!canScroll(repeat.axis) || !barFor(repeat.axis))) {
        stopRepeat()
      }
      if (drag && (!canScroll(drag.axis) || !barFor(drag.axis))) {
        finishDrag()
      }
    },
  )
  onScopeDispose(stopRepeat)
  return {
    onVBarPointerDown: (event: PointerEvent) => onBarPointerDown('vertical', event),
    onHBarPointerDown: (event: PointerEvent) => onBarPointerDown('horizontal', event),
    onBarPointerMove,
    onBarPointerUp,
    onStepPointerDown,
    stepOnce,
  }
}

export { useScrollbarInput, type ScrollbarInput, type StepDirection }
