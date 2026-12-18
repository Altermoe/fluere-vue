/* oxlint-disable capitalized-comments, id-length, no-magic-numbers, max-statements, no-null, prefer-destructuring, prefer-global-this, numeric-separators-style, consistent-function-scoping -- 测试代码：数值常量与简短标识符、注释为测试说明，豁免结构风格规则 */
/**
 * useBringIntoView：目标 offset 计算（元素在视口下方 / 上方 / 宽于视口）、
 * 边界钳制，以及 bring-into-view 事件可取消。
 */

import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { ScrollingBringingIntoViewEventArgs } from '../types'
import { focusPageTarget, useBringIntoView } from '../use-bring-into-view'
import { installRafClock, makeEngine, makeRectElement } from './helpers'

const makeBiv = () => {
  const { core, animation, inertia, api, dispose } = makeEngine()
  const biv = useBringIntoView(core, animation)
  return { core, animation, inertia, api, biv, dispose }
}

const setViewport = (core: { setElement: (name: 'viewportEl', el: unknown) => void }): void => {
  core.setElement('viewportEl', makeRectElement({ left: 0, top: 0, width: 300, height: 200 }))
}

describe('useBringIntoView', () => {
  it('元素在视口下方时滚动到恰好可见', () => {
    const clock = installRafClock()
    const { core, biv, dispose } = makeBiv()
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    setViewport(core)

    const element = makeRectElement({ left: 100, top: 500, width: 100, height: 50 })
    const id = biv.bringIntoView(element as never)

    expect(core.events.bringIntoView).toHaveBeenCalledWith({
      targetHorizontalOffset: 0,
      targetVerticalOffset: 350, // 底部对齐视口底部
      correlationId: id,
      cancel: false,
    })
    clock.run(2000)
    expect(core.offsetY.value).toBe(350)
    clock.dispose()
    dispose()
  })

  it('元素在视口上方时滚动回顶部对齐', () => {
    const clock = installRafClock()
    const { core, biv, dispose } = makeBiv()
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    core.offsetY.value = 500
    setViewport(core)

    const element = makeRectElement({ left: 100, top: -300, width: 100, height: 50 })
    const id = biv.bringIntoView(element as never)
    expect(core.events.bringIntoView).toHaveBeenCalledWith({
      targetHorizontalOffset: 0,
      targetVerticalOffset: 200, // 元素内容坐标 200 → 对齐视口顶部
      correlationId: id,
      cancel: false,
    })
    clock.run(2000)
    expect(core.offsetY.value).toBe(200)
    clock.dispose()
    dispose()
  })

  it('元素宽于视口时对齐左缘到 margin', () => {
    const { core, biv, dispose } = makeBiv()
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    setViewport(core)

    const element = makeRectElement({ left: 100, top: 0, width: 800, height: 20 })
    const id = biv.bringIntoView(element as never, { margin: 20 })
    const args = core.events.bringIntoView.mock.calls[0]![0]
    expect(args.targetHorizontalOffset).toBe(80) // 左缘对齐 margin=20：100 - 20
    expect(args.cancel).toBe(false)
    expect(args.correlationId).toBe(id)
    dispose()
  })

  it('目标越界时钳制到 maxOffset', () => {
    const { core, biv, dispose } = makeBiv()
    core.extentHeight.value = 500
    core.viewportHeight.value = 200 // maxOffsetY = 300
    core.viewportWidth.value = 300
    core.extentWidth.value = 500
    setViewport(core)

    const element = makeRectElement({ left: 0, top: 2000, width: 50, height: 50 })
    biv.bringIntoView(element as never)
    expect(core.events.bringIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ targetVerticalOffset: 300 }),
    )
    dispose()
  })

  it('元素已在视口内（no-op）时仍停住进行中的惯性，焦点元素不会被带出视口', () => {
    const clock = installRafClock()
    const { core, biv, inertia, dispose } = makeBiv()
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    setViewport(core)

    inertia.startInertia({
      velocityX: 0,
      velocityY: 600,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: false,
    })
    clock.run(50)
    const settled = core.offsetY.value
    expect(core.interactionState.value).toBe('inertia')

    // 该元素在任意 offset 下都完全位于视口内 → 目标偏移等于当前偏移（no-op 分支）
    const visible = makeRectElement({ left: 100, top: 50, width: 100, height: 50 })
    biv.bringIntoView(visible as never)

    expect(core.interactionState.value).toBe('idle')
    expect(core.events.scrollCompleted).toHaveBeenCalledTimes(1)
    clock.run(1000)
    expect(core.offsetY.value).toBe(settled)
    clock.dispose()
    dispose()
  })

  it('bring-into-view 事件置 cancel 时跳过动画并补发 completed', () => {
    const { core, animation, biv, dispose } = makeBiv()
    core.extentHeight.value = 2000
    core.viewportHeight.value = 200
    core.viewportWidth.value = 300
    core.extentWidth.value = 2000
    setViewport(core)
    core.events.bringIntoView.mockImplementation(
      (args: { cancel: boolean; correlationId: number }) => {
        args.cancel = true
      },
    )

    const element = makeRectElement({ left: 0, top: 500, width: 50, height: 50 })
    const id = biv.bringIntoView(element as never)
    expect(core.interactionState.value).toBe('idle')
    expect(core.events.scrollCompleted).toHaveBeenCalledWith({ correlationId: id })
    expect(animation.getScrollTarget()).toEqual({ x: 0, y: 0 }) // 未启动动画
    dispose()
  })
})

/** 视口替身：只对指定元素返回 contains 命中（模拟真实 DOM 的包含关系） */
const setViewportContaining = (
  core: { setElement: (name: 'viewportEl', el: unknown) => void },
  contained: unknown,
): void => {
  core.setElement(
    'viewportEl',
    makeRectElement(
      { left: 0, top: 0, width: 300, height: 200 },
      { contains: (node: unknown) => node === contained },
    ),
  )
}

describe('useBringIntoView · 焦点跟随滚动（BringIntoViewOnFocusChange）', () => {
  it('焦点元素在视口下方时滚进视口，并留 8px 余量', () => {
    const clock = installRafClock()
    const { core, biv, dispose } = makeBiv()
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    const focused = makeRectElement({ left: 100, top: 500, width: 100, height: 50 })
    setViewportContaining(core, focused)

    biv.onFocusIn({ target: focused } as unknown as FocusEvent)

    expect(core.events.bringIntoView).toHaveBeenCalledWith({
      targetHorizontalOffset: 0,
      targetVerticalOffset: 358, // 底缘对齐 + margin：500 + 50 - 200 + 8
      correlationId: expect.any(Number),
      cancel: false,
    })
    clock.run(2000)
    expect(core.offsetY.value).toBe(358)
    clock.dispose()
    dispose()
  })

  it('焦点元素已在视口内时不产生动画，仅补发 completed', () => {
    const { core, animation, biv, dispose } = makeBiv()
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    const focused = makeRectElement({ left: 100, top: 50, width: 100, height: 50 })
    setViewportContaining(core, focused)

    biv.onFocusIn({ target: focused } as unknown as FocusEvent)

    expect(core.events.scrollCompleted).toHaveBeenCalledTimes(1)
    expect(animation.getScrollTarget()).toEqual({ x: 0, y: 0 })
    expect(core.offsetY.value).toBe(0)
    dispose()
  })

  it('焦点落在视口之外（如滚动条步进按钮）时不参与滚动', () => {
    const { core, biv, dispose } = makeBiv()
    core.extentHeight.value = 2000
    core.viewportHeight.value = 200
    setViewportContaining(core, makeRectElement({ top: 10 }))

    biv.onFocusIn({ target: makeRectElement({ top: 900 }) } as unknown as FocusEvent)

    expect(core.events.bringIntoView).not.toHaveBeenCalled()
    dispose()
  })

  it('视口尚未挂载（SSR / 未 attach）时不抛错', () => {
    const { core, biv, dispose } = makeBiv()

    expect(() =>
      biv.onFocusIn({ target: makeRectElement({ top: 900 }) } as unknown as FocusEvent),
    ).not.toThrow()
    expect(core.events.bringIntoView).not.toHaveBeenCalled()
    dispose()
  })

  it('无焦点目标（target 为 null）时静默返回', () => {
    const { core, biv, dispose } = makeBiv()
    setViewportContaining(core, null)

    expect(() => biv.onFocusIn({ target: null } as unknown as FocusEvent)).not.toThrow()
    expect(core.events.bringIntoView).not.toHaveBeenCalled()
    dispose()
  })
})

describe('useBringIntoView · 几何、事件与嵌套', () => {
  const setup = () => {
    const { core, animation, api, biv, dispose } = makeBiv()
    onTestFinished(dispose)
    core.extentWidth.value = 1200
    core.extentHeight.value = 1200
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    setViewport(core)
    return { core, animation, api, biv }
  }

  it('大元素覆盖视口时保持原位置，只有一侧露出时选移动距离最短的一端', () => {
    const { core, biv } = setup()
    core.offsetY.value = 500
    const options = { animationMode: 'disabled' } as const
    biv.bringIntoView(makeRectElement({ top: -160, height: 400 }) as never, options)
    expect(core.offsetY.value).toBe(500)
    biv.bringIntoView(makeRectElement({ top: -250, height: 400 }) as never, options)
    expect(core.offsetY.value).toBe(450)
    biv.bringIntoView(makeRectElement({ top: 80, height: 400 }) as never, options)
    expect(core.offsetY.value).toBe(530)
  })

  it('RTL 从右向左增加偏移，消除外层缩放但不重复除以自身 zoomFactor', () => {
    const { core, biv } = setup()
    core.isRtl = () => true
    core.zoomFactor.value = 1.5
    core.setElement('viewportEl', makeRectElement({ left: 100, top: 100, width: 600, height: 400 }))
    const target = makeRectElement({ left: 40, top: 500, width: 60, height: 60 })
    biv.bringIntoView(target as never, { animationMode: 'disabled' })
    expect(core.offsetX.value).toBe(30)
    expect(core.offsetY.value).toBe(30)
  })

  it('事件可改写偏移，越界值钳制，非有限值回退，减少动画时直接完成同一 ID', () => {
    const { core, animation, biv } = setup()
    const resolve = vi.spyOn(animation, 'resolveAnimationMode').mockReturnValue('disabled')
    core.events.bringIntoView.mockImplementation((args: ScrollingBringingIntoViewEventArgs) => {
      args.targetHorizontalOffset = 5000
      args.targetVerticalOffset = Number.NaN
    })
    const target = makeRectElement({ left: 0, top: 500, width: 30, height: 50 })
    const id = biv.bringIntoView(target as never)
    expect(resolve).toHaveBeenCalledWith('auto')
    expect(core.offsetX.value).toBe(900)
    expect(core.offsetY.value).toBe(350)
    expect(core.events.scrollAnimationStarting).not.toHaveBeenCalled()
    expect(core.events.scrollCompleted).toHaveBeenCalledExactlyOnceWith({ correlationId: id })
  })

  it('默认忽略吸附，显式启用时沿用程序化滚动规则', () => {
    const { core, biv } = setup()
    core.snapY = () => 400
    const target = makeRectElement({ left: 0, top: 500, width: 30, height: 50 })
    biv.bringIntoView(target as never, { animationMode: 'disabled' })
    expect(core.offsetY.value).toBe(350)
    core.offsetY.value = 0
    biv.bringIntoView(target as never, { animationMode: 'disabled', snapPointsMode: 'default' })
    expect(core.offsetY.value).toBe(400)
  })

  it('取消新请求保留正在运行的动画，并分别完成两个 ID', () => {
    const clock = installRafClock()
    onTestFinished(clock.dispose)
    const { core, animation, biv } = setup()
    const first = biv.bringIntoView(makeRectElement({ top: 500, height: 50 }) as never)
    core.events.bringIntoView.mockImplementation((args: ScrollingBringingIntoViewEventArgs) => {
      args.cancel = true
    })
    const second = biv.bringIntoView(makeRectElement({ top: 900, height: 50 }) as never)
    expect(animation.getScrollTarget().y).toBe(350)
    expect(core.events.scrollCompleted).toHaveBeenCalledExactlyOnceWith({ correlationId: second })
    clock.run(2000)
    expect(core.offsetY.value).toBe(350)
    expect(core.events.scrollCompleted).toHaveBeenLastCalledWith({ correlationId: first })
  })

  it('手柄翻页后的移焦不打断本层动画，向外层传递最终可见区域', () => {
    const clock = installRafClock()
    onTestFinished(clock.dispose)
    const inner = setup()
    const outer = setup()
    const element = makeRectElement({ left: 20, top: 350, width: 20, height: 20 })
    const event = { target: element } as unknown as FocusEvent
    element.focus = () => {
      inner.biv.onFocusIn(event)
      outer.biv.onFocusIn(event)
    }
    setViewportContaining(inner.core, element)
    setViewportContaining(outer.core, element)
    inner.api.scrollTo(0, 200)
    focusPageTarget(inner.core, element as never)
    expect(inner.core.events.bringIntoView).not.toHaveBeenCalled()
    clock.run(2000)
    expect(inner.core.offsetY.value).toBe(200)
    expect(outer.core.offsetY.value).toBe(0)
  })

  it('嵌套焦点事件向外投影内层动画终点，外层不按旧坐标重复滚动', () => {
    const clock = installRafClock()
    onTestFinished(clock.dispose)
    const inner = setup()
    const outer = setup()
    const focused = makeRectElement({ left: 20, top: 500, width: 20, height: 20 })
    setViewportContaining(inner.core, focused)
    setViewportContaining(outer.core, focused)
    const event = { target: focused } as unknown as FocusEvent
    inner.biv.onFocusIn(event)
    outer.biv.onFocusIn(event)
    expect(inner.animation.getScrollTarget().y).toBe(328)
    expect(outer.core.events.scrollAnimationStarting).not.toHaveBeenCalled()
    clock.run(2000)
    expect(inner.core.offsetY.value).toBe(328)
    expect(outer.core.offsetY.value).toBe(0)
  })
})
