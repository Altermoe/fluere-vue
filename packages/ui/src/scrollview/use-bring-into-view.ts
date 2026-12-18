/**
 * WinUI Gallery v3.1.0 → winui3/release/2.7.1-experimental（b237d09）
 * ScrollPresenter.cpp：ComputeZoomedOffsetWithMinimalChange /
 * ComputeBringIntoViewTargetOffsets / OnBringIntoViewRequestedHandler。
 * DOMRect 已包含本级 zoom；祖先的缩放则通过视口屏幕尺寸和布局尺寸之比消去。
 */
import { FOCUS_BRING_INTO_VIEW_MARGIN } from './constants'
import type { ScrollViewCore } from './core'
import type { ScrollingBringingIntoViewEventArgs, ScrollingScrollOptions } from './types'
import type { AnimationEngine } from './use-animation'
import { scrollToWithId } from './use-scroll-api'

type BringOptions = ScrollingScrollOptions & { margin?: number }

interface BringIntoViewController {
  bringIntoView: (element: HTMLElement, options?: BringOptions) => number
  onFocusIn: (event: FocusEvent) => void
}

type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>

/**
 * 同一次 focusin 由内向外传递。将内层滚动完成后实际可见的矩形交给外层，
 * 避免外层再按动画开始前的旧位置滚一遍。null 表示在内层完全不可见。
 */
const focusBounds = new WeakMap<FocusEvent, Bounds | null>()

// 手柄翻页已主动滚动，焦点变化只需继续向外层传递，不应打断本层的翻页动画。
const pageTargets = new WeakMap<ScrollViewCore, HTMLElement>()
const focusPageTarget = (core: ScrollViewCore, element: HTMLElement): void => {
  pageTargets.set(core, element)
  try {
    element.focus({ preventScroll: true })
  } finally {
    pageTargets.delete(core)
  }
}

/** 两端同向溢出才滚动，覆盖整个视口的大元素保持不动。 */
const minimalDelta = (before: number, after: number): number => {
  if (before < 0 && after < 0) {
    return Math.max(before, after)
  }
  if (before > 0 && after > 0) {
    return Math.min(before, after)
  }
  return 0
}

const useBringIntoView = (
  core: ScrollViewCore,
  animation: AnimationEngine,
): BringIntoViewController => {
  const { viewportEl, contentEl, viewportWidth, viewportHeight, offsetX, offsetY, clampX, clampY } =
    core

  const measure = (view: DOMRect, rect: Bounds) => {
    const width = viewportWidth.value
    const height = viewportHeight.value
    const scaleX = width > 0 && view.width > 0 ? view.width / width : 1
    const scaleY = height > 0 && view.height > 0 ? view.height / height : 1
    const direction = core.isRtl() ? -1 : 1
    const startX = offsetX.value
    const startY = offsetY.value
    const project = (event: FocusEvent): void => {
      const target = animation.getScrollTarget()
      const dx = (target.x - startX) * direction * scaleX
      const dy = (target.y - startY) * scaleY
      const left = Math.max(view.left, rect.left - dx)
      const right = Math.min(view.right, rect.right - dx)
      const top = Math.max(view.top, rect.top - dy)
      const bottom = Math.min(view.bottom, rect.bottom - dy)
      focusBounds.set(event, left < right && top < bottom ? { left, right, top, bottom } : null)
    }
    return { width, height, scaleX, scaleY, direction, startX, startY, project }
  }

  const bringIntoView = (
    element: HTMLElement,
    options: BringOptions = {},
    event?: FocusEvent,
  ): number => {
    const viewport = viewportEl.value
    const id = core.nextId()
    if (
      !viewport ||
      element === viewport ||
      (contentEl.value && !contentEl.value.contains(element)) ||
      element.closest?.('[hidden]')
    ) {
      core.emitScrollCompleted(id)
      return id
    }

    const view = viewport.getBoundingClientRect()
    const rect = (event && focusBounds.get(event)) ?? element.getBoundingClientRect()
    const { width, height, scaleX, scaleY, direction, startX, startY, project } = measure(
      view,
      rect,
    )
    const margin = Number.isFinite(options.margin) ? Math.max(0, options.margin ?? 0) : 0
    const insetX = Math.min(margin, width / 2)
    const insetY = Math.min(margin, height / 2)
    const deltaX = minimalDelta(
      (rect.left - view.left) / scaleX - insetX,
      (rect.right - view.left) / scaleX - width + insetX,
    )
    const deltaY = minimalDelta(
      (rect.top - view.top) / scaleY - insetY,
      (rect.bottom - view.top) / scaleY - height + insetY,
    )
    const targetX = clampX(startX + direction * deltaX)
    const targetY = clampY(startY + deltaY)

    const args: ScrollingBringingIntoViewEventArgs = {
      targetHorizontalOffset: targetX,
      targetVerticalOffset: targetY,
      correlationId: id,
      cancel: false,
    }
    core.events.bringIntoView(args)
    if (args.cancel) {
      // 取消只完成当前请求，不中断已经运行的惯性或动画。
      core.emitScrollCompleted(id)
      return id
    }
    const x = Number.isFinite(args.targetHorizontalOffset) ? args.targetHorizontalOffset : targetX
    const y = Number.isFinite(args.targetVerticalOffset) ? args.targetVerticalOffset : targetY
    // WinUI 的 BringIntoView 默认忽略吸附，避免焦点被吸到另一页。
    scrollToWithId(core, animation, id, clampX(x), clampY(y), {
      animationMode: options.animationMode ?? 'auto',
      snapPointsMode: options.snapPointsMode ?? 'ignore',
    })

    if (event) {
      project(event)
    }
    return id
  }

  const onFocusIn = (event: FocusEvent): void => {
    const target = event.target as HTMLElement | null
    if (!target || !viewportEl.value?.contains(target) || focusBounds.get(event) === null) {
      return
    }
    if (pageTargets.get(core) === target) {
      measure(viewportEl.value.getBoundingClientRect(), target.getBoundingClientRect()).project(
        event,
      )
      return
    }
    bringIntoView(target, { margin: FOCUS_BRING_INTO_VIEW_MARGIN }, event)
  }

  return { bringIntoView, onFocusIn }
}

export { focusPageTarget, useBringIntoView, type BringIntoViewController }
