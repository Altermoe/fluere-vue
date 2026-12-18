/**
 * WinUI Gallery v3.1.0 → winui3/release/2.7.1-experimental（b237d09）
 * ScrollView.cpp#OnKeyDown / DoScrollForKey / HandleKeyDownForXYNavigation。
 * 方向键 15%，翻页 100%，XY 导航找不到焦点时 50%。Web 另支持空格翻页。
 */
import { KEYBOARD_STEP_RATIO } from './constants'
import type { ScrollViewCore } from './core'
import type { AnimationEngine } from './use-animation'
import { focusPageTarget } from './use-bring-into-view'
import { useGamepadInput } from './use-gamepad-input'
import type { DirectionKey } from './use-gamepad-input'
import type { ScrollApi } from './use-scroll-api'

interface KeyboardInput {
  onKeyDown: (event: KeyboardEvent) => void
}

type Move = { to: number } | { by: number; pageKey?: DirectionKey }
const IGNORE_SNAP = { snapPointsMode: 'ignore' } as const
const OFFSET_EPSILON = 0.001
const XY_STEP_RATIO = 0.5
const FOCUSABLE = 'a[href],button,input,textarea,select,summary,[tabindex],[contenteditable]'
const EDITABLE = 'input,textarea,select,[contenteditable]:not([contenteditable="false"])'
const SPACE_CONTROLS =
  'button,summary,[role="button"],[role="checkbox"],[role="radio"],[role="switch"]'
// Vue 的自定义键盘事件可能不可取消，单靠 defaultPrevented 不能阻止祖先重复执行。
const handledKeys = new WeakSet<KeyboardEvent>()

const isDirection = (key: string): key is DirectionKey =>
  key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight'

/**
 * Web 没有 WinUI 的 FocusManager.FindNextElement。用屏幕矩形近似空间导航，
 * 普通方向键只看当前屏与相邻一屏，优先同一行 / 列的候选。手柄翻页则从下一屏
 * 的远端反向找完整可见项，避免把焦点移到随后会被滚出视口的元素上。
 */
const findCandidate = (
  core: ScrollViewCore,
  key: DirectionKey,
  pageShift?: number,
): HTMLElement | undefined => {
  const content = core.contentEl.value
  const view = core.viewportEl.value?.getBoundingClientRect()
  if (!content || !view) {
    return undefined
  }
  const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
  const forward = key === 'ArrowRight' || key === 'ArrowDown'
  const active = content.ownerDocument.activeElement
  const from = active && content.contains(active) ? active.getBoundingClientRect() : undefined
  const start = horizontal ? 'left' : 'top'
  const end = horizontal ? 'right' : 'bottom'
  const crossStart = horizontal ? 'top' : 'left'
  const crossEnd = horizontal ? 'bottom' : 'right'
  const size = view[end] - view[start]
  // pageShift 是布局偏移，DOMRect 则包含祖先缩放。
  const layout = horizontal ? core.viewportWidth.value : core.viewportHeight.value
  const shift = pageShift === undefined ? undefined : pageShift * (layout > 0 ? size / layout : 1)
  const low = view[start] + (shift ?? (forward ? 0 : -size))
  const high = view[end] + (shift ?? (forward ? size : 0))
  const origin = from ? (from[start] + from[end]) / 2 : forward ? view[start] : view[end]
  let best: HTMLElement | undefined = undefined
  let distance = Infinity

  for (const element of content.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    if (
      element === active ||
      element.tabIndex < 0 ||
      element.closest(':disabled,[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"]')
    ) {
      continue
    }
    const rect = element.getBoundingClientRect()
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect[crossEnd] <= view[crossStart] ||
      rect[crossStart] >= view[crossEnd]
    ) {
      continue
    }
    let score = 0
    if (pageShift !== undefined) {
      if (
        rect[start] < low ||
        rect[end] > high ||
        rect[crossStart] < view[crossStart] ||
        rect[crossEnd] > view[crossEnd]
      ) {
        continue
      }
      score = forward ? high - rect[end] : rect[start] - low
    } else {
      const delta = ((rect[start] + rect[end]) / 2 - origin) * (forward ? 1 : -1)
      if (delta <= 0 || rect[start] >= high || rect[end] <= low) {
        continue
      }
      const gap = from
        ? Math.max(0, from[crossStart] - rect[crossEnd], rect[crossStart] - from[crossEnd])
        : 0
      score = Math.hypot(delta, gap) + gap
    }
    if (score < distance && globalThis.getComputedStyle(element).visibility === 'visible') {
      best = element
      distance = score
    }
  }
  return best
}

const useKeyboardInput = (
  core: ScrollViewCore,
  api: ScrollApi,
  animation?: AnimationEngine,
): KeyboardInput => {
  const { offsetX, offsetY, viewportWidth, viewportHeight, scrollableWidth, scrollableHeight } =
    core

  const ignored = (kind: 'gamepad' | 'keyboard'): boolean => {
    const kinds = core.props.ignoredInputKinds
    return Array.isArray(kinds)
      ? kinds.includes('all') || kinds.includes(kind)
      : kinds === 'all' || kinds === kind
  }

  const move = (horizontal: boolean, request: Move): boolean => {
    if (!(horizontal ? core.canScrollHorizontal() : core.canScrollVertical())) {
      return false
    }
    // 动画中连按按目标累加。ScrollPresenter.cpp#UpdateSnapPointsIgnoredValue：
    // 方向输入忽略当前吸附点。只对当前轴求一次，避免短步长吸回原地或带动另一轴。
    const pending = animation?.getScrollTarget()
    const current = horizontal ? offsetX.value : offsetY.value
    const destination = (horizontal ? pending?.x : pending?.y) ?? current
    const direction = horizontal && core.isRtl() ? -1 : 1
    // 反向时从实际位置起步。例如 End 后马上按 ↑ 不能继续向下滚动。
    const reversing = 'by' in request && request.by * direction * (destination - current) < 0
    const base = reversing ? current : destination
    const raw = 'to' in request ? request.to : base + direction * request.by
    const clamped = (horizontal ? core.clampX : core.clampY)(raw)
    const next = (horizontal ? core.snapX : core.snapY)(clamped, base)
    if (Math.abs(next - base) <= OFFSET_EPSILON || (next - base) * (clamped - base) <= 0) {
      // 首帧到来前反向，停止原动画。正在滚向边界时仍由本层接管，停稳才交给祖先。
      if (reversing) {
        api.scrollTo(offsetX.value, offsetY.value, IGNORE_SNAP)
      }
      return Math.abs(destination - current) > OFFSET_EPSILON
    }
    if ('to' in request) {
      api.scrollTo(
        horizontal ? next : offsetX.value,
        horizontal ? offsetY.value : next,
        IGNORE_SNAP,
      )
      return true
    }
    const delta = next - current
    api.scrollBy(horizontal ? delta : 0, horizontal ? 0 : delta, IGNORE_SNAP)
    if (request.pageKey) {
      // 瞬时滚动已改变 DOM，动画则要按实际终点（含吸附与事件改写）预测。
      const target = animation?.getScrollTarget()
      const remaining = horizontal
        ? (target?.x ?? next) - offsetX.value
        : (target?.y ?? next) - offsetY.value
      const candidate = findCandidate(core, request.pageKey, remaining * direction)
      if (candidate) {
        focusPageTarget(core, candidate)
      }
    }
    return true
  }

  const jump = (end: boolean): boolean => {
    // Home / End 只改变一轴。纵轴存在但已到边界时放行，不能顺手滚到另一个角。
    const horizontal = core.computedVerticalScrollMode.value === 'disabled'
    const toEnd = horizontal && core.isRtl() ? !end : end
    const limit = horizontal ? scrollableWidth.value : scrollableHeight.value
    return move(horizontal, { to: toEnd ? limit : 0 })
  }

  const navigate = (key: DirectionKey, xy: boolean, page: boolean): boolean => {
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const forward = key === 'ArrowRight' || key === 'ArrowDown'
    if (xy && !page) {
      const candidate = findCandidate(core, key)
      if (candidate) {
        candidate.focus({ preventScroll: true })
        if (candidate.ownerDocument.activeElement === candidate) {
          return true // focusin 负责唯一一次 BringIntoView
        }
      }
    }
    const size = horizontal ? viewportWidth.value : viewportHeight.value
    const ratio = page ? 1 : xy ? XY_STEP_RATIO : KEYBOARD_STEP_RATIO
    const by = size * ratio * (forward ? 1 : -1)
    return move(horizontal, xy && page ? { by, pageKey: key } : { by })
  }

  useGamepadInput(
    core.rootEl,
    () => ignored('gamepad'),
    (key, page) => navigate(key, true, page),
  )

  const onKeyDown = (event: KeyboardEvent): void => {
    if (
      event.defaultPrevented ||
      handledKeys.has(event) ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      ignored('keyboard')
    ) {
      return
    }
    const target = event.target as Element | null
    if (target?.closest?.(EDITABLE)) {
      return
    }
    const { key } = event
    let handled = false
    if (isDirection(key)) {
      handled = navigate(key, core.props.xyFocusKeyboardNavigation, false)
    } else if (key === 'Home' || key === 'End') {
      handled = jump(key === 'End')
    } else if (key === 'PageUp' || key === 'PageDown') {
      handled = navigate(key === 'PageDown' ? 'ArrowDown' : 'ArrowUp', false, true)
    } else if (
      (key === ' ' || key === 'Space' || key === 'Spacebar') &&
      !target?.closest?.(SPACE_CONTROLS)
    ) {
      handled = navigate(event.shiftKey ? 'ArrowUp' : 'ArrowDown', false, true)
    }
    if (handled) {
      handledKeys.add(event)
      event.preventDefault()
    }
  }
  return { onKeyDown }
}

export { useKeyboardInput, type KeyboardInput }
