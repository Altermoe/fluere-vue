/**
 * ScrollView 核心视图状态与基础视图操作。
 *
 * 这是整个拆分架构的「单一事实来源」：组件内 createScrollViewCore 创建一次，
 * 其余 composable 通过它共享 offset / zoom / 尺寸 / 钳制 / 提交等基础设施，
 * 避免把同一批 ref 与函数在多个模块间重复传参。
 */
/* oxlint-disable max-statements, no-ternary, no-magic-numbers, id-length, no-null --
 * core 属于 FluereScrollView 的视图状态机（对齐 WinUI 3 ScrollView）：
 * 结构性的 0/1 字面量（偏移边界、初始缩放）与 Vector2 风格的 { x, y }
 * 分量名属 API 对齐需要；模板引用以 null 初始化，强行套用结构风格规则会损害可读性。
 */
import { computed, ref, shallowRef, watch } from 'vue'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import { INITIAL_ZOOM_FACTOR, MIN_OFFSET } from './constants'
import type { ScrollViewEvents } from './events'
import { snapOffset, snapZoomFactor } from './snap-points'
import type {
  ResolvedScrollViewProps,
  ScrollingInteractionState,
  ScrollingScrollMode,
} from './types'

/** ScrollView 拆分层共享的核心对象 */
interface ScrollViewCore {
  /** 已应用默认值的 Props（只读语义） */
  props: ResolvedScrollViewProps
  /** 类型安全的 emits 具名方法 */
  events: ScrollViewEvents

  /* 模板引用 */
  rootEl: Readonly<ShallowRef<HTMLDivElement | null>>
  viewportEl: Readonly<ShallowRef<HTMLDivElement | null>>
  contentEl: Readonly<ShallowRef<HTMLDivElement | null>>
  vBarEl: Readonly<ShallowRef<HTMLDivElement | null>>
  vThumbEl: Readonly<ShallowRef<HTMLDivElement | null>>
  hBarEl: Readonly<ShallowRef<HTMLDivElement | null>>
  hThumbEl: Readonly<ShallowRef<HTMLDivElement | null>>

  /* 视图状态（offset 为内容坐标、随缩放变化；zoom 为缩放系数） */
  offsetX: Ref<number>
  offsetY: Ref<number>
  zoomFactor: Ref<number>
  extentWidth: Ref<number>
  extentHeight: Ref<number>
  viewportWidth: Ref<number>
  viewportHeight: Ref<number>
  interactionState: Ref<ScrollingInteractionState>
  currentAnchor: Ref<HTMLElement | undefined>

  /* 派生状态 */
  maxOffsetX: ComputedRef<number>
  maxOffsetY: ComputedRef<number>
  scrollableWidth: ComputedRef<number>
  scrollableHeight: ComputedRef<number>
  computedHorizontalScrollMode: ComputedRef<'enabled' | 'disabled'>
  computedVerticalScrollMode: ComputedRef<'enabled' | 'disabled'>
  computedHBarVisible: ComputedRef<boolean>
  computedVBarVisible: ComputedRef<boolean>
  contentOrientationClass: ComputedRef<string>
  rootStyle: ComputedRef<{ background: string } | undefined>

  /* 基础操作 */
  isRtl: () => boolean
  hasSnapPoints: () => boolean
  /** 离散方向输入传入起点，避免步长过短时吸回原位。 */
  snapX: (value: number, from?: number) => number
  snapY: (value: number, from?: number) => number
  snapZoom: (value: number, from?: number) => number
  clampZoom: (value: number) => number
  clampX: (value: number) => number
  clampY: (value: number) => number
  canScrollHorizontal: () => boolean
  canScrollVertical: () => boolean
  applyView: () => void
  commitView: () => void
  setState: (nextState: ScrollingInteractionState) => void
  emitScrollCompleted: (correlationId: number) => void
  emitZoomCompleted: (correlationId: number) => void

  /* 工具 */
  nextId: () => number
  lastId: () => number
  scaleAboutCenter: (from: number, center: number, ratio: number) => number
}

/** 以中心点不变的方式，把某个轴的偏移随缩放系数变化 */
const scaleAboutCenter = (from: number, center: number, ratio: number): number =>
  (from + center) * ratio - center

/** 创建 ScrollView 核心对象（须在组件 setup 内调用） */
const createScrollViewCore = (
  props: ResolvedScrollViewProps,
  events: ScrollViewEvents,
): ScrollViewCore => {
  /* 模板引用（组件内由 ref="..." 绑定；测试可注入假元素） */
  const rootEl = shallowRef<HTMLDivElement | null>(null)
  const viewportEl = shallowRef<HTMLDivElement | null>(null)
  const contentEl = shallowRef<HTMLDivElement | null>(null)
  const vBarEl = shallowRef<HTMLDivElement | null>(null)
  const vThumbEl = shallowRef<HTMLDivElement | null>(null)
  const hBarEl = shallowRef<HTMLDivElement | null>(null)
  const hThumbEl = shallowRef<HTMLDivElement | null>(null)

  const offsetX = ref(MIN_OFFSET)
  const offsetY = ref(MIN_OFFSET)
  // ScrollPresenter::SetupInteractionTrackerBoundaries。避免零倍率导致坐标转换除零。
  const minZoom = computed(() =>
    Number.isFinite(props.minZoomFactor) && props.minZoomFactor > 0 ? props.minZoomFactor : 0.1,
  )
  const maxZoom = computed(() =>
    Math.max(minZoom.value, Number.isFinite(props.maxZoomFactor) ? props.maxZoomFactor : 10),
  )
  const clampZoom = (value: number): number =>
    Math.min(
      Math.max(Number.isNaN(value) ? INITIAL_ZOOM_FACTOR : value, minZoom.value),
      maxZoom.value,
    )
  const zoomFactor = ref(clampZoom(INITIAL_ZOOM_FACTOR))
  const extentWidth = ref(MIN_OFFSET)
  const extentHeight = ref(MIN_OFFSET)
  const viewportWidth = ref(MIN_OFFSET)
  const viewportHeight = ref(MIN_OFFSET)
  const interactionState = ref<ScrollingInteractionState>('idle')
  const currentAnchor = ref<HTMLElement | undefined>(undefined)

  const maxOffsetX = computed(() =>
    Math.max(MIN_OFFSET, extentWidth.value * zoomFactor.value - viewportWidth.value),
  )
  const maxOffsetY = computed(() =>
    Math.max(MIN_OFFSET, extentHeight.value * zoomFactor.value - viewportHeight.value),
  )
  const scrollableWidth = computed(() => maxOffsetX.value)
  const scrollableHeight = computed(() => maxOffsetY.value)

  const clampX = (value: number): number => Math.min(Math.max(value, MIN_OFFSET), maxOffsetX.value)

  const clampY = (value: number): number => Math.min(Math.max(value, MIN_OFFSET), maxOffsetY.value)

  const snapX = (value: number, from?: number): number =>
    snapOffset(
      value,
      props.horizontalSnapPoints,
      viewportWidth.value,
      zoomFactor.value,
      maxOffsetX.value,
      from,
    )
  const snapY = (value: number, from?: number): number =>
    snapOffset(
      value,
      props.verticalSnapPoints,
      viewportHeight.value,
      zoomFactor.value,
      maxOffsetY.value,
      from,
    )
  const snapZoom = (value: number, from?: number): number =>
    snapZoomFactor(value, props.zoomSnapPoints, minZoom.value, maxZoom.value, from)
  const hasSnapPoints = (): boolean =>
    Boolean(
      props.horizontalSnapPoints.length ||
      props.verticalSnapPoints.length ||
      props.zoomSnapPoints.length,
    )

  // ScrollPresenter.cpp 的 Auto 在启用缩放时保持两轴可用。输入仍需检查实际余量。
  const resolveMode = (mode: ScrollingScrollMode, distance: number): 'enabled' | 'disabled' =>
    mode === 'auto' ? (props.zoomMode === 'enabled' || distance > 0 ? 'enabled' : 'disabled') : mode
  const computedHorizontalScrollMode = computed(() =>
    resolveMode(props.horizontalScrollMode, scrollableWidth.value),
  )
  const computedVerticalScrollMode = computed(() =>
    resolveMode(props.verticalScrollMode, scrollableHeight.value),
  )
  const canScrollHorizontal = (): boolean =>
    computedHorizontalScrollMode.value === 'enabled' && scrollableWidth.value > 0
  const canScrollVertical = (): boolean =>
    computedVerticalScrollMode.value === 'enabled' && scrollableHeight.value > 0

  const computedHBarVisible = computed(() => {
    const visibility = props.horizontalScrollBarVisibility
    if (visibility === 'hidden') {
      return false
    }
    if (visibility === 'visible') {
      return true
    }
    return canScrollHorizontal()
  })

  const computedVBarVisible = computed(() => {
    const visibility = props.verticalScrollBarVisibility
    if (visibility === 'hidden') {
      return false
    }
    if (visibility === 'visible') {
      return true
    }
    return canScrollVertical()
  })

  const contentOrientationClass = computed(
    () => `fui-scrollview__content--${props.contentOrientation}`,
  )
  const rootStyle = computed(() =>
    props.background ? { background: props.background } : undefined,
  )

  // RTL 内容在布局阶段已经靠右，逻辑偏移从右缘起算，正值向右平移。
  // 方向只在挂载或 dir 变化时测量，避免逐帧读样式触发同步布局。
  const rtl = ref(false)
  const isRtl = (): boolean => rtl.value
  const applyView = (): void => {
    const content = contentEl.value
    if (content) {
      const translateX = isRtl() ? offsetX.value : -offsetX.value
      content.style.transformOrigin = isRtl() ? '100% 0' : '0 0'
      content.style.transform = `translate3d(${translateX}px, ${-offsetY.value}px, 0) scale(${zoomFactor.value})`
    }
  }
  watch(
    rootEl,
    (root, _, cleanup) => {
      const owner = root?.ownerDocument?.defaultView
      if (!owner || !root) {
        return
      }
      const syncDirection = (): void => {
        const direction = owner.getComputedStyle(root).direction
        rtl.value = (direction || root.closest('[dir]')?.getAttribute('dir')) === 'rtl'
        applyView()
      }
      syncDirection()
      const observer = new owner.MutationObserver(syncDirection)
      let node: HTMLElement | null = root
      while (node) {
        observer.observe(node, { attributes: true, attributeFilter: ['dir'] })
        node = node.parentElement
      }
      cleanup(() => observer.disconnect())
    },
    { flush: 'post' },
  )

  const commitView = (): void => {
    applyView()
    events.viewChanged()
  }

  const setState = (nextState: ScrollingInteractionState): void => {
    if (interactionState.value === nextState) {
      return
    }
    interactionState.value = nextState
    events.stateChanged(nextState)
  }

  const emitScrollCompleted = (correlationId: number): void => {
    events.scrollCompleted({ correlationId })
  }

  const emitZoomCompleted = (correlationId: number): void => {
    events.zoomCompleted({ correlationId })
  }

  let nextCorrelationId = 1
  const nextId = (): number => {
    const id = nextCorrelationId
    nextCorrelationId += 1
    return id
  }

  return {
    props,
    events,
    rootEl,
    viewportEl,
    contentEl,
    vBarEl,
    vThumbEl,
    hBarEl,
    hThumbEl,
    offsetX,
    offsetY,
    zoomFactor,
    extentWidth,
    extentHeight,
    viewportWidth,
    viewportHeight,
    interactionState,
    currentAnchor,
    maxOffsetX,
    maxOffsetY,
    scrollableWidth,
    scrollableHeight,
    isRtl,
    snapX,
    snapY,
    snapZoom,
    hasSnapPoints,
    clampZoom,
    computedHorizontalScrollMode,
    computedVerticalScrollMode,
    computedHBarVisible,
    computedVBarVisible,
    contentOrientationClass,
    rootStyle,
    clampX,
    clampY,
    canScrollHorizontal,
    canScrollVertical,
    applyView,
    commitView,
    setState,
    emitScrollCompleted,
    emitZoomCompleted,
    nextId,
    lastId: () => nextCorrelationId - 1,
    scaleAboutCenter,
  }
}

export { createScrollViewCore, type ScrollViewCore }
