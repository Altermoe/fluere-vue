/* oxlint-disable capitalized-comments, id-length, no-magic-numbers, max-statements, no-null, prefer-destructuring, prefer-global-this, numeric-separators-style, consistent-function-scoping -- 测试代码：数值常量与简短标识符、注释为测试说明，豁免结构风格规则 */
/**
 * useScrollbarInput：拇指拖拽的 指针→offset 换算、轨道翻页的方向与动画、
 * 两端步进按钮的单击 / 长按连续滚动。
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useScrollbarInput } from '../use-scrollbar-input'
import { installRafClock, makeEngine, makeRectElement, scoped } from './helpers'

/** 两端步进按钮占位：CSS 通过 thumb 的 top / left 内缩给出（12px） */
const TRAVEL_INSET = 12

const makeVBar = (): Record<string, unknown> =>
  makeRectElement(
    { left: 0, top: 0, width: 12, height: 200 },
    { setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn() },
  )
/** 竖向滑块假元素：契约与真实 DOM 一致——顶部内缩一个按钮 band */
const makeVThumb = (top = TRAVEL_INSET, height = 40): Record<string, unknown> =>
  makeRectElement(
    { left: 0, top, width: 6, height },
    {
      offsetHeight: height,
      offsetWidth: 6,
      offsetTop: TRAVEL_INSET,
      offsetLeft: TRAVEL_INSET,
      contains: () => false,
    },
  )

const makeScrollbar = (options?: Parameters<typeof makeEngine>[0]) => {
  const { core, bars, animation, inertia, api, dispose } = makeEngine(options)
  // 在独立作用域中创建：useScrollbarInput 注册了 onScopeDispose 清理长按计时器
  const scrollbarScope = scoped(() => useScrollbarInput(core, bars, api, animation, inertia))
  return {
    core,
    bars,
    animation,
    api,
    scrollbar: scrollbarScope.value,
    dispose: () => {
      scrollbarScope.dispose()
      dispose()
    },
  }
}

const pointerDownOn = (
  target: unknown,
  options: { pointerId?: number; clientY?: number; button?: number } = {},
): PointerEvent =>
  ({
    pointerType: 'mouse',
    pointerId: options.pointerId ?? 1,
    button: options.button ?? 0,
    clientX: 0,
    clientY: options.clientY ?? 0,
    target,
    preventDefault: vi.fn(),
  }) as unknown as PointerEvent

describe('useScrollbarInput · 拇指拖拽', () => {
  it('按下拇指启动拖拽，移动换算为目标 offset，抬起结束', () => {
    const clock = installRafClock()
    const { core, bars, scrollbar, dispose } = makeScrollbar()
    core.extentHeight.value = 1000
    core.viewportHeight.value = 200 // scrollable = 800

    const bar = makeVBar()
    const thumb = makeVThumb()
    core.setElement('vBarEl', bar)
    core.setElement('vThumbEl', thumb)

    // 按下滑块中部（滑块顶部在 band 内缩 12 处，中点 32）→ 抓取点相对滑块起点 20
    const down = pointerDownOn(thumb, { clientY: 32 })
    scrollbar.onVBarPointerDown(down)
    expect(bar.setPointerCapture).toHaveBeenCalledWith(1)
    expect(bars.thumbDragging.value).toBe('vertical')
    expect(core.interactionState.value).toBe('interaction')

    // 可用行程 = 200 - 2*12 = 176；拖动行程 = 100-20-12 = 68 → ratio = 0.5 → offset = 400
    scrollbar.onBarPointerMove({
      pointerId: 1,
      clientY: 100,
    } as unknown as PointerEvent)
    expect(core.offsetY.value).toBe(400)
    expect(core.events.viewChanged).toHaveBeenCalled()

    // 抬起
    scrollbar.onBarPointerUp({ pointerId: 1 } as unknown as PointerEvent)
    expect(bar.releasePointerCapture).toHaveBeenCalledWith(1)
    expect(bars.thumbDragging.value).toBe(false)
    expect(core.interactionState.value).toBe('idle')
    clock.dispose()
    dispose()
  })

  it('按住滑块后再原地移动不会跳变（行程内缩与滑块位置一致）', () => {
    const clock = installRafClock()
    const { core, scrollbar, dispose } = makeScrollbar()
    core.extentHeight.value = 1000
    core.viewportHeight.value = 200 // scrollable = 800
    core.offsetY.value = 400 // ratio 0.5 → 滑块位于 12 + 0.5*140.8 = 82.4（长度 35.2）
    core.setElement('vBarEl', makeVBar())
    core.setElement('vThumbEl', makeVThumb(82.4, 35.2))

    scrollbar.onVBarPointerDown(pointerDownOn(core.vThumbEl.value, { clientY: 92.4 }))
    scrollbar.onBarPointerMove({ pointerId: 1, clientY: 92.4 } as unknown as PointerEvent)
    expect(core.offsetY.value).toBe(400)
    clock.dispose()
    dispose()
  })

  it('命中对象不是滑块元素时，只要落在滑块范围内仍进入拖拽（不翻页）', () => {
    const clock = installRafClock()
    const { core, bars, api, scrollbar, dispose } = makeScrollbar()
    const scrollBy = vi.spyOn(api, 'scrollBy')
    core.extentHeight.value = 1000
    core.viewportHeight.value = 200
    core.setElement('vBarEl', makeVBar())
    core.setElement('vThumbEl', makeVThumb())

    // target 传轨道：模拟命中测试落到轨道而非滑块元素（滑块上有伪元素 / 与按钮相邻）
    // 滑块纵向范围 [12, 52]，50 在其末端附近 → 应当拖拽而不是翻页
    scrollbar.onVBarPointerDown(pointerDownOn(core.vBarEl.value, { clientY: 50 }))
    expect(scrollBy).not.toHaveBeenCalled()
    expect(bars.thumbDragging.value).toBe('vertical')
    clock.dispose()
    dispose()
  })

  it('拖拽目标越界时钳制到边界', () => {
    const clock = installRafClock()
    const { core, scrollbar, dispose } = makeScrollbar()
    core.extentHeight.value = 1000
    core.viewportHeight.value = 200
    core.setElement('vBarEl', makeVBar())
    core.setElement('vThumbEl', makeVThumb())

    scrollbar.onVBarPointerDown(pointerDownOn(core.vThumbEl.value, { clientY: 40 }))
    // 拖到 track 底部（ratio=1）→ offset=800
    scrollbar.onBarPointerMove({ pointerId: 1, clientY: 200 } as unknown as PointerEvent)
    expect(core.offsetY.value).toBe(800)
    // 继续越界拖拽仍钳在 800
    scrollbar.onBarPointerMove({ pointerId: 1, clientY: 300 } as unknown as PointerEvent)
    expect(core.offsetY.value).toBe(800)
    clock.dispose()
    dispose()
  })

  it('外层缩放两倍时按屏幕上的可拖动距离换算，移除滚动条可中断拖动', async () => {
    const { core, bars, scrollbar, dispose } = makeScrollbar()
    core.extentHeight.value = 1000
    core.viewportHeight.value = 200
    core.setElement('vBarEl', makeRectElement({ height: 400 }, { clientHeight: 200 }))
    core.setElement(
      'vThumbEl',
      makeRectElement(
        { top: 24, height: 80 },
        {
          offsetTop: TRAVEL_INSET,
          offsetHeight: 40,
        },
      ),
    )
    await nextTick()
    scrollbar.onVBarPointerDown(pointerDownOn(core.vThumbEl.value, { clientY: 64 }))
    scrollbar.onBarPointerMove(pointerDownOn(core.vBarEl.value, { clientY: 200 }))
    expect(core.offsetY.value).toBe(400)
    core.setElement('vBarEl', null)
    await nextTick()
    expect(bars.thumbDragging.value).toBe(false)
    expect(core.interactionState.value).toBe('idle')
    dispose()
  })
})

const stepDownOn = (pointerId = 1): PointerEvent => {
  const button = makeRectElement(
    { top: 188, width: 12, height: 12 },
    { setPointerCapture: vi.fn() },
  )
  return {
    ...pointerDownOn(button, { pointerId, clientY: 194 }),
    currentTarget: button,
    stopPropagation: vi.fn(),
  } as unknown as PointerEvent
}

const makeVertical = (options?: Parameters<typeof makeEngine>[0]) => {
  const result = makeScrollbar(options)
  result.core.extentHeight.value = 2000
  result.core.viewportHeight.value = 200
  result.core.setElement('vBarEl', makeVBar())
  result.core.setElement('vThumbEl', makeVThumb())
  return result
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useScrollbarInput · 轨道翻页', () => {
  it('按下拇指下方翻一整页，500ms 后开始连翻，滑块到达按住的位置后停止', () => {
    vi.useFakeTimers()
    const { core, animation, scrollbar, dispose } = makeVertical()
    scrollbar.onVBarPointerDown(pointerDownOn(core.vBarEl.value, { clientY: 125 }))
    expect(animation.getScrollTarget().y).toBe(200)
    vi.advanceTimersByTime(499)
    expect(animation.getScrollTarget().y).toBe(200)
    vi.advanceTimersByTime(1)
    expect(animation.getScrollTarget().y).toBe(400)
    vi.advanceTimersByTime(50)
    expect(animation.getScrollTarget().y).toBe(600)
    core.setElement('vThumbEl', makeVThumb(100))
    vi.advanceTimersByTime(150)
    expect(animation.getScrollTarget().y).toBe(600)
    dispose()
  })

  it('按下滑块上方翻上一页，取消捕获不再翻页', () => {
    vi.useFakeTimers()
    const { core, animation, scrollbar, dispose } = makeVertical()
    core.offsetY.value = 600
    core.setElement('vThumbEl', makeVThumb(100))
    const down = pointerDownOn(core.vBarEl.value, { clientY: 25 })
    scrollbar.onVBarPointerDown(down)
    scrollbar.onBarPointerUp(down)
    vi.advanceTimersByTime(900)
    expect(animation.getScrollTarget().y).toBe(400)
    dispose()
  })

  it('拖动期间跳过吸附，抬起交给公共滚动 API', () => {
    const { core, api, animation, scrollbar, dispose } = makeVertical({
      props: { verticalSnapPoints: [0, 800, 1200] },
    })
    const scrollTo = vi.spyOn(api, 'scrollTo')
    scrollbar.onVBarPointerDown(pointerDownOn(core.vThumbEl.value, { clientY: 32 }))
    scrollbar.onBarPointerMove(pointerDownOn(core.vThumbEl.value, { clientY: 100 }))
    expect(scrollTo).not.toHaveBeenCalled()
    expect(core.offsetY.value).toBe(900)
    scrollbar.onBarPointerUp(new PointerEvent('pointerup', { pointerId: 1 }))
    expect(scrollTo).toHaveBeenCalledWith(0, 800, { snapPointsMode: 'ignore' })
    expect(animation.getScrollTarget().y).toBe(800)
    dispose()
  })

  it('无余量和禁用轴都拒绝拖动、翻页、步进', () => {
    for (const disabled of [false, true]) {
      const { core, bars, animation, scrollbar, dispose } = makeVertical({
        props: {
          verticalScrollMode: disabled ? 'disabled' : 'enabled',
          verticalScrollBarVisibility: 'visible',
        },
      })
      if (!disabled) {
        core.extentHeight.value = 100
      }
      scrollbar.onVBarPointerDown(pointerDownOn(core.vBarEl.value, { clientY: 100 }))
      scrollbar.onVBarPointerDown(pointerDownOn(core.vThumbEl.value, { clientY: 30 }))
      scrollbar.onStepPointerDown('vertical', 1, stepDownOn())
      expect(bars.thumbDragging.value).toBe(false)
      expect(animation.getScrollTarget().y).toBe(0)
      expect(core.interactionState.value).toBe('idle')
      dispose()
    }
  })
})

describe('useScrollbarInput · 轨道两端步进按钮', () => {
  it('单击按视口的 1/8 步进，阻断冒泡与默认行为', () => {
    const clock = installRafClock()
    const { core, bars, animation, scrollbar, dispose } = makeVertical()
    const down = stepDownOn()
    scrollbar.onStepPointerDown('vertical', 1, down)
    expect(down.preventDefault).toHaveBeenCalled()
    expect(down.stopPropagation).toHaveBeenCalled()
    expect(core.interactionState.value).toBe('animation')
    expect(bars.showBars).toHaveBeenCalledWith(true)
    expect(animation.getScrollTarget().y).toBe(25)
    scrollbar.onBarPointerUp(down)
    clock.run(1000)
    expect(core.offsetY.value).toBe(25)
    clock.dispose()
    dispose()
  })

  it('第 500ms 已产生第二步，随后每 50ms 重复，抬起立即停止', () => {
    vi.useFakeTimers()
    const { animation, scrollbar, dispose } = makeVertical()
    const down = stepDownOn()
    scrollbar.onStepPointerDown('vertical', 1, down)
    vi.advanceTimersByTime(499)
    expect(animation.getScrollTarget().y).toBe(25)
    vi.advanceTimersByTime(1)
    expect(animation.getScrollTarget().y).toBe(50)
    vi.advanceTimersByTime(50)
    expect(animation.getScrollTarget().y).toBe(75)
    vi.advanceTimersByTime(150)
    expect(animation.getScrollTarget().y).toBe(150)
    scrollbar.onBarPointerUp(down)
    vi.advanceTimersByTime(250)
    expect(animation.getScrollTarget().y).toBe(150)
    dispose()
  })

  it('离散滚动刚启动时反向按下步进按钮，按实际位置接管', () => {
    const clock = installRafClock()
    const { core, animation, scrollbar, dispose } = makeVertical()
    animation.animateScrollTo(0, 1000, core.nextId())
    scrollbar.stepOnce('vertical', -1)
    expect(animation.getScrollTarget().y).toBe(0)
    animation.animateScrollTo(0, 1000, core.nextId())
    clock.step(64)
    const from = core.offsetY.value
    scrollbar.stepOnce('vertical', -1)
    expect(animation.getScrollTarget().y).toBe(from - 25)
    clock.dispose()
    dispose()
  })

  it('移出按钮后即使仍在轨道内也停止重复', () => {
    vi.useFakeTimers()
    const { animation, scrollbar, dispose } = makeVertical()
    scrollbar.onStepPointerDown('vertical', 1, stepDownOn())
    scrollbar.onBarPointerMove(pointerDownOn(undefined, { clientY: 180 }))
    vi.advanceTimersByTime(800)
    expect(animation.getScrollTarget().y).toBe(25)
    dispose()
  })

  it('连击在目标上累加，步进至少 1 且不会超出边界', () => {
    const { core, animation, scrollbar, dispose } = makeVertical()
    core.extentHeight.value = 233
    scrollbar.stepOnce('vertical', 1)
    expect(animation.getScrollTarget().y).toBe(25)
    scrollbar.stepOnce('vertical', 1)
    expect(animation.getScrollTarget().y).toBe(33)
    core.offsetY.value = 33
    core.viewportHeight.value = 4
    scrollbar.stepOnce('vertical', -1)
    expect(animation.getScrollTarget().y).toBe(32)
    dispose()
  })

  it('减少动效时直接应用本轴吸附值，步进和翻页都能离开大间距吸附点', () => {
    const { core, api, animation, scrollbar, dispose } = makeVertical({
      props: { horizontalSnapPoints: [0, 100], verticalSnapPoints: [0, 600, 1200] },
    })
    core.viewportWidth.value = 200
    core.extentWidth.value = 400
    core.offsetX.value = 35
    vi.spyOn(animation, 'resolveAnimationMode').mockReturnValue('disabled')
    const scrollTo = vi.spyOn(api, 'scrollTo')
    scrollbar.stepOnce('vertical', 1)
    expect(scrollTo).toHaveBeenCalledWith(35, 600, { snapPointsMode: 'ignore' })
    expect(core.offsetY.value).toBe(600)
    const event = pointerDownOn(core.vBarEl.value, { clientY: 125 })
    scrollbar.onVBarPointerDown(event)
    scrollbar.onBarPointerUp(event)
    expect(core.offsetY.value).toBe(1200)
    scrollbar.stepOnce('vertical', -1)
    expect(core.offsetY.value).toBe(600)
    expect(core.offsetX.value).toBe(35)
    expect(core.interactionState.value).toBe('idle')
    dispose()
  })

  it('RTL 的左箭头使逻辑偏移增加，向左拖拽方向一致', () => {
    const { core, animation, scrollbar, dispose } = makeScrollbar()
    vi.spyOn(core, 'isRtl').mockReturnValue(true)
    core.viewportWidth.value = 200
    core.extentWidth.value = 1000
    const bar = makeRectElement({ width: 200, height: 12 })
    const thumb = makeRectElement(
      { left: 148, width: 40, height: 6 },
      {
        offsetLeft: TRAVEL_INSET,
        offsetWidth: 40,
      },
    )
    core.setElement('hBarEl', bar)
    core.setElement('hThumbEl', thumb)
    scrollbar.stepOnce('horizontal', -1)
    expect(animation.getScrollTarget().x).toBe(25)
    scrollbar.onHBarPointerDown({ ...pointerDownOn(thumb), clientX: 168 } as PointerEvent)
    scrollbar.onBarPointerMove({ ...pointerDownOn(bar), clientX: 100 } as PointerEvent)
    expect(core.offsetX.value).toBe(400)
    dispose()
  })
})
