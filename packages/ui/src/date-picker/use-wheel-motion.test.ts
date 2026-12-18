import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { effectScope } from 'vue'
import { installRafClock } from '../scrollview/__tests__/helpers'
import { useWheelMotion } from './use-wheel-motion'

const setup = (loop = true) => {
  const clock = installRafClock()
  const scope = effectScope()
  const select = vi.fn()
  const motion = scope.run(() =>
    useWheelMotion({
      initial: 12,
      bounds: () => [1, 12],
      height: () => 40,
      loop,
      select,
    }),
  )!
  onTestFinished(() => {
    scope.stop()
    clock.dispose()
    vi.restoreAllMocks()
  })
  return { motion, select, clock, scope }
}

describe('DatePicker 滚轮轨迹', () => {
  it('跨年端点仍沿原方向前进一行，200ms 后归一且只落位一次', () => {
    const { motion, select, clock } = setup()
    motion.step(1)
    expect(motion.selected.value).toBe(1)
    expect(motion.position.value).toBe(12)
    expect(select.mock.calls).toEqual([[1, false]])
    // ScrollView 的单行时长为 40 × 5ms。25% 处取 cubic-bezier(0.1, 0.9, 0.2, 1)。
    clock.step(50)
    expect(motion.position.value).toBeCloseTo(12.8495, 3)
    clock.step(149)
    expect(motion.moving.value).toBe(true)
    clock.step(1)
    expect(motion.position.value).toBe(1)
    expect(motion.moving.value).toBe(false)
    expect(select.mock.calls).toEqual([
      [1, false],
      [1, true],
    ])
  })

  it('拖过多圈再反向甩动，续滑最多十行且在整行落位', () => {
    const { motion, select, clock } = setup()
    motion.pan(-25.25)
    expect(motion.position.value).toBe(-13.25)
    expect(motion.selected.value).toBe(11)
    motion.release(30)
    clock.step()
    expect(motion.position.value).toBeGreaterThan(-13.25)
    expect(select).not.toHaveBeenCalled()
    clock.run(1500)
    expect(motion.position.value).toBe(9)
    expect(select.mock.calls).toEqual([[9, true]])
  })

  it('不循环的列在边界停止，打断惯性后不再收到旧回调', () => {
    const { motion, select, clock } = setup(false)
    motion.pan(-0.75)
    motion.release(3)
    clock.run(500)
    expect(motion.position.value).toBe(12)
    motion.release(-3)
    clock.step()
    motion.reset(6)
    clock.run(1500)
    expect(motion.position.value).toBe(6)
    expect(select.mock.calls).toEqual([[12, true]])
  })

  it('触控板的小位移累加，停顿 120ms 后吸附，销毁时清理定时器', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const { motion, select, clock, scope } = setup()
    motion.track(15)
    vi.advanceTimersByTime(100)
    motion.track(10)
    vi.advanceTimersByTime(119)
    expect(motion.position.value).toBe(12.625)
    expect(select).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    clock.run(200)
    expect(motion.position.value).toBe(1)
    expect(select.mock.calls).toEqual([
      [1, false],
      [1, true],
    ])
    motion.track(30)
    scope.stop()
    vi.advanceTimersByTime(150)
    clock.run(500)
    expect(select).toHaveBeenCalledTimes(2)
  })
})
