/* oxlint-disable capitalized-comments, id-length, no-magic-numbers, max-statements, no-null, prefer-destructuring, prefer-global-this, numeric-separators-style, consistent-function-scoping -- 测试代码：数值常量与简短标识符、注释为测试说明，豁免结构风格规则 */
/**
 * useInertia：滚动 / 缩放惯性的速度衰减、边界停止与缩放中心保持。
 */

import { describe, expect, it } from 'vitest'
import { installRafClock, makeEngine } from './helpers'

describe('useInertia', () => {
  it('滚动惯性推进 offset 并在速度归零后结束（不越界、位移有界）', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine()
    core.extentHeight.value = 2000
    core.viewportHeight.value = 300
    inertia.startInertia({
      velocityX: 0,
      velocityY: 500,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: false,
    })
    expect(core.interactionState.value).toBe('inertia')
    const first = core.offsetY.value
    clock.run(100)
    expect(core.offsetY.value).toBeGreaterThan(first)
    clock.run(4000)
    expect(core.interactionState.value).toBe('idle')
    // 指数衰减使总位移收敛（远小于初始速度 * 时间上界）
    expect(core.offsetY.value).toBeGreaterThan(0)
    expect(core.offsetY.value).toBeLessThan(500)
    expect(core.offsetY.value).toBeLessThanOrEqual(core.maxOffsetY.value)
    clock.dispose()
    dispose()
  })

  it('滚动惯性在边界处立即停止（offset 钳到 maxOffset）', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine()
    core.extentHeight.value = 400
    core.viewportHeight.value = 300 // scrollable = 100
    inertia.startInertia({
      velocityX: 0,
      velocityY: 5000,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: false,
    })
    clock.step(32)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
    expect(core.offsetY.value).toBe(100)
    expect(core.interactionState.value).toBe('idle')
    inertia.startInertia({ velocityX: 0, velocityY: 500, decayX: 0.95, decayY: 0.95 })
    clock.run(2000)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
    expect(core.events.scrollCompleted).toHaveBeenCalledTimes(1)
    clock.dispose()
    dispose()
  })

  it('由两轴的自然终点选择固定与重复吸附点，末帧平滑到位并提交视图', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine({
      props: {
        horizontalSnapPoints: [100, { value: 400, alignment: 'center' }],
        verticalSnapPoints: [{ start: 0, end: 2000, interval: 200, offset: 0 }],
      },
    })
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 200
    core.offsetX.value = 120
    core.offsetY.value = 1000
    const frames: number[] = []
    core.events.viewChanged.mockImplementation(() => frames.push(core.offsetY.value))
    inertia.startInertia({
      velocityX: 450,
      velocityY: -640,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: false,
    })
    clock.run(100)
    expect(core.offsetX.value).toBeGreaterThan(120)
    expect(core.offsetX.value).toBeLessThan(300)
    expect(core.offsetY.value).toBeGreaterThan(800)
    expect(core.offsetY.value).toBeLessThan(1000)
    clock.run(3000)
    expect(core.interactionState.value).toBe('idle')
    expect(core.offsetX.value).toBe(300)
    expect(core.offsetY.value).toBe(800)
    expect(frames.at(-1)).toBe(800)
    expect(frames.at(-2)! - 800).toBeGreaterThan(0)
    expect(frames.at(-2)! - 800).toBeLessThanOrEqual(0.5)
    expect(core.events.scrollCompleted).not.toHaveBeenCalled()
    clock.dispose()
    dispose()
  })

  it('Add*Velocity 冲量沿输入方向吸附，手势松开仍取自然终点的最近点', () => {
    const clock = installRafClock()
    const { core, api, inertia, dispose } = makeEngine({
      props: { verticalSnapPoints: [0, 350, 700], zoomSnapPoints: [1, 2] },
    })
    core.extentHeight.value = 1000
    core.viewportHeight.value = 300
    core.offsetY.value = 8
    const scrollId = api.addScrollVelocity({ x: 0, y: 120 })
    clock.run(3000)
    expect(core.offsetY.value).toBe(350)
    expect(core.events.scrollCompleted).toHaveBeenCalledWith({ correlationId: scrollId })

    core.offsetY.value = 8
    inertia.startInertia({
      velocityX: 0,
      velocityY: 120,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: false,
    })
    clock.run(3000)
    expect(core.offsetY.value).toBe(0)
    expect(core.events.scrollCompleted).toHaveBeenCalledTimes(1)

    const zoomId = api.addZoomVelocity(0.3)
    clock.run(3000)
    expect(core.zoomFactor.value).toBe(2)
    expect(core.events.zoomCompleted).toHaveBeenCalledWith({ correlationId: zoomId })
    clock.dispose()
    dispose()
  })

  it('emitCompletion=true 结束时补发 scroll-completed', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine()
    core.extentHeight.value = 2000
    core.viewportHeight.value = 300
    inertia.startInertia({
      velocityX: 0,
      velocityY: 300,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: true,
      correlationId: 42,
    })
    clock.run(4000)
    expect(core.events.scrollCompleted).toHaveBeenCalledTimes(1)
    expect(core.events.scrollCompleted.mock.calls[0]![0]).toEqual({ correlationId: 42 })
    clock.dispose()
    dispose()
  })

  it('缩放惯性保持中心点内容坐标相对不变', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine()
    core.extentWidth.value = 2000
    core.extentHeight.value = 2000
    core.viewportWidth.value = 300
    core.viewportHeight.value = 200
    const cx = 100
    const cy = 60
    const p0X = (core.offsetX.value + cx) / core.zoomFactor.value
    const p0Y = (core.offsetY.value + cy) / core.zoomFactor.value

    inertia.startInertia({
      kind: 'zoom',
      velocityX: 0,
      velocityY: 0,
      decayX: 0.95,
      decayY: 0.95,
      velocityZ: 0.3,
      decayZ: 0.95,
      centerX: cx,
      centerY: cy,
      emitCompletion: false,
    })
    clock.run(100)
    expect(core.zoomFactor.value).toBeGreaterThan(1)
    const pX = (core.offsetX.value + cx) / core.zoomFactor.value
    const pY = (core.offsetY.value + cy) / core.zoomFactor.value
    expect(pX).toBeCloseTo(p0X, 6)
    expect(pY).toBeCloseTo(p0Y, 6)
    clock.run(2000)
    expect(core.interactionState.value).toBe('idle')
    clock.dispose()
    dispose()
  })

  it('从非单位倍率吸附时始终保持缩放中心，含偏移很大的最后一帧', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine({ props: { zoomSnapPoints: [1, 1.5, 2] } })
    core.extentWidth.value = 5000
    core.extentHeight.value = 5000
    core.zoomFactor.value = 1.25
    core.offsetX.value = 2100
    core.offsetY.value = 1300
    const frames: number[] = []
    core.events.viewChanged.mockImplementation(() => {
      const ratio = core.zoomFactor.value / 1.25
      expect(core.offsetX.value + 100).toBeCloseTo(2200 * ratio, 6)
      expect(core.offsetY.value + 60).toBeCloseTo(1360 * ratio, 6)
      frames.push(core.offsetX.value)
    })
    inertia.startInertia({
      kind: 'zoom',
      velocityX: 0,
      velocityY: 0,
      decayX: 0.95,
      decayY: 0.95,
      velocityZ: 1.8,
      centerX: 100,
      centerY: 60,
      correlationId: 21,
    })
    clock.run(100)
    expect(core.zoomFactor.value).toBeGreaterThan(1.25)
    expect(core.zoomFactor.value).toBeLessThan(2)
    clock.run(3000)
    expect(core.interactionState.value).toBe('idle')
    expect(core.zoomFactor.value).toBe(2)
    expect(frames.at(-1)).toBe(3420)
    expect(3420 - frames.at(-2)!).toBeLessThanOrEqual(0.5)
    expect(core.events.zoomCompleted).toHaveBeenCalledTimes(1)
    expect(core.events.zoomCompleted).toHaveBeenCalledWith({ correlationId: 21 })
    clock.dispose()
    dispose()
  })

  it.each([0, -1, Number.NaN, Infinity])('异常衰减率 %s 回退且忽略非有限速度', (decay) => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine()
    core.extentWidth.value = 1000
    core.extentHeight.value = 1000
    inertia.startInertia({ velocityX: Infinity, velocityY: 500, decayX: decay, decayY: decay })
    clock.run(3000)
    expect(core.offsetX.value).toBe(0)
    expect(core.offsetY.value).toBeGreaterThan(0)
    expect(core.offsetY.value).toBeLessThan(1000)
    expect(core.interactionState.value).toBe('idle')
    expect(core.events.scrollCompleted).toHaveBeenCalledTimes(1)
    clock.dispose()
    dispose()
  })

  it('全衰减与非有限缩放速度原地完成，缩放撞界在变化帧完成', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine({ props: { maxZoomFactor: 1.02 } })
    const options = {
      velocityX: 0,
      velocityY: 0,
      decayX: 0.95,
      decayY: 0.95,
      kind: 'zoom',
    } as const
    inertia.startInertia({ ...options, velocityZ: Number.NaN })
    clock.step()
    inertia.startInertia({ ...options, velocityZ: 5, decayZ: 1 })
    clock.step()
    expect(core.events.viewChanged).not.toHaveBeenCalled()
    expect(core.events.zoomCompleted).toHaveBeenCalledTimes(2)
    inertia.startInertia({ ...options, velocityZ: 5, decayZ: 0 })
    clock.step()
    expect(core.zoomFactor.value).toBe(1.02)
    expect(core.events.viewChanged).toHaveBeenCalledTimes(1)
    expect(core.interactionState.value).toBe('idle')
    expect(core.events.zoomCompleted).toHaveBeenCalledTimes(3)
    clock.dispose()
    dispose()
  })

  it('cancelInertia 取消并（如配置了）补发 completed', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine()
    core.extentHeight.value = 2000
    core.viewportHeight.value = 300
    inertia.startInertia({
      velocityX: 0,
      velocityY: 500,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: true,
      correlationId: 7,
    })
    clock.run(50)
    inertia.cancelInertia()
    expect(core.events.scrollCompleted).toHaveBeenCalledTimes(1)
    expect(core.events.scrollCompleted.mock.calls[0]![0]).toEqual({ correlationId: 7 })
    clock.dispose()
    dispose()
  })

  it('首帧时间戳早于调度时刻（浏览器帧起点语义）时不反向滑动', () => {
    const clock = installRafClock()
    const { core, inertia, dispose } = makeEngine()
    core.extentHeight.value = 2000
    core.viewportHeight.value = 300
    core.offsetY.value = 500

    // 输入事件处理结束时时钟为 1000ms，而首帧 rAF 时间戳是本帧起点（更早）
    clock.now = 1000
    inertia.startInertia({
      velocityX: 0,
      velocityY: 500,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: false,
    })
    let previous = core.offsetY.value
    clock.step(-8)
    expect(core.offsetY.value).toBe(previous)
    expect(core.events.viewChanged).not.toHaveBeenCalled()

    for (let i = 0; i < 30; i += 1) {
      clock.step()
      expect(core.offsetY.value).toBeGreaterThanOrEqual(previous)
      previous = core.offsetY.value
    }
    clock.dispose()
    dispose()
  })

  it('新的滚动动画打断进行中的惯性（同一时刻只有一路 offset 写入者）', () => {
    const clock = installRafClock()
    const { core, animation, inertia, dispose } = makeEngine()
    core.extentHeight.value = 5000
    core.viewportHeight.value = 300

    inertia.startInertia({
      velocityX: 0,
      velocityY: 600,
      decayX: 0.95,
      decayY: 0.95,
      emitCompletion: true,
      correlationId: 9,
    })
    clock.run(50)
    expect(core.interactionState.value).toBe('inertia')

    animation.animateScrollTo(0, 400, 8)
    // 惯性被立即打断并补发其 completed（不是等它自然滑停）
    expect(core.events.scrollCompleted).toHaveBeenCalledWith({ correlationId: 9 })

    // 离散滚动最长 1000 ms，完成后旧惯性也不能继续推动视图。
    clock.run(1000)
    expect(core.interactionState.value).toBe('idle')
    expect(core.offsetY.value).toBe(400)
    clock.run(1000)
    expect(core.offsetY.value).toBe(400)
    clock.dispose()
    dispose()
  })
})
