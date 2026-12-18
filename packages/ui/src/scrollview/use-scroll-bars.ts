/**
 * WinUI Gallery v3.1.0 → microsoft-ui-xaml winui3/release/2.7.1-experimental（b237d09）
 * - src/controls/dev/ScrollView/ScrollView.xaml、ScrollView_themeresources.xaml 与
 *   ScrollView.cpp#OnIndicatorStateStoryboardCompleted：从鼠标 / 触摸到 NoIndicator
 *   分别等待 2s / 0.5s，指针在滚动条上或正在拖动时保留。停在内容上仍可隐藏。
 * - src/dxaml/xcp/dxaml/lib/ScrollBar_Partial.cpp#ChangeVisualState：
 *   IndicatorMode 决定显示哪种滑块，每个轴的 ConsciousStates 各管各的展开。
 * - 同文件 UpdateIndicatorLengths、UpdateTrackLayout：鼠标行程扣除两端按钮，
 *   触摸沿整条轨道，滑块过大或没有滚动范围时隐藏。
 *
 * Web 无 UISettings.AutoHideScrollBars，显式 visible 让该轴常驻，auto 才走计时。
 */
/* oxlint-disable max-statements, no-ternary, no-magic-numbers --
 * 两个轴共用同一组事件与计时器，0/1 表示行程边界。 */
import { computed, onScopeDispose, ref, watch, watchEffect } from 'vue'
import type { ScrollViewCore } from './core'

type ScrollBarAxis = 'vertical' | 'horizontal'
type ScrollBars = ReturnType<typeof useScrollBars>

// ScrollViewScrollBarsSeparatorContractDelay / ScrollViewScrollBarsNoTouchDuration
const MOUSE_HIDE_DELAY = 2000
const TOUCH_HIDE_DELAY = 500
// CommonStyles/ScrollBar_themeresources.xaml 的 Thumb 与 PanningThumb。
const MOUSE_THUMB_MIN = 30
const TOUCH_THUMB_MIN = 32
const ROOT_CLASS = 'fui-scrollview'
const BAR_CLASS = 'fui-scrollview__scrollbar'

/** CSS 定位值包含鼠标两端按钮占用的空间，触摸指示条没有此内缩。 */
const thumbTravelInset = (thumb: HTMLElement, axis: ScrollBarAxis): number =>
  axis === 'vertical' ? thumb.offsetTop : thumb.offsetLeft

const innermostScrollView = (target: EventTarget | null): Element | undefined =>
  target instanceof Element ? (target.closest(`.${ROOT_CLASS}`) ?? undefined) : undefined

/**
 * 嵌套时，父级轨道在子级内容之上。隐藏的条不拦截指针，仅靠 target 会把
 * 父轨道错判给子级。沿祖先链查几何，最外层命中轨道优先，其余归最内层内容。
 */
const hoverTarget = (event: PointerEvent) => {
  let root = innermostScrollView(event.target)
  let owner = root
  let axis: ScrollBarAxis | undefined = undefined
  while (root) {
    for (const child of root.children) {
      if (!child.classList.contains(BAR_CLASS)) {
        continue
      }
      const rect = child.getBoundingClientRect()
      if (
        rect.width > 0 &&
        rect.height > 0 &&
        event.clientX >= rect.left &&
        event.clientX < rect.right &&
        event.clientY >= rect.top &&
        event.clientY < rect.bottom
      ) {
        owner = root
        axis = child.classList.contains(`${BAR_CLASS}--vertical`) ? 'vertical' : 'horizontal'
        break
      }
    }
    root = innermostScrollView(root.parentElement)
  }
  return { owner, axis }
}

const useScrollBars = (core: ScrollViewCore) => {
  const barsVisible = ref(false)
  const barsImmediate = ref(false)
  const hovering = ref(false)
  const panningActive = ref(false)
  const thumbDragging = ref<ScrollBarAxis | false>(false)
  const barHovered = ref<ScrollBarAxis>()
  const touch = ref(false)
  const trackExpanded = computed(() => Boolean(barHovered.value || thumbDragging.value))
  const isPinned = (axis: ScrollBarAxis) =>
    (axis === 'vertical'
      ? core.props.verticalScrollBarVisibility
      : core.props.horizontalScrollBarVisibility) === 'visible'
  const isPanning = (axis: ScrollBarAxis) => touch.value && !isPinned(axis)
  const barClasses = (axis: ScrollBarAxis) => ({
    'fui-scrollview__scrollbar--visible': barsVisible.value || isPinned(axis),
    'fui-scrollview__scrollbar--expanded':
      isPinned(axis) || barHovered.value === axis || thumbDragging.value === axis,
    'fui-scrollview__scrollbar--panning': isPanning(axis),
    'fui-scrollview__scrollbar--pinned': isPinned(axis),
  })

  let hideTimer: ReturnType<typeof setTimeout> | undefined = undefined
  const clearHideTimer = (): void => {
    if (hideTimer !== undefined) {
      globalThis.clearTimeout(hideTimer)
      hideTimer = undefined
    }
  }

  const hideBars = (): void => {
    clearHideTimer()
    barsVisible.value = false
    barsImmediate.value = false
  }

  const scheduleHide = (): void => {
    clearHideTimer()
    if (
      barsVisible.value &&
      !trackExpanded.value &&
      !panningActive.value &&
      core.interactionState.value === 'idle'
    ) {
      hideTimer = globalThis.setTimeout(hideBars, touch.value ? TOUCH_HIDE_DELAY : MOUSE_HIDE_DELAY)
    }
  }

  const showBars = (immediate: boolean, source?: 'touch' | 'pen' | 'mouse'): void => {
    // 手势可能从嵌套子级传入，此时本层没有接到 PointerEvent。
    if (source) {
      touch.value = source === 'touch'
      if (touch.value) {
        barHovered.value = undefined
      }
    }
    barsVisible.value = true
    barsImmediate.value = immediate
    scheduleHide()
  }

  // 键盘、程序化滚动、惯性都不保证有 pointerout。视图变化时显示，结束后再计时。
  watch([core.offsetX, core.offsetY, core.zoomFactor], () => showBars(true))
  watch([core.interactionState, panningActive, thumbDragging], scheduleHide, { flush: 'sync' })
  watch([core.hBarEl, core.vBarEl], ([horizontal, vertical]) => {
    if (
      (!horizontal && barHovered.value === 'horizontal') ||
      (!vertical && barHovered.value === 'vertical')
    ) {
      barHovered.value = undefined
      scheduleHide()
    }
  })

  const releaseHover = (immediate: boolean): void => {
    hovering.value = false
    barHovered.value = undefined
    if (immediate && !thumbDragging.value) {
      hideBars()
    } else {
      scheduleHide()
    }
  }

  // ScrollView.cpp#OnGotFocus：键盘聚焦会显示触摸式细条，已显示的鼠标条优先。
  // focusin 从子控件冒泡时，仅最近的 ScrollView 接管。
  const onFocusIn = (event: FocusEvent): void => {
    if (innermostScrollView(event.target) !== core.rootEl.value) {
      return
    }
    const mouseVisible = barsVisible.value && !touch.value
    showBars(true, mouseVisible ? 'mouse' : 'touch')
  }

  const onPointerOverViewport = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      if (innermostScrollView(event.target) === core.rootEl.value) {
        touch.value = true
        barHovered.value = undefined
        hovering.value = false
        scheduleHide()
      }
      return
    }
    const { owner, axis } = hoverTarget(event)
    if (owner !== core.rootEl.value) {
      releaseHover(true)
      return
    }
    touch.value = false
    hovering.value = true
    barHovered.value = axis
    showBars(true)
  }

  const onPointerMoveViewport = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || thumbDragging.value) {
      return
    }
    // 命中区已可交互时交给 pointerenter/leave，无需每帧读布局。
    if (!barsVisible.value || touch.value) {
      onPointerOverViewport(event)
    } else if (hovering.value) {
      scheduleHide()
    }
  }

  const onPointerOutViewport = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      return
    }
    const related = innermostScrollView(event.relatedTarget)
    if (related !== core.rootEl.value) {
      releaseHover(related !== undefined)
    }
  }

  const onBarPointerEnter = (axis: ScrollBarAxis, event: PointerEvent): void => {
    if (event.pointerType !== 'touch') {
      barHovered.value = axis
      touch.value = false
      showBars(true)
    }
  }

  const onBarPointerLeave = (axis: ScrollBarAxis): void => {
    if (barHovered.value === axis) {
      barHovered.value = undefined
      scheduleHide()
    }
  }

  const updateThumb = (axis: ScrollBarAxis): void => {
    const vertical = axis === 'vertical'
    const bar = (vertical ? core.vBarEl : core.hBarEl).value
    const thumb = (vertical ? core.vThumbEl : core.hThumbEl).value
    if (!bar || !thumb) {
      return
    }
    const viewport = (vertical ? core.viewportHeight : core.viewportWidth).value
    const scrollable = (vertical ? core.scrollableHeight : core.scrollableWidth).value
    const offset = (vertical ? core.offsetY : core.offsetX).value
    const panning = isPanning(axis)
    const inset = panning ? 0 : thumbTravelInset(thumb, axis)
    const track = (vertical ? bar.clientHeight : bar.clientWidth) - inset * 2
    const minimum = panning ? TOUCH_THUMB_MIN : MOUSE_THUMB_MIN
    // visibility 保留 offsetTop/Left，窗口从短轨放大时仍能量到按钮占位。
    if (scrollable <= 0 || track <= minimum) {
      thumb.style.visibility = 'hidden'
      return
    }
    thumb.style.visibility = ''
    const length = Math.max(minimum, Math.round((track * viewport) / (viewport + scrollable)))
    const ratio = Math.min(1, Math.max(0, offset / scrollable))
    const position = (track - length) * (!vertical && core.isRtl() ? 1 - ratio : ratio)
    thumb.style[vertical ? 'height' : 'width'] = `${length}px`
    thumb.style.transform = `translate${vertical ? 'Y' : 'X'}(${position}px)`
  }

  watchEffect(
    () => {
      // 双轴增减会改变另一轴可用轨长，等模板更新完再读 clientHeight / Width。
      if (core.computedVBarVisible.value) {
        updateThumb('vertical')
      }
      if (core.computedHBarVisible.value) {
        updateThumb('horizontal')
      }
    },
    { flush: 'post' },
  )

  onScopeDispose(clearHideTimer)
  return {
    barsVisible,
    barsImmediate,
    hovering,
    panningActive,
    thumbDragging,
    trackExpanded,
    barClasses,
    showBars,
    scheduleHide,
    onFocusIn,
    onPointerOverViewport,
    onPointerMoveViewport,
    onPointerOutViewport,
    onBarPointerEnter,
    onBarPointerLeave,
  }
}

export { thumbTravelInset, useScrollBars, type ScrollBarAxis, type ScrollBars }
