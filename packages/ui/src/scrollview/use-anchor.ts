/**
 * 对照 WinUI 3 winui3/release/2.7.1-experimental（b237d09）
 * src/controls/dev/ScrollPresenter/ScrollPresenterAnchoring.cpp：
 * IsAnchoring 区分边缘和元素，ProcessAnchorCandidate 只比较视口内候选的边界距离，
 * ComputeAnchorPoint 用同一比例定位元素和视口内的点。
 */
import { ref, watch } from 'vue'
import type { ScrollViewCore } from './core'
import type { ScrollingAnchorRequestedEventArgs } from './types'

interface Offsets {
  x: number
  y: number
}

interface AnchorController {
  anchorEnabled: () => boolean
  registerAnchorCandidate: (element: HTMLElement) => void
  unregisterAnchorCandidate: (element: HTMLElement) => void
  selectAnchor: () => void
  invalidateMarkers: () => void
  /** 布局变更前的可滚动上限用于判定是否贴边。返回视图是否已更新。 */
  reAnchor: (previousMax?: Offsets) => boolean
}

interface AnchorRef extends Offsets {
  el: HTMLElement
  zoom: number
  rtl: boolean
}

// ScrollPresenterAnchoring.cpp 的 c_edgeDetectionTolerance，单位为逻辑像素。
const EDGE_TOLERANCE = 0.1
const validRatio = (ratio: number): boolean => ratio >= 0 && ratio <= 1
const anchorMode = (ratio: number, offset: number, max: number) => {
  if (!validRatio(ratio) || (ratio === 0 && offset < EDGE_TOLERANCE)) {
    return 'none'
  }
  if (ratio === 1 && max - offset < EDGE_TOLERANCE) {
    return 'end'
  }
  return 'element'
}

const useAnchor = (core: ScrollViewCore): AnchorController => {
  const { contentEl, viewportEl, offsetX, offsetY, zoomFactor, interactionState, props } = core
  const registered = new Set<HTMLElement>()
  const registrationVersion = ref(0)
  let markers: HTMLElement[] | undefined = undefined
  let anchorRef: AnchorRef | undefined = undefined

  const anchorEnabled = (): boolean =>
    validRatio(props.horizontalAnchorRatio) || validRatio(props.verticalAnchorRatio)

  const registerAnchorCandidate = (element: HTMLElement): void => {
    if (!registered.has(element)) {
      registered.add(element)
      registrationVersion.value += 1
    }
  }

  const unregisterAnchorCandidate = (element: HTMLElement): void => {
    if (registered.delete(element)) {
      registrationVersion.value += 1
    }
    if (anchorRef?.el === element) {
      anchorRef = undefined
      core.currentAnchor.value = undefined
    }
  }

  const invalidateMarkers = (): void => {
    markers = undefined
  }

  const collectCandidates = (): HTMLElement[] => {
    if (!markers && contentEl.value) {
      markers = [
        ...contentEl.value.querySelectorAll<HTMLElement>(
          '[data-can-scroll-anchor="true"], [data-can-scroll-anchor=""]',
        ),
      ]
    }
    return [...new Set([...registered, ...(markers ?? [])])]
  }

  const boundsOf = (element: HTMLElement): DOMRect | undefined => {
    if (
      element.hidden ||
      (contentEl.value ? !contentEl.value.contains(element) : element.isConnected === false)
    ) {
      return undefined
    }
    const rect = element.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0 ? rect : undefined
  }

  const pickAnchor = (candidates: HTMLElement[], viewport: DOMRect): HTMLElement | undefined => {
    const ratioX = props.horizontalAnchorRatio
    const ratioY = props.verticalAnchorRatio
    const pointX = viewport.left + (core.isRtl() ? 1 - ratioX : ratioX) * viewport.width
    const pointY = viewport.top + ratioY * viewport.height
    let best: HTMLElement | undefined = undefined
    let bestDistance = Number.POSITIVE_INFINITY
    for (const candidate of candidates) {
      const rect = boundsOf(candidate)
      if (
        !rect ||
        rect.bottom <= viewport.top ||
        rect.top >= viewport.bottom ||
        rect.right <= viewport.left ||
        rect.left >= viewport.right
      ) {
        continue
      }
      let distance = 0
      if (validRatio(ratioX)) {
        distance += (rect.left - pointX) ** 2 + (rect.right - pointX) ** 2
      }
      if (validRatio(ratioY)) {
        distance += (rect.top - pointY) ** 2 + (rect.bottom - pointY) ** 2
      }
      if (distance <= bestDistance) {
        bestDistance = distance
        best = candidate
      }
    }
    return best
  }

  // 浏览器在布局后通知。以内容原点记录锚点，消除用户滚动产生的 transform，
  // 再减去视口内对应的点。只补偿两次布局之间的差，不把视图拖回旧偏移。
  const snapshot = (el: HTMLElement): AnchorRef | undefined => {
    const rect = boundsOf(el)
    const viewport = viewportEl.value
    if (!rect || !viewport) {
      return undefined
    }
    const content = contentEl.value?.getBoundingClientRect()
    const view = viewport.getBoundingClientRect()
    const origin = content ?? view
    // DOMRect 包含外层 ScrollView 的缩放，偏移使用本级视口像素。保留本级 zoom。
    const scaleX =
      view.width > 0 && viewport.clientWidth > 0 ? viewport.clientWidth / view.width : 1
    const scaleY =
      view.height > 0 && viewport.clientHeight > 0 ? viewport.clientHeight / view.height : 1
    const rtl = core.isRtl()
    const zoom = zoomFactor.value
    // RTL transform-origin 是右上角，子元素可从右向左溢出内容盒。
    const inline =
      (rtl ? origin.right - rect.right : rect.left - origin.left) * scaleX +
      (content ? 0 : offsetX.value)
    const block = (rect.top - origin.top) * scaleY + (content ? 0 : offsetY.value)
    return {
      el,
      rtl,
      zoom,
      x: inline + props.horizontalAnchorRatio * (rect.width * scaleX - core.viewportWidth.value),
      y: block + props.verticalAnchorRatio * (rect.height * scaleY - core.viewportHeight.value),
    }
  }

  const selectAnchor = (): void => {
    const viewport = viewportEl.value
    anchorRef = undefined
    if (
      viewport &&
      anchorEnabled() &&
      interactionState.value !== 'animation' &&
      (anchorMode(props.horizontalAnchorRatio, offsetX.value, core.maxOffsetX.value) ===
        'element' ||
        anchorMode(props.verticalAnchorRatio, offsetY.value, core.maxOffsetY.value) === 'element')
    ) {
      const args: ScrollingAnchorRequestedEventArgs = {
        anchorCandidates: collectCandidates(),
        anchorElement: undefined,
      }
      core.events.anchorRequested(args)
      const anchor =
        args.anchorElement ??
        (args.anchorCandidates.length
          ? pickAnchor(args.anchorCandidates, viewport.getBoundingClientRect())
          : undefined)
      if (anchor) {
        anchorRef = snapshot(anchor)
      }
    }
    core.currentAnchor.value = anchorRef?.el
  }

  const reAnchor = (
    previousMax = { x: core.maxOffsetX.value, y: core.maxOffsetY.value },
  ): boolean => {
    const prev = anchorRef
    const compensate = interactionState.value !== 'animation'
    const next = compensate && prev ? snapshot(prev.el) : undefined
    const match = prev && next && next.zoom === prev.zoom && next.rtl === prev.rtl
    // 两次同步测量之间也可能没有 Vue 刷新，不能重复应用同一个布局差值。
    anchorRef = next
    const modeX = anchorMode(props.horizontalAnchorRatio, offsetX.value, previousMax.x)
    const modeY = anchorMode(props.verticalAnchorRatio, offsetY.value, previousMax.y)
    let x = offsetX.value
    let y = offsetY.value
    if (compensate && modeX === 'end') {
      x = core.maxOffsetX.value
    } else if (compensate && modeX === 'element' && match && Number.isFinite(prev.x)) {
      x += next.x - prev.x
    }
    if (compensate && modeY === 'end') {
      y = core.maxOffsetY.value
    } else if (compensate && modeY === 'element' && match && Number.isFinite(prev.y)) {
      y += next.y - prev.y
    }
    x = core.clampX(x)
    y = core.clampY(y)
    if (x === offsetX.value && y === offsetY.value) {
      return false
    }
    offsetX.value = x
    offsetY.value = y
    core.commitView()
    return true
  }

  // 同一批注册只做一次候选选择。连续手势、惯性及动画不逐帧遍历整棵内容树。
  watch(
    [
      offsetX,
      offsetY,
      zoomFactor,
      interactionState,
      registrationVersion,
      () => core.isRtl(),
      () => props.horizontalAnchorRatio,
      () => props.verticalAnchorRatio,
    ],
    () => {
      if (interactionState.value === 'idle') {
        selectAnchor()
      }
    },
    { flush: 'post' },
  )

  return {
    anchorEnabled,
    registerAnchorCandidate,
    unregisterAnchorCandidate,
    selectAnchor,
    invalidateMarkers,
    reAnchor,
  }
}

export { useAnchor, type AnchorController }
