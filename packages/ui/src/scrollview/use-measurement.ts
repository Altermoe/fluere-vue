/**
 * 测量层：视口 / 内容尺寸监听与偏移钳制。
 *
 * 通过 ResizeObserver / MutationObserver 感知尺寸与内容变化，触发 measure()
 * 并联动锚点（reAnchor / selectAnchor）；同时响应 contentOrientation 与
 * min/maxZoomFactor 约束变化。
 */
/* oxlint-disable import/prefer-default-export, max-statements, no-ternary, prefer-ternary --
 * measure 需在一次调用内完成「读尺寸 → 钳制 → 联动锚点 → 提交」的完整链路，
 * 拆成多个函数反而让测量时序难以保证；方向约束用 if/else 表达比三元更直观，
 * 故同时豁免 prefer-default-export（本模块仅一个副作用初始化函数，与其余
 * composable 统一采用具名导出）。
 */
import { onMounted, onScopeDispose, watch } from 'vue'
import type { ScrollViewCore } from './core'
import type { AnchorController } from './use-anchor'

/** 初始化测量层（内部自管理生命周期，无需返回值） */
export const useMeasurement = (core: ScrollViewCore, anchor: AnchorController): void => {
  const {
    viewportEl,
    contentEl,
    viewportWidth,
    viewportHeight,
    extentWidth,
    extentHeight,
    offsetX,
    offsetY,
    clampX,
    clampY,
    applyView,
    events,
  } = core

  let viewportObserver: ResizeObserver | undefined = undefined
  let contentObserver: ResizeObserver | undefined = undefined
  let contentMutationObserver: MutationObserver | undefined = undefined

  const readMetrics = (): void => {
    const viewport = viewportEl.value
    const content = contentEl.value
    if (!viewport || !content) {
      return
    }
    viewportWidth.value = viewport.clientWidth
    viewportHeight.value = viewport.clientHeight
    const orientation = core.props.contentOrientation
    // Vertical：内容宽度约束到视口宽度；Horizontal：高度约束；Both：双向自由；None：双向约束
    if (orientation === 'vertical' || orientation === 'none') {
      extentWidth.value = viewportWidth.value
    } else {
      extentWidth.value = content.scrollWidth
    }
    if (orientation === 'horizontal' || orientation === 'none') {
      extentHeight.value = viewportHeight.value
    } else {
      extentHeight.value = content.scrollHeight
    }
  }

  // 对照 winui3/release/2.7.1-experimental（b237d09）
  // src/controls/dev/ScrollPresenter/ScrollPresenter.cpp 的 ArrangeOverride。
  // 布局前判断是否贴底，元素补偿和边缘补偿择一，最后按新尺寸钳制。
  // 初次布局没有旧锚点，不能把尚未测量的 0 高度当作已经滚到了底部。
  let measured = false
  const measure = (contentMutated = false): void => {
    const previousMax = { x: core.maxOffsetX.value, y: core.maxOffsetY.value }
    const prevViewportWidth = viewportWidth.value
    const prevViewportHeight = viewportHeight.value
    const prevExtentWidth = extentWidth.value
    const prevExtentHeight = extentHeight.value

    readMetrics()

    const viewportChanged =
      prevViewportWidth !== viewportWidth.value || prevViewportHeight !== viewportHeight.value
    const extentChanged =
      prevExtentWidth !== extentWidth.value || prevExtentHeight !== extentHeight.value

    if (measured && !extentChanged && !viewportChanged && !contentMutated) {
      return
    }
    // 元素在内容内的位置可能已变化，即使总高度未变也要比较锚点。
    const moved = measured && anchor.reAnchor(previousMax)
    if (!moved && (!measured || viewportChanged || extentChanged)) {
      applyView()
    }
    measured = true
    if (extentChanged) {
      events.extentChanged()
    }
    // 视图移动后由偏移监听重新选择，避免重复发出 anchor-requested。
    if (!moved || core.interactionState.value !== 'idle') {
      anchor.selectAnchor()
    }
  }

  onMounted(() => {
    const viewport = viewportEl.value
    const content = contentEl.value
    if (!viewport || !content) {
      return
    }

    viewportObserver = new ResizeObserver(() => measure())
    viewportObserver.observe(viewport)
    contentObserver = new ResizeObserver(() => measure())
    contentObserver.observe(content)

    contentMutationObserver = new MutationObserver(() => {
      anchor.invalidateMarkers()
      measure(true)
    })
    contentMutationObserver.observe(content, {
      childList: true,
      subtree: true,
      attributeFilter: ['data-can-scroll-anchor', 'hidden'],
    })

    measure()
  })

  onScopeDispose(() => {
    viewportObserver?.disconnect()
    contentObserver?.disconnect()
    contentMutationObserver?.disconnect()
    viewportObserver = undefined
    contentObserver = undefined
    contentMutationObserver = undefined
  })

  watch(
    () => core.props.contentOrientation,
    () => {
      measure()
    },
    { flush: 'post' },
  )

  watch(
    () => [core.props.minZoomFactor, core.props.maxZoomFactor],
    () => {
      const zoom = core.clampZoom(core.zoomFactor.value)
      if (zoom === core.zoomFactor.value) {
        return
      }
      core.zoomFactor.value = zoom
      offsetX.value = clampX(offsetX.value)
      offsetY.value = clampY(offsetY.value)
      core.commitView()
    },
  )
}
