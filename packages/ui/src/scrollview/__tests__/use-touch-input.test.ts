/* oxlint-disable capitalized-comments, id-length, no-magic-numbers, max-statements, prefer-global-this, consistent-function-scoping, max-params -- 测试代码：数值常量与简短标识符、注释为测试说明，豁免结构风格规则 */
/**
 * useTouchInput（原生触摸适配层）：
 *  - 单指平移方向正确（内容跟随手指）与速度阈值下的惯性衔接
 *  - `touchmove` 调用 preventDefault（关键回归：独占手势，阻止原生滚动 / 手势接管）
 *  - 起点落在滚动条内的触摸不纳入本层（不启动平移、不 preventDefault）
 *  - ignoredInputKinds 命中 touch 时不响应
 *  - 双指捏合随两指中点移动缩放
 */

import { describe, expect, it, vi } from 'vitest'
import { useAnimation } from '../use-animation'
import { useInertia } from '../use-inertia'
import { usePanGesture } from '../use-pan-gesture'
import { useTouchInput } from '../use-touch-input'
import { installRafClock, makeBars, makeCore, makeRectElement, mountSetup } from './helpers'

/** 单点触摸载荷（identifier 即引擎里的手势 id） */
const madeTouch = (id: number, x: number, y: number): Touch =>
  ({ identifier: id, clientX: x, clientY: y }) as unknown as Touch

/** 合成触摸事件（最小字段）；target 决定是否命中滚动条 */
const touchEvent = (touches: Touch[], target: EventTarget = document.body): TouchEvent =>
  ({
    target,
    cancelable: true,
    changedTouches: touches,
    preventDefault: vi.fn(),
  }) as unknown as TouchEvent

const mountTouch = (props: Record<string, unknown> = {}) =>
  mountSetup(() => {
    const core = makeCore({ props: props as never })
    const bars = makeBars()
    const animation = useAnimation(core, bars)
    const inertia = useInertia(core, animation)
    const gesture = usePanGesture(core, bars, animation, inertia)
    const touch = useTouchInput(core, gesture)
    return { core, bars, gesture, touch }
  })

describe('useTouchInput · 单指平移', () => {
  it('内容跟随手指：向下滑 offset 减小（内容下移），向上滑恢复；touchmove 独占手势', () => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch()
    const { core, touch } = result
    core.extentHeight.value = 1000
    core.viewportHeight.value = 300
    core.offsetY.value = 100
    core.setElement('viewportEl', makeRectElement({ width: 300, height: 300 }))

    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)]))
    const move = touchEvent([madeTouch(1, 50, 140)]) // 下移 40
    touch.onTouchMove(move)
    expect(core.offsetY.value).toBe(60)
    expect(move.preventDefault).toHaveBeenCalled()

    touch.onTouchMove(touchEvent([madeTouch(1, 50, 100)])) // 上移 40
    expect(core.offsetY.value).toBe(100)
    clock.dispose()
    unmount()
  })

  it('低速松手不进入惯性，高速松手进入惯性', () => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch()
    const { core, touch } = result
    core.extentHeight.value = 2000
    core.viewportHeight.value = 300
    core.offsetY.value = 200
    core.setElement('viewportEl', makeRectElement({ width: 300, height: 300 }))

    // 低速：40px / 400ms → 100px/s < 阈值
    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)]))
    clock.step(400)
    touch.onTouchMove(touchEvent([madeTouch(1, 50, 140)]))
    touch.onTouchEnd(touchEvent([madeTouch(1, 50, 140)]))
    expect(core.interactionState.value).toBe('idle')

    // 高速：40px / 20ms → 2000px/s > 阈值
    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)]))
    clock.step(20)
    touch.onTouchMove(touchEvent([madeTouch(1, 50, 140)]))
    touch.onTouchEnd(touchEvent([madeTouch(1, 50, 140)]))
    expect(core.interactionState.value).toBe('inertia')
    clock.dispose()
    unmount()
  })

  it('触摸平移中滚动条显示', () => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch()
    const { core, bars, touch } = result
    core.extentHeight.value = 1000
    core.viewportHeight.value = 300
    core.setElement('viewportEl', makeRectElement({ width: 300, height: 300 }))
    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)]))
    expect(bars.panningActive.value).toBe(true)
    expect(bars.showBars).toHaveBeenCalled()
    clock.dispose()
    unmount()
  })

  it('!touchcancel 与 touchend 一致收尾（不再平移）', () => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch()
    const { core, touch } = result
    core.extentHeight.value = 1000
    core.viewportHeight.value = 300
    core.setElement('viewportEl', makeRectElement({ width: 300, height: 300 }))

    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)]))
    touch.onTouchMove(touchEvent([madeTouch(1, 50, 140)]))
    const before = core.offsetY.value
    touch.onTouchCancel(touchEvent([madeTouch(1, 50, 140)]))
    touch.onTouchMove(touchEvent([madeTouch(1, 50, 180)]))
    expect(core.offsetY.value).toBe(before)
    clock.dispose()
    unmount()
  })
})

describe('useTouchInput · 守卫', () => {
  it.each(['horizontal', 'vertical'])('原生 %s 滚动区保留本轴，交叉轴仍可平移外层', (axis) => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch()
    const { core, touch } = result
    const horizontal = axis === 'horizontal'
    core.extentHeight.value = horizontal ? 1000 : 200
    core.extentWidth.value = horizontal ? 200 : 1000
    core.viewportWidth.value = 200
    core.viewportHeight.value = 200
    const block = document.createElement('pre')
    block.style.overflowX = horizontal ? 'auto' : 'hidden'
    block.style.overflowY = horizontal ? 'hidden' : 'auto'
    Object.defineProperties(block, {
      scrollWidth: { value: horizontal ? 800 : 200 },
      scrollHeight: { value: horizontal ? 200 : 800 },
      clientWidth: { value: 200 },
      clientHeight: { value: 200 },
    })
    const start = touchEvent([madeTouch(1, 100, 100)], block)
    touch.onTouchStart(start)
    expect(core.interactionState.value).toBe('idle')
    const native = touchEvent([madeTouch(1, horizontal ? 40 : 97, horizontal ? 97 : 40)], block)
    touch.onTouchMove(native)
    expect(native.preventDefault).not.toHaveBeenCalled()
    expect(core.interactionState.value).toBe('idle')
    touch.onTouchEnd(native)

    touch.onTouchStart(touchEvent([madeTouch(2, 100, 100)], block))
    clock.step(500)
    const cross = touchEvent([madeTouch(2, horizontal ? 97 : 40, horizontal ? 40 : 97)], block)
    touch.onTouchMove(cross)
    expect(cross.preventDefault).toHaveBeenCalled()
    expect(core.offsetY.value).toBe(horizontal ? 60 : 0)
    expect(core.offsetX.value).toBe(horizontal ? 0 : 60)
    touch.onTouchEnd(cross)
    expect(core.interactionState.value).toBe('idle')
    unmount()
    clock.dispose()
  })

  it('起点落在滚动条内：既不启动平移，也不 preventDefault', () => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch()
    const { core, touch } = result
    core.extentHeight.value = 1000
    core.viewportHeight.value = 300
    core.offsetY.value = 100
    core.setElement('viewportEl', makeRectElement({ width: 300, height: 300 }))

    const bar = document.createElement('div')
    bar.className = 'fui-scrollview__scrollbar'
    const thumb = document.createElement('span')
    bar.appendChild(thumb)

    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)], thumb))
    const move = touchEvent([madeTouch(1, 50, 160)], thumb)
    touch.onTouchMove(move)
    expect(core.offsetY.value).toBe(100)
    expect(move.preventDefault).not.toHaveBeenCalled()
    clock.dispose()
    unmount()
  })

  it('ignoredInputKinds 命中 touch 时整段不响应', () => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch({ ignoredInputKinds: ['touch'] })
    const { core, touch } = result
    core.extentHeight.value = 1000
    core.viewportHeight.value = 300
    core.offsetY.value = 100
    core.setElement('viewportEl', makeRectElement({ width: 300, height: 300 }))

    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)]))
    const move = touchEvent([madeTouch(1, 50, 160)])
    touch.onTouchMove(move)
    expect(core.offsetY.value).toBe(100)
    expect(move.preventDefault).not.toHaveBeenCalled()
    clock.dispose()
    unmount()
  })
})

describe('useTouchInput · 双指捏合', () => {
  it('随两指中点移动缩放，抬指后结束', () => {
    const clock = installRafClock()
    const { result, unmount } = mountTouch({ zoomMode: 'enabled' })
    const { core, touch } = result
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    core.setElement('viewportEl', makeRectElement({ width: 300, height: 200 }))

    touch.onTouchStart(touchEvent([madeTouch(1, 50, 50)]))
    touch.onTouchStart(touchEvent([madeTouch(2, 100, 60)])) // 两指成立 → 开始捏合
    const cx = 75
    const cy = 55

    touch.onTouchMove(touchEvent([madeTouch(2, 150, 70)])) // 距离翻倍 → zoom 2
    expect(core.zoomFactor.value).toBeCloseTo(2, 5)
    // 首帧中点 (75,55) 处的内容随两指移动到新中点 (100,60)
    const pX = (core.offsetX.value + 100) / core.zoomFactor.value
    const pY = (core.offsetY.value + 60) / core.zoomFactor.value
    expect(pX).toBeCloseTo(cx, 5)
    expect(pY).toBeCloseTo(cy, 5)

    touch.onTouchEnd(touchEvent([madeTouch(1, 50, 50)])) // 只剩一指 → 结束捏合
    expect(core.interactionState.value).toBe('idle')
    clock.dispose()
    unmount()
  })
})

/** 同一事件按 DOM 冒泡顺序先后交给两层，模拟 presenter 内有嵌套视图。 */
const nestedTouch = (
  childProps: Record<string, unknown> = {},
  parentProps: Record<string, unknown> = {},
) => {
  const outer = mountTouch(parentProps)
  const inner = mountTouch(childProps)
  const root = document.createElement('div')
  const nested = document.createElement('div')
  root.append(nested)
  const bind = (node: HTMLElement, level: ReturnType<typeof mountTouch>) => {
    const { core, touch } = level.result
    core.setElement('rootEl', node)
    core.setElement('viewportEl', node)
    core.viewportHeight.value = 200
    core.extentHeight.value = 1000
    node.addEventListener('touchstart', touch.onTouchStart)
    node.addEventListener('touchmove', touch.onTouchMove)
    node.addEventListener('touchend', touch.onTouchEnd)
  }
  bind(root, outer)
  bind(nested, inner)
  const dispatch = (type: string, ...points: Touch[]) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'changedTouches', { value: points })
    nested.dispatchEvent(event)
    return event
  }
  return {
    dispatch,
    inner: inner.result.core,
    outer: outer.result.core,
    dispose: () => {
      inner.unmount()
      outer.unmount()
    },
  }
}

describe('触摸链', () => {
  it.each([
    ['auto', 30],
    ['always', 30],
    ['never', 0],
  ] as const)('%s 起点只有一层接管，边界只转交剩余位移', (verticalScrollChainMode, expected) => {
    const clock = installRafClock()
    const { dispatch, inner, outer, dispose } = nestedTouch({ verticalScrollChainMode })
    inner.offsetY.value = 750
    dispatch('touchstart', madeTouch(1, 100, 160))
    clock.step(400)
    expect(dispatch('touchmove', madeTouch(1, 100, 120)).defaultPrevented).toBe(true)
    expect(inner.offsetY.value).toBe(790)
    expect(outer.offsetY.value).toBe(0)
    expect(outer.interactionState.value).toBe('idle')
    clock.step(400)
    dispatch('touchmove', madeTouch(1, 100, 80))
    expect(inner.offsetY.value).toBe(800)
    expect(outer.offsetY.value).toBe(expected)
    dispatch('touchend', madeTouch(1, 100, 80))
    expect(inner.interactionState.value).toBe('idle')
    expect(outer.interactionState.value).toBe('idle')
    dispose()
    clock.dispose()
  })

  it('内层禁用滚动时外层可接管，外层忽略触控时不接受剩余量', () => {
    const off = nestedTouch({ verticalScrollMode: 'disabled' })
    off.dispatch('touchstart', madeTouch(1, 100, 160))
    off.dispatch('touchmove', madeTouch(1, 100, 120))
    expect(off.inner.interactionState.value).toBe('idle')
    expect(off.outer.offsetY.value).toBe(40)
    off.dispose()
    const ignored = nestedTouch({}, { ignoredInputKinds: 'touch' })
    ignored.inner.offsetY.value = 800
    ignored.dispatch('touchstart', madeTouch(1, 100, 160))
    ignored.dispatch('touchmove', madeTouch(1, 100, 120))
    expect(ignored.outer.offsetY.value).toBe(0)
    ignored.dispose()
  })

  it.each([
    ['auto', 1.5],
    ['always', 1.5],
    ['never', 1],
  ] as const)('zoomChainMode=%s，双指同帧移动只按一次距离比结算', (zoomChainMode, expected) => {
    const { dispatch, inner, outer, dispose } = nestedTouch(
      { zoomMode: 'enabled', maxZoomFactor: 2, zoomChainMode },
      { zoomMode: 'enabled' },
    )
    dispatch('touchstart', madeTouch(1, 40, 80), madeTouch(2, 60, 80))
    dispatch('touchmove', madeTouch(1, 20, 80), madeTouch(2, 80, 80))
    expect(inner.zoomFactor.value).toBe(2)
    expect(outer.zoomFactor.value).toBe(expected)
    expect(inner.offsetY.value).toBe(80)
    expect(outer.offsetY.value).toBe((expected - 1) * 80)
    dispatch('touchend', madeTouch(1, 20, 80))
    dispatch('touchmove', madeTouch(2, 80, 60))
    expect(inner.offsetY.value).toBe(100)
    dispose()
  })
  it('原生滚动区不接管，平移停止后再吸附', () => {
    const clock = installRafClock()
    const {
      result: { core, touch },
      unmount,
    } = mountTouch({ verticalSnapPoints: [0, 100] })
    core.extentHeight.value = 900
    core.viewportHeight.value = 200
    const child = document.createElement('div')
    child.style.overflowY = 'auto'
    Object.defineProperties(child, { scrollHeight: { value: 500 }, clientHeight: { value: 200 } })
    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)], child))
    expect(core.interactionState.value).toBe('idle')
    touch.onTouchStart(touchEvent([madeTouch(1, 50, 100)]))
    clock.step(500)
    touch.onTouchMove(touchEvent([madeTouch(1, 50, 35)]))
    expect(core.offsetY.value).toBe(65)
    touch.onTouchEnd(touchEvent([madeTouch(1, 50, 35)]))
    clock.run(2000)
    expect(core.offsetY.value).toBe(100)
    unmount()
    clock.dispose()
  })
})

it('停下后再抬手不沿旧速度滑行，捏合结束按中点吸附倍率', () => {
  const clock = installRafClock()
  const {
    result: { core, touch },
    unmount,
  } = mountTouch({ zoomMode: 'enabled', zoomSnapPoints: [1, 1.5] })
  core.extentHeight.value = 1000
  core.viewportHeight.value = 200
  core.setElement('viewportEl', makeRectElement({ width: 200, height: 200 }))
  touch.onTouchStart(touchEvent([madeTouch(1, 50, 120)]))
  clock.step(10)
  touch.onTouchMove(touchEvent([madeTouch(1, 50, 80)]))
  clock.step(500)
  touch.onTouchEnd(touchEvent([madeTouch(1, 50, 80)]))
  expect(core.interactionState.value).toBe('idle')
  expect(core.offsetY.value).toBe(40)
  touch.onTouchStart(touchEvent([madeTouch(1, 50, 80), madeTouch(2, 150, 80)]))
  touch.onTouchMove(touchEvent([madeTouch(1, 30, 80), madeTouch(2, 170, 80)]))
  expect(core.zoomFactor.value).toBeCloseTo(1.4)
  touch.onTouchEnd(touchEvent([madeTouch(2, 170, 80)]))
  clock.run(2000)
  expect(core.zoomFactor.value).toBeCloseTo(1.5)
  expect(core.offsetY.value).toBeCloseTo((40 + 80) * 1.5 - 80)
  unmount()
  clock.dispose()
})
