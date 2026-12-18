/* oxlint-disable capitalized-comments, id-length, no-magic-numbers, max-statements, no-null, prefer-destructuring, prefer-global-this, numeric-separators-style, consistent-function-scoping -- 测试代码：数值常量与简短标识符、注释为测试说明，豁免结构风格规则 */
/**
 * useAnchor：锚点元素选择，以及内容变化后维持锚点元素在视口内的位置不变。
 */

import { describe, expect, it, vi } from 'vitest'
import { nextTick, toRaw } from 'vue'
import { useAnchor } from '../use-anchor'
import { makeCore, makeRectElement } from './helpers'

const makeAnchor = (props: Record<string, unknown> = {}) => {
  const core = makeCore({
    props: { verticalAnchorRatio: 0.5, ...props } as never,
  })
  const anchor = useAnchor(core)
  return { core, anchor }
}

const makeViewport = (): Record<string, unknown> =>
  makeRectElement({ left: 0, top: 0, width: 300, height: 200 })

describe('useAnchor', () => {
  it('从候选集中选择最接近锚点比例的锚点元素', () => {
    const { core, anchor } = makeAnchor()
    core.setElement('viewportEl', makeViewport())
    const near = makeRectElement({ left: 0, top: 95, width: 100, height: 10 }) // 中心 100
    const far = makeRectElement({ left: 0, top: 300, width: 100, height: 10 })
    anchor.registerAnchorCandidate(near as never)
    anchor.registerAnchorCandidate(far as never)
    anchor.selectAnchor()
    // currentAnchor 为 ref 深响应代理，需 toRaw 还原原始引用
    expect(toRaw(core.currentAnchor.value)).toBe(near)
  })

  it('内容变化后 reAnchor 保持锚点元素的屏幕位置不变', () => {
    const { core, anchor } = makeAnchor()
    core.setElement('viewportEl', makeViewport())
    core.extentHeight.value = 2000
    core.viewportHeight.value = 200
    const candidate = makeRectElement(
      { left: 0, top: 100, width: 100, height: 10 },
      {
        isConnected: true,
      },
    )
    anchor.registerAnchorCandidate(candidate as never)
    anchor.selectAnchor()
    // selectAnchor 记录锚点屏幕位置 = 100

    // 内容变化：元素下沉到 300
    Object.defineProperty(candidate, 'getBoundingClientRect', {
      value: () =>
        makeRectElement({ left: 0, top: 300, width: 100, height: 10 }).getBoundingClientRect(),
    })
    const viewChanged = vi.spyOn(core.events, 'viewChanged')
    anchor.reAnchor()
    expect(core.offsetY.value).toBe(200) // 300 - 100（维持屏幕位置 100）
    expect(viewChanged).toHaveBeenCalled()
  })

  it('reAnchor 的目标越界时钳制', () => {
    const { core, anchor } = makeAnchor()
    core.setElement('viewportEl', makeViewport())
    core.extentHeight.value = 250
    core.viewportHeight.value = 200 // maxOffsetY = 50
    const candidate = makeRectElement(
      { left: 0, top: 100, width: 100, height: 10 },
      {
        isConnected: true,
      },
    )
    anchor.registerAnchorCandidate(candidate as never)
    anchor.selectAnchor()
    // 元素下沉到 500 → 目标 offset = 500-100 = 400 → 钳到 50
    Object.defineProperty(candidate, 'getBoundingClientRect', {
      value: () =>
        makeRectElement({ left: 0, top: 500, width: 100, height: 10 }).getBoundingClientRect(),
    })
    anchor.reAnchor()
    expect(core.offsetY.value).toBe(50)
  })

  it('anchorEnabled 仅在任一轴向比例非 NaN 时为真', () => {
    const disabled = makeAnchor() // verticalAnchorRatio = 0.5 → 启用
    expect(disabled.anchor.anchorEnabled()).toBe(true)
    const none = makeAnchor({ verticalAnchorRatio: Number.NaN, horizontalAnchorRatio: Number.NaN })
    expect(none.anchor.anchorEnabled()).toBe(false)
  })

  it('unregisterAnchorCandidate 移除候选，重新选择后清空锚点', () => {
    const { core, anchor } = makeAnchor()
    core.setElement('viewportEl', makeViewport())
    const el = makeRectElement({ left: 0, top: 100, width: 100, height: 10 })
    anchor.registerAnchorCandidate(el as never)
    anchor.selectAnchor()
    expect(toRaw(core.currentAnchor.value)).toBe(el)
    anchor.unregisterAnchorCandidate(el as never)
    anchor.selectAnchor()
    expect(core.currentAnchor.value).toBeUndefined()
  })

  it('只比较与视口相交的有效内容后代，距离按两端平方和计算，平局时取最后一个', () => {
    const { core, anchor } = makeAnchor()
    core.setElement('viewportEl', makeViewport())
    // 两个窄条的中心虽离锚点较远，两端平方和仍小于铺满整个视口的元素。
    const large = makeRectElement({ top: 0, width: 100, height: 200 })
    const first = makeRectElement({ top: 110, width: 100, height: 10 })
    const last = makeRectElement({ top: 80, width: 100, height: 10 })
    const outside = makeRectElement({ left: 310, top: 95, width: 100, height: 10 })
    const foreign = makeRectElement({ top: 95, width: 100, height: 10 })
    core.setElement(
      'contentEl',
      makeRectElement(
        {},
        {
          querySelectorAll: () => [],
          contains: (element: unknown) => element !== foreign,
        },
      ),
    )
    for (const el of [large, first, last, outside, foreign, makeRectElement({ top: 100 })]) {
      anchor.registerAnchorCandidate(el as never)
    }
    anchor.selectAnchor()
    expect(toRaw(core.currentAnchor.value)).toBe(last)
  })

  it('允许回调显式指定内容中的锚点，元素注销后立即移除引用', () => {
    const { core, anchor } = makeAnchor()
    core.setElement('viewportEl', makeViewport())
    const item = makeRectElement({ top: 250, width: 100, height: 40 })
    core.events.anchorRequested.mockImplementationOnce((args) => {
      args.anchorElement = item
    })
    anchor.selectAnchor()
    expect(toRaw(core.currentAnchor.value)).toBe(item)
    anchor.unregisterAnchorCandidate(item as never)
    expect(core.currentAnchor.value).toBeUndefined()
  })

  it('同一批注册和滚动只在停稳时重新选择，滚动期间不重复扫描候选', async () => {
    const { core, anchor } = makeAnchor()
    core.setElement('viewportEl', makeViewport())
    const scan = vi.fn(() => [])
    core.setElement(
      'contentEl',
      makeRectElement(
        {},
        {
          querySelectorAll: scan,
          contains: () => true,
        },
      ),
    )
    const candidate = makeRectElement({ top: 95, width: 100, height: 10 })
    anchor.registerAnchorCandidate(candidate as never)
    anchor.registerAnchorCandidate(candidate as never)
    await nextTick()
    expect(toRaw(core.currentAnchor.value)).toBe(candidate)
    core.interactionState.value = 'animation'
    for (const offset of [10, 20, 30]) {
      core.offsetY.value = offset
      await nextTick()
    }
    expect(core.events.anchorRequested).toHaveBeenCalledTimes(1)
    core.interactionState.value = 'idle'
    await nextTick()
    expect(core.events.anchorRequested).toHaveBeenCalledTimes(2)
    expect(scan).toHaveBeenCalledTimes(1)
  })

  it('滚动后在尾部追加内容不会依照旧屏幕位置把偏移从 500 拉回 0', () => {
    const { core, anchor } = makeAnchor()
    core.viewportHeight.value = 200
    core.extentHeight.value = 1000
    core.setElement('viewportEl', makeViewport())
    const candidate = makeRectElement({ top: 90, width: 100, height: 20 })
    const content = makeRectElement(
      {},
      {
        querySelectorAll: () => [candidate],
        contains: () => true,
      },
    )
    core.setElement('contentEl', content)
    anchor.selectAnchor()
    core.offsetY.value = 500
    core.extentHeight.value += 50
    content.getBoundingClientRect = makeRectElement({ top: -500 }).getBoundingClientRect
    candidate.getBoundingClientRect = makeRectElement({
      top: -410,
      width: 100,
      height: 20,
    }).getBoundingClientRect
    anchor.reAnchor()
    expect(core.offsetY.value).toBe(500)
    expect(core.events.viewChanged).not.toHaveBeenCalled()
  })

  it('缩放后，元素变高和视口缩小均按锚点比例补偿', () => {
    const { core, anchor } = makeAnchor()
    core.zoomFactor.value = 2
    core.extentHeight.value = 1000
    core.viewportHeight.value = 200
    core.setElement('viewportEl', makeViewport())
    const item = makeRectElement({ top: 80, width: 100, height: 40 })
    anchor.registerAnchorCandidate(item as never)
    anchor.selectAnchor()
    // 元素在屏幕上的高度增加 40，视口高度缩小 60，中心点之差增加 50。
    item.getBoundingClientRect = makeRectElement({
      top: 80,
      width: 100,
      height: 80,
    }).getBoundingClientRect
    core.viewportHeight.value = 140
    anchor.reAnchor()
    expect(core.offsetY.value).toBe(50)
    item.getBoundingClientRect = makeRectElement({
      top: 30,
      width: 100,
      height: 80,
    }).getBoundingClientRect
    anchor.reAnchor()
    expect(core.offsetY.value).toBe(50)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
  })

  it('嵌套在双倍缩放的外层中，按本级视口像素补偿锚点', () => {
    const { core, anchor } = makeAnchor()
    core.extentHeight.value = 1000
    core.viewportHeight.value = 200
    core.setElement(
      'viewportEl',
      makeRectElement({ width: 600, height: 400 }, { clientWidth: 300, clientHeight: 200 }),
    )
    const item = makeRectElement({ top: 80, width: 100, height: 40 })
    anchor.registerAnchorCandidate(item as never)
    anchor.selectAnchor()
    item.getBoundingClientRect = makeRectElement({
      top: 180,
      width: 100,
      height: 40,
    }).getBoundingClientRect
    anchor.reAnchor()
    expect(core.offsetY.value).toBe(50)
  })

  it('RTL 从内容右端计算水平锚点，左端扩展后不抵消原偏移', () => {
    const { core, anchor } = makeAnchor({
      horizontalAnchorRatio: 0.5,
      verticalAnchorRatio: Number.NaN,
    })
    vi.spyOn(core, 'isRtl').mockReturnValue(true)
    core.extentWidth.value = 900
    core.viewportWidth.value = 300
    core.offsetX.value = 100
    core.setElement('viewportEl', makeViewport())
    const item = makeRectElement({ left: 100, width: 100, height: 10 })
    core.setElement(
      'contentEl',
      makeRectElement(
        { left: 100, width: 300 },
        {
          contains: () => true,
          querySelectorAll: () => [item],
        },
      ),
    )
    anchor.selectAnchor()
    core.extentWidth.value += 50
    anchor.reAnchor()
    expect(core.offsetX.value).toBe(100)
    expect(core.events.viewChanged).not.toHaveBeenCalled()
  })
})
