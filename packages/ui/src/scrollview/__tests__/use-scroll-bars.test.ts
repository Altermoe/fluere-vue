/* oxlint-disable capitalized-comments, id-length, no-magic-numbers, max-statements, no-null, prefer-destructuring, prefer-global-this, numeric-separators-style, consistent-function-scoping -- 测试代码：数值常量与简短标识符、注释为测试说明，豁免结构风格规则 */
/**
 * useScrollBars：拇指几何派生（长度 / 位移）与 展开/收起 时机。
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useScrollBars } from '../use-scroll-bars'
import { makeCore, scoped } from './helpers'

const makeBars = (options?: Parameters<typeof makeCore>[0]) => {
  const core = makeCore(options)
  const { value: bars, dispose } = scoped(() => useScrollBars(core))
  return { core, bars, dispose }
}

/**
 * 建立悬停判定所需的 DOM：root 上带有 fui-scrollview 类（closest 归属依据），
 * child 是 root 子节点（指针落在自身区域）。返回可直接传入 onPointerOver /
 * onPointerOut 的 PointerEvent 构造器。
 */
const makeHoverRoot = (core: ReturnType<typeof makeCore>) => {
  const root = document.createElement('div')
  root.className = 'fui-scrollview'
  const child = document.createElement('span')
  root.appendChild(child)
  core.setElement('rootEl', root)

  const over = (target: EventTarget = child, pointerType = 'mouse'): PointerEvent => {
    const event = new PointerEvent('pointerover', { bubbles: true, pointerType })
    Object.defineProperty(event, 'target', { value: target, configurable: true })
    return event
  }
  const out = (related: EventTarget | null = null): PointerEvent => {
    const event = new PointerEvent('pointerout', { bubbles: true })
    Object.defineProperty(event, 'relatedTarget', { value: related, configurable: true })
    return event
  }
  return { root, child, over, out }
}

/** 两端步进按钮 band：CSS 通过 thumb 的 top / left 内缩给出（12px） */
const TRAVEL_INSET = 12

/** 从 inline style 读取 px 数值 */
const px = (value: string | undefined): number => Number.parseFloat(value ?? '')

/** 从 inline transform 中取出行程值（px） */
const travelOf = (transform: string | undefined): number =>
  px((transform ?? '').slice('translateY('.length, -2))

/** 竖向轨道假元素：trackLength 200，可用行程 200 - 2 * 12 = 176 */
const setVerticalThumb = (core: ReturnType<typeof makeCore>): Record<string, string> => {
  const vThumb = {
    style: {} as Record<string, string>,
    offsetHeight: 0,
    offsetWidth: 0,
    offsetTop: TRAVEL_INSET,
    offsetLeft: TRAVEL_INSET,
  }
  core.setElement('vBarEl', { clientHeight: 200 })
  core.setElement('vThumbEl', vThumb)
  return vThumb.style
}

describe('useScrollBars · 拇指几何', () => {
  it('拇指长度按可滚动比例缩放且有最小长度，位移按 offset 比例', async () => {
    const { core, dispose } = makeBars()
    const style = setVerticalThumb(core)

    core.extentHeight.value = 1000
    core.viewportHeight.value = 200 // scrollable = 800
    core.offsetY.value = 0
    await nextTick()
    // 可用行程 176：length = max(30, 176 * 200/1000) = 35.2 → 四舍五入 35；剩余行程 = 141
    expect(style.height).toBe('35px')
    expect(style.transform).toBe('translateY(0px)')

    core.offsetY.value = 400 // ratio 0.5 → 0.5 * 141
    await nextTick()
    expect(style.transform).toBe('translateY(70.5px)')
    dispose()
  })

  it('短轨与零滚动范围不绘制滑块，恢复空间时重新显示', async () => {
    const { core, dispose } = makeBars({ props: { verticalScrollBarVisibility: 'visible' } })
    const style = setVerticalThumb(core)
    core.viewportHeight.value = 200
    await nextTick()
    expect(style.visibility).toBe('hidden')
    core.extentHeight.value = 2000
    core.setElement('vBarEl', { clientHeight: 54 })
    await nextTick()
    expect(style.visibility).toBe('hidden')
    core.setElement('vBarEl', { clientHeight: 100 })
    await nextTick()
    expect(style.visibility).toBe('')
    expect(style.height).toBe('30px')
    dispose()
  })

  it('RTL 横条的零偏移对应轨道右端', async () => {
    const { core, dispose } = makeBars()
    const thumb = { style: {} as Record<string, string>, offsetLeft: TRAVEL_INSET }
    vi.spyOn(core, 'isRtl').mockReturnValue(true)
    core.viewportWidth.value = 200
    core.extentWidth.value = 1000
    core.setElement('hBarEl', { clientWidth: 200 })
    core.setElement('hThumbEl', thumb)
    await nextTick()
    expect(thumb.style.transform).toBe('translateX(141px)')
    core.offsetX.value = 800
    await nextTick()
    expect(thumb.style.transform).toBe('translateX(0px)')
    dispose()
  })

  it('可滚动量很大时拇指取最小长度', async () => {
    const { core, dispose } = makeBars()
    const style = setVerticalThumb(core)

    core.extentHeight.value = 2000
    core.viewportHeight.value = 200 // scrollable = 1800 → ratio = 0.1 → 176*0.1 = 17.6 < 30
    core.offsetY.value = 0
    await nextTick()
    expect(style.height).toBe('30px') // 保底 THUMB_MIN_LENGTH
    dispose()
  })

  it('滚到两端时拇指始终让开按钮 band，不与端点按钮重叠', async () => {
    const { core, dispose } = makeBars()
    const style = setVerticalThumb(core)

    core.extentHeight.value = 1000
    core.viewportHeight.value = 200 // scrollable = 800
    core.offsetY.value = 0
    await nextTick()
    const length = px(style.height)
    // 起点：行程为 0，滑块上边缘正是 band 内缩处（按钮下沿）
    expect(travelOf(style.transform)).toBe(0)

    core.offsetY.value = 800 // ratio 1 → 走完可用行程
    await nextTick()
    // 终点：滑块下边缘 = 轨道长度 - band 内缩（200 - 12）
    expect(TRAVEL_INSET + travelOf(style.transform) + length).toBe(200 - TRAVEL_INSET)
    dispose()
  })
})

describe('useScrollBars · 展开 / 收起时机', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('指针在内容上停留、移出后都会收起，移动则重新计时', () => {
    vi.useFakeTimers()
    const { core, bars, dispose } = makeBars()
    const { over, out } = makeHoverRoot(core)

    bars.onPointerOverViewport(over())
    expect(bars.barsVisible.value).toBe(true)
    expect(bars.barsImmediate.value).toBe(true)

    vi.advanceTimersByTime(1900)
    bars.onPointerMoveViewport(over())
    vi.advanceTimersByTime(1999)
    expect(bars.barsVisible.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(bars.barsVisible.value).toBe(false)
    bars.onPointerMoveViewport(over())
    expect(bars.barsVisible.value).toBe(true)

    // 退出（relatedTarget 离开本视图）后延迟收起
    bars.onPointerOutViewport(out())
    vi.advanceTimersByTime(2000 - 1)
    expect(bars.barsVisible.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(bars.barsVisible.value).toBe(false)
    dispose()
  })

  it('程序化修改 offset 后显示，动画结束后计时隐藏', async () => {
    vi.useFakeTimers()
    const { core, bars, dispose } = makeBars()
    core.setState('animation')
    core.offsetY.value = 100
    await nextTick()
    vi.advanceTimersByTime(3000)
    expect(bars.barsVisible.value).toBe(true)
    core.setState('idle')
    vi.advanceTimersByTime(2000)
    expect(bars.barsVisible.value).toBe(false)
    dispose()
  })

  it('键盘聚焦时显示触摸式细条，已有鼠标条时保留该形态', () => {
    vi.useFakeTimers()
    const { core, bars, dispose } = makeBars()
    const { root, child, over } = makeHoverRoot(core)
    root.addEventListener('focusin', bars.onFocusIn)
    child.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    expect(bars.barsVisible.value).toBe(true)
    expect(bars.barClasses('vertical')['fui-scrollview__scrollbar--panning']).toBe(true)
    vi.advanceTimersByTime(500)
    expect(bars.barsVisible.value).toBe(false)
    bars.onPointerOverViewport(over())
    child.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    expect(bars.barClasses('vertical')['fui-scrollview__scrollbar--panning']).toBe(false)
    vi.advanceTimersByTime(500)
    expect(bars.barsVisible.value).toBe(true)
    dispose()
  })

  it('触摸使用整轨和 32px 最小长度，松手后 500ms 收起', async () => {
    vi.useFakeTimers()
    const { core, bars, dispose } = makeBars()
    const { child, over } = makeHoverRoot(core)
    const style = setVerticalThumb(core)
    core.viewportHeight.value = 200
    core.extentHeight.value = 1000
    bars.onPointerOverViewport(over(child, 'touch'))
    bars.panningActive.value = true
    bars.showBars(true)
    await nextTick()
    expect(style.height).toBe('40px')
    expect(bars.barClasses('vertical')['fui-scrollview__scrollbar--panning']).toBe(true)
    core.extentHeight.value = 2000
    await nextTick()
    expect(style.height).toBe('32px')
    bars.panningActive.value = false
    vi.advanceTimersByTime(499)
    expect(bars.barsVisible.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(bars.barsVisible.value).toBe(false)
    bars.onPointerMoveViewport(over())
    await nextTick()
    expect(style.height).toBe('30px')
    dispose()
  })

  it('停在轨道上保持该轴展开，离开后重新计时', () => {
    vi.useFakeTimers()
    const { core, bars, dispose } = makeBars()
    const { over } = makeHoverRoot(core)
    bars.onBarPointerEnter('horizontal', over())
    vi.advanceTimersByTime(4000)
    expect(bars.barsVisible.value).toBe(true)
    expect(bars.barClasses('horizontal')['fui-scrollview__scrollbar--expanded']).toBe(true)
    expect(bars.barClasses('vertical')['fui-scrollview__scrollbar--expanded']).toBe(false)
    bars.onBarPointerLeave('horizontal')
    vi.advanceTimersByTime(2000)
    expect(bars.barsVisible.value).toBe(false)
    dispose()
  })

  it('显式 visible 仅让该轴常驻展开', () => {
    const { bars, dispose } = makeBars({ props: { horizontalScrollBarVisibility: 'visible' } })
    expect(bars.barClasses('horizontal')['fui-scrollview__scrollbar--visible']).toBe(true)
    expect(bars.barClasses('horizontal')['fui-scrollview__scrollbar--expanded']).toBe(true)
    expect(bars.barClasses('vertical')['fui-scrollview__scrollbar--visible']).toBe(false)
    dispose()
  })

  it('平移进行中不收起', () => {
    vi.useFakeTimers()
    const { core, bars, dispose } = makeBars()
    const { over, out } = makeHoverRoot(core)
    bars.panningActive.value = true
    bars.onPointerOverViewport(over())
    bars.onPointerOutViewport(out())
    vi.advanceTimersByTime(4000)
    expect(bars.barsVisible.value).toBe(true)
    bars.panningActive.value = false
    vi.advanceTimersByTime(2000)
    expect(bars.barsVisible.value).toBe(false)
    dispose()
  })

  it('收起时复位「立即显示」标志，避免下次显示丢失过渡语义', () => {
    vi.useFakeTimers()
    const { core, bars, dispose } = makeBars()
    const { over, out } = makeHoverRoot(core)

    bars.onPointerOverViewport(over())
    expect(bars.barsImmediate.value).toBe(true)

    bars.onPointerOutViewport(out())
    vi.advanceTimersByTime(2000)
    expect(bars.barsVisible.value).toBe(false)
    expect(bars.barsImmediate.value).toBe(false)
    dispose()
  })

  it('指针移入自身区域内更深层嵌套子级时立即让位隐藏', () => {
    const { core, bars, dispose } = makeBars()
    const { root, over } = makeHoverRoot(core)

    // 先落在自身区域 → 显示
    bars.onPointerOverViewport(over())
    expect(bars.barsVisible.value).toBe(true)

    // 指针命中深度为 2 的嵌套 ScrollView 根 → 本视图立即让位，不走收起延时
    const nestedRoot = document.createElement('div')
    nestedRoot.className = 'fui-scrollview'
    root.appendChild(nestedRoot)
    bars.onPointerOverViewport(over(nestedRoot))
    expect(bars.barsVisible.value).toBe(false)
    dispose()
  })

  it('指针在本视图自身区域内部移动（如进入自身滚动条）不丢失悬停', () => {
    const { core, bars, dispose } = makeBars()
    const { root, child, over, out } = makeHoverRoot(core)

    bars.onPointerOverViewport(over())
    expect(bars.barsVisible.value).toBe(true)

    // 从 content 移到自身滚动条：relatedTarget 仍归属本视图 → 保持显示
    const ownScrollbar = document.createElement('div')
    root.appendChild(ownScrollbar)
    bars.onPointerOutViewport(out(ownScrollbar))
    expect(bars.barsVisible.value).toBe(true)
    expect(bars.hovering.value).toBe(true)

    // 之后指针在自身区域内滑动（over 仍命中本视图）
    bars.onPointerOverViewport(over(child))
    expect(bars.barsVisible.value).toBe(true)
    dispose()
  })

  it('指针从嵌套子级移到外层（祖先）ScrollView 轨道区域时立即让位，不残留 hover', () => {
    const core = makeCore()
    // 子级根：自身内容 + 自身轨道
    const root = document.createElement('div')
    root.className = 'fui-scrollview'
    const childContent = document.createElement('span')
    root.appendChild(childContent)
    const childTrack = document.createElement('div')
    root.appendChild(childTrack)
    // 外层（祖先）ScrollView：把子级根包进去，并附带一条「外层轨道」作为父级轨道区域
    const ancestor = document.createElement('div')
    ancestor.className = 'fui-scrollview'
    ancestor.appendChild(root)
    const ancestorTrack = document.createElement('div')
    ancestor.appendChild(ancestorTrack)
    core.setElement('rootEl', root)

    const over = (target: EventTarget): PointerEvent => {
      const event = new PointerEvent('pointerover', { bubbles: true })
      Object.defineProperty(event, 'target', { value: target, configurable: true })
      return event
    }
    const out = (related: EventTarget): PointerEvent => {
      const event = new PointerEvent('pointerout', { bubbles: true })
      Object.defineProperty(event, 'relatedTarget', { value: related, configurable: true })
      return event
    }

    const { value: bars, dispose } = scoped(() => useScrollBars(core))

    // 子级先进入自身轨道 → 显示 + 展开轨道
    bars.onPointerOverViewport(over(childTrack))
    expect(bars.barsVisible.value).toBe(true)
    bars.onBarPointerEnter('vertical', over(root))
    expect(bars.trackExpanded.value).toBe(true)

    // 指针移入外层（祖先）ScrollView 的轨道区域：子级不再是「最内层」
    bars.onPointerOutViewport(out(ancestorTrack))
    // 子级必须立即让位，不残留 hover / 轨道（否则会悬在父级轨道之上）
    expect(bars.barsVisible.value).toBe(false)
    expect(bars.hovering.value).toBe(false)
    expect(bars.trackExpanded.value).toBe(false)
    dispose()
  })
})

describe('useScrollBars · 轨道展开', () => {
  it('指针进入滚动条命中区才展开轨道，离开即收起', () => {
    const { core, bars, dispose } = makeBars()
    const { root, over } = makeHoverRoot(core)

    // 仅在滚动容器内：滑块显示，但轨道保持收起
    bars.onPointerOverViewport(over())
    expect(bars.barsVisible.value).toBe(true)
    expect(bars.trackExpanded.value).toBe(false)

    bars.onBarPointerEnter('vertical', over(root))
    expect(bars.trackExpanded.value).toBe(true)

    bars.onBarPointerLeave('vertical')
    expect(bars.trackExpanded.value).toBe(false)
    dispose()
  })

  it('拖拽滑块期间保持轨道展开', () => {
    const { core, bars, dispose } = makeBars()
    const { over } = makeHoverRoot(core)

    bars.onPointerOverViewport(over())
    bars.thumbDragging.value = 'vertical'
    expect(bars.trackExpanded.value).toBe(true)
    dispose()
  })
})
