/* oxlint-disable capitalized-comments, id-length, no-magic-numbers, max-statements, no-null, prefer-destructuring, prefer-global-this, numeric-separators-style, consistent-function-scoping -- 测试代码：数值常量与简短标识符、注释为测试说明，豁免结构风格规则 */
/**
 * useMeasurement：尺寸测量、偏移钳制与 extent-changed 事件（含观察者回调触发）。
 */

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import FluereScrollView from '../scroll-view.vue'
import { useAnchor } from '../use-anchor'
import { useMeasurement } from '../use-measurement'
import { makeCore, makeRectElement, mountSetup } from './helpers'

interface FakeObserver {
  callback: (...args: unknown[]) => void
  observed: unknown[]
}

const createObserverStubs = (): {
  observers: FakeObserver[]
  restore: () => void
} => {
  const observers: FakeObserver[] = []
  const originalResize = globalThis.ResizeObserver
  const originalMutation = globalThis.MutationObserver

  class ResizeObserverStub {
    callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback
      observers.push({ callback: callback as unknown as () => void, observed: [] })
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  class MutationObserverStub {
    callback: MutationCallback
    constructor(callback: MutationCallback) {
      this.callback = callback
      observers.push({ callback: callback as unknown as () => void, observed: [] })
    }
    observe(): void {}
    disconnect(): void {}
    takeRecords(): MutationRecord[] {
      return []
    }
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  vi.stubGlobal('MutationObserver', MutationObserverStub)
  return {
    observers,
    restore: () => {
      vi.stubGlobal('ResizeObserver', originalResize)
      vi.stubGlobal('MutationObserver', originalMutation)
    },
  }
}

describe('useMeasurement', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('挂载后测量尺寸，内容变化触发重新测量与 extent-changed，并钳制偏移', () => {
    const stubs = createObserverStubs()
    const core = makeCore()
    const anchor = useAnchor(core)
    vi.spyOn(anchor, 'selectAnchor')
    const viewport = { clientWidth: 300, clientHeight: 200 }
    const content = {
      clientWidth: 300,
      clientHeight: 200,
      scrollWidth: 300,
      scrollHeight: 500,
      querySelectorAll: () => [],
      style: {},
    }
    core.setElement('viewportEl', viewport)
    core.setElement('contentEl', content)

    const { unmount } = mountSetup(() => {
      useMeasurement(core, anchor)
    })
    // onMounted → 首次 measure()
    expect(core.viewportWidth.value).toBe(300)
    expect(core.viewportHeight.value).toBe(200)
    // vertical：宽 = 视口、高 = scrollHeight
    expect(core.extentWidth.value).toBe(300)
    expect(core.extentHeight.value).toBe(500)
    expect(core.scrollableHeight.value).toBe(300)
    expect(core.events.extentChanged).toHaveBeenCalled()
    expect(anchor.selectAnchor).toHaveBeenCalled()

    // 内容增长到 900 → 触发 content ResizeObserver 回调（observers[1] 为 content）
    const extentChanged = vi.spyOn(core.events, 'extentChanged')
    content.scrollHeight = 900
    stubs.observers[1]!.callback()
    expect(core.extentHeight.value).toBe(900)
    expect(extentChanged).toHaveBeenCalled()

    // 内容收缩 → 越界偏移被钳制
    core.offsetY.value = 700
    content.scrollHeight = 400 // 新 scrollable = 200
    stubs.observers[1]!.callback()
    expect(core.offsetY.value).toBe(200)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
    stubs.observers[0]!.callback()
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('双向方向（both）宽度取 scrollWidth', () => {
    createObserverStubs() // 仅需 stub 全局观察者以支撑 onMounted
    const core = makeCore({ props: { contentOrientation: 'both' } })
    const anchor = useAnchor(core)
    const viewport = { clientWidth: 300, clientHeight: 200 }
    const content = {
      clientWidth: 300,
      clientHeight: 200,
      scrollWidth: 800,
      scrollHeight: 500,
      querySelectorAll: () => [],
      style: {},
    }
    core.setElement('viewportEl', viewport)
    core.setElement('contentEl', content)

    const { unmount } = mountSetup(() => {
      useMeasurement(core, anchor)
    })
    expect(core.extentWidth.value).toBe(800)
    expect(core.extentHeight.value).toBe(500)
    unmount()
  })

  it('没有候选的滚动区贴底后追加内容、缩小视口均保持贴底，离开底部不跟随', () => {
    const { observers } = createObserverStubs()
    const core = makeCore({ props: { verticalAnchorRatio: 1 } })
    const viewport = { clientWidth: 300, clientHeight: 200 }
    const content = { scrollHeight: 500, style: {}, querySelectorAll: () => [] }
    core.setElement('viewportEl', viewport)
    core.setElement('contentEl', content)
    const { unmount } = mountSetup(() => useMeasurement(core, useAnchor(core)))
    expect(core.offsetY.value).toBe(0)
    core.offsetY.value = 300
    content.scrollHeight = 600
    observers[1]!.callback()
    expect(core.offsetY.value).toBe(400)
    viewport.clientHeight = 150
    observers[0]!.callback()
    expect(core.offsetY.value).toBe(450)
    expect(core.currentAnchor.value).toBeUndefined()
    expect(core.events.viewChanged).toHaveBeenCalledTimes(2)
    core.offsetY.value = 449
    content.scrollHeight += 50
    observers[2]!.callback()
    expect(core.offsetY.value).toBe(449)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(2)
    unmount()
  })

  it('靠近右端不足 0.1 像素时跟随末端，动画期间不调整锚点', () => {
    const { observers } = createObserverStubs()
    const core = makeCore({ props: { horizontalAnchorRatio: 1, contentOrientation: 'horizontal' } })
    const viewport = { clientWidth: 300, clientHeight: 200 }
    const content = { scrollWidth: 500, style: {}, querySelectorAll: () => [] }
    core.setElement('viewportEl', viewport)
    core.setElement('contentEl', content)
    const { unmount } = mountSetup(() => useMeasurement(core, useAnchor(core)))
    core.offsetX.value = 199.95
    content.scrollWidth = 600
    observers[1]!.callback()
    expect(core.offsetX.value).toBe(300)
    core.interactionState.value = 'animation'
    content.scrollWidth += 50
    observers[1]!.callback()
    expect(core.offsetX.value).toBe(300)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('比例为 0 时保持顶部，离开顶部后使用当前可见的候选补偿插入内容', async () => {
    const { observers } = createObserverStubs()
    const core = makeCore({ props: { verticalAnchorRatio: 0 } })
    const viewport = makeRectElement(
      { width: 300, height: 200 },
      { clientWidth: 300, clientHeight: 200 },
    )
    const item = makeRectElement({ top: 10, width: 100, height: 20 })
    const markers = [item]
    const content = makeRectElement(
      {},
      {
        scrollHeight: 500,
        contains: () => true,
        querySelectorAll: () => markers,
      },
    )
    core.setElement('viewportEl', viewport)
    core.setElement('contentEl', content)
    const { unmount } = mountSetup(() => useMeasurement(core, useAnchor(core)))
    content.scrollHeight = 550
    item.getBoundingClientRect = makeRectElement({
      top: 60,
      width: 100,
      height: 20,
    }).getBoundingClientRect
    observers[2]!.callback()
    expect(core.offsetY.value).toBe(0)
    expect(core.events.anchorRequested).not.toHaveBeenCalled()
    core.offsetY.value = 50
    content.getBoundingClientRect = makeRectElement({ top: -50 }).getBoundingClientRect
    item.getBoundingClientRect = makeRectElement({
      top: 10,
      width: 100,
      height: 20,
    }).getBoundingClientRect
    await nextTick()
    expect(core.currentAnchor.value).toBeDefined()
    // 上方插入、下方删除，内容总高度不变。
    item.getBoundingClientRect = makeRectElement({
      top: 90,
      width: 100,
      height: 20,
    }).getBoundingClientRect
    observers[2]!.callback()
    expect(core.offsetY.value).toBe(130)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
    markers.length = 0
    observers[2]!.callback()
    await nextTick()
    expect(core.currentAnchor.value).toBeUndefined()
    unmount()
  })

  it('缩放约束变化只在视图实际改变时通知一次，同时钳制偏移', async () => {
    const { observers } = createObserverStubs()
    const wrapper = mount(FluereScrollView)
    const viewport = wrapper.get('.fui-scrollview__presenter').element
    const content = wrapper.get('.fui-scrollview__content').element
    Object.defineProperty(viewport, 'clientHeight', { value: 200 })
    Object.defineProperty(content, 'scrollHeight', { value: 600 })
    observers[0]!.callback()
    wrapper.vm.scrollTo(0, 400, { animationMode: 'disabled' })
    const prior = wrapper.emitted('view-changed')?.length ?? 0
    await wrapper.setProps({ maxZoomFactor: 0.5 })
    expect(wrapper.vm.zoomFactor).toBe(0.5)
    expect(wrapper.vm.verticalOffset).toBe(100)
    expect(wrapper.emitted('view-changed')).toHaveLength(prior + 1)
    await wrapper.setProps({ maxZoomFactor: 2 })
    expect(wrapper.emitted('view-changed')).toHaveLength(prior + 1)
    wrapper.unmount()
  })
})
