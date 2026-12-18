/**
 * WinUI Gallery v3.1.0 对应 microsoft-ui-xaml winui3/release/2.7.1-experimental。
 * src/dxaml/phone/lib/LoopingSelector_Partial.cpp 的 Balance 只在手势落位后选中。
 * DatePickerFlyoutPresenter_Partial.cpp 的 GetDateFromIndices 用上次选中的日
 * 计算新月份的合法日。途中经过短月，不能永久丢掉 31 日。
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { nextTick } from 'vue'
import type { DatePart } from './date'
import FluereDatePicker, { type FluereDatePickerProps } from './date-picker.vue'

const column = (part: DatePart) =>
  document.querySelector<HTMLElement>(`[role="spinbutton"][data-part="${part}"]`)!

const show = async (props: FluereDatePickerProps) => {
  const form = document.body.appendChild(document.createElement('form'))
  const wrapper = mount(FluereDatePicker, { attachTo: form, props: { name: 'date', ...props } })
  onTestFinished(() => {
    wrapper.unmount()
    form.remove()
  })
  const open = async () => {
    await wrapper.get('.fui-date-picker__trigger').trigger('click')
    await nextTick()
  }
  await open()
  return { wrapper, open, field: () => new FormData(form).get('date') }
}

const action = async (name: 'accept' | 'dismiss') => {
  document.querySelector<HTMLButtonElement>(`.fui-date-picker__${name}`)!.click()
  await nextTick()
}

const press = (part: DatePart, key: string, repeat = false) => {
  const target = column(part)
  target.focus()
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, repeat }),
  )
}

// 每次移动一行并刷新 DOM，确保覆盖经过短月的中间帧。整次手势始终在按下行派发。
const drag = async (part: DatePart, pointerType: string, steps: number) => {
  const row = column(part).querySelector<HTMLElement>('.fui-date-wheel__row[data-selected]')!
  const pointer = async (type: string, index: number) => {
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType,
      isPrimary: true,
      buttons: type === 'pointerup' ? 0 : 1,
      clientY: 180 - index * 40,
    })
    // 每 16ms 滚动一行并立即抬手，不依赖测试机器执行速度。
    Object.defineProperty(event, 'timeStamp', { value: 16 * index })
    row.dispatchEvent(event)
    await nextTick()
  }
  await pointer('pointerdown', 0)
  for (let index = 0; index < steps; index++) {
    await pointer('pointermove', Math.min(index + 1, steps))
  }
  await pointer('pointerup', steps)
  row.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  await nextTick()
}

const reduceMotion = () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
}

const fakeTimers = () => {
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

describe('FluereDatePicker · 连续输入与确认时机', () => {
  it.each([
    { kind: 'touch', part: 'month', initial: '2024-01-31', steps: 2, final: '2024-03-31' },
    { kind: 'pen', part: 'month', initial: '2024-01-31', steps: 1, final: '2024-02-29' },
    { kind: 'mouse', part: 'year', initial: '2024-02-29', steps: 4, final: '2028-02-29' },
    { kind: 'touch', part: 'day', initial: '2024-02-28', steps: 2, final: '2024-02-01' },
  ] as const)(
    '$kind 拖动 $part，从 $initial 移动 $steps 行只按最终位置计算日期',
    async ({ kind, part, initial, steps, final }) => {
      reduceMotion()
      const { wrapper, field } = await show({ defaultValue: initial })
      await drag(part, kind, steps)
      expect(field()).toBe(initial)
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
      expect(wrapper.emitted('change')).toBeUndefined()
      await action('accept')
      expect(field()).toBe(final)
      expect(wrapper.emitted('update:modelValue')).toEqual([[final]])
      expect(wrapper.emitted('change')).toEqual([[{ value: final, previousValue: initial }]])
    },
  )

  it('触控板滚动尚未停稳就改日列，第一格从新月份的月末开始', async () => {
    fakeTimers()
    const { field } = await show({ defaultValue: '2024-01-31' })
    column('month').dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 30 }))
    await nextTick()
    expect(column('day').getAttribute('aria-valuenow')).toBe('31')
    column('day').dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -100 }))
    await vi.advanceTimersByTimeAsync(1000)
    expect(column('day').getAttribute('aria-valuenow')).toBe('28')
    await action('accept')
    expect(field()).toBe('2024-02-28')
  })

  it('同时回写日期和隐藏列时，旧动画不会覆盖新日期', async () => {
    fakeTimers()
    const { wrapper, field } = await show({ modelValue: '2024-01-31' })
    press('month', 'ArrowDown')
    await nextTick()
    await wrapper.setProps({ modelValue: '2025-05-16', dayVisible: false })
    await vi.advanceTimersByTimeAsync(1000)
    expect(column('month').getAttribute('aria-valuenow')).toBe('5')
    await action('accept')
    expect(field()).toBe('2025-05-16')
    expect(wrapper.emitted('change')).toBeUndefined()
  })

  it('取消正在拖动的指针会贴近当前行，后续移动不再生效', async () => {
    const { field } = await show({ defaultValue: '2024-04-01' })
    const send = (type: string, clientY: number) => {
      column('day').dispatchEvent(
        new PointerEvent(type, { pointerId: 4, pointerType: 'touch', isPrimary: true, clientY }),
      )
    }
    send('pointerdown', 140)
    send('pointermove', 110)
    send('pointercancel', 110)
    send('pointermove', 50)
    send('pointerup', 50)
    await action('accept')
    expect(field()).toBe('2024-04-02')
  })

  it('若两次手势分别停在 2 月和 3 月，第二次要沿用已选的 29 日', async () => {
    reduceMotion()
    const { field } = await show({ defaultValue: '2024-01-31' })
    await drag('month', 'touch', 1)
    expect(column('day').getAttribute('aria-valuenow')).toBe('29')
    await drag('month', 'touch', 1)
    await action('accept')
    expect(field()).toBe('2024-03-29')
  })

  it('同一帧内的连按逐步累加至年份边界，立刻确认只提交最后一个目标', async () => {
    const { wrapper, field } = await show({
      modelValue: '2024-04-05',
      minYear: 2023,
      maxYear: 2026,
    })
    // 上下各四次。先停在下限，再从下限向上走，不能直接抵消所有位移。
    for (const key of ['ArrowUp', 'ArrowDown']) {
      for (let index = 0; index < 4; index++) {
        press('year', key, index > 0)
      }
    }
    await action('accept')
    expect(wrapper.emitted('update:modelValue')).toEqual([['2026-04-05']])
    expect(field()).toBe('2024-04-05')
    await wrapper.setProps({ modelValue: '2026-04-05' })
    expect(field()).toBe('2026-04-05')
  })

  it('月列动画期间连按并切到日列，日列从最终月份的合法日期开始调整', async () => {
    const { field } = await show({ defaultValue: '2024-01-31' })
    press('month', 'ArrowDown')
    await nextTick()
    expect(column('day').getAttribute('aria-valuenow')).toBe('29')
    press('month', 'ArrowDown', true)
    await nextTick()
    expect(column('day').getAttribute('aria-valuenow')).toBe('31')
    press('day', 'ArrowUp')
    await action('accept')
    expect(field()).toBe('2024-03-30')
  })

  it('触屏甩动后的合成点击不会让滚轮提前停在抬手位置', async () => {
    fakeTimers()
    const { field } = await show({ defaultValue: '2024-03-01' })
    await drag('day', 'touch', 1)
    expect(column('day').getAttribute('aria-valuenow')).toBe('2')
    await vi.advanceTimersByTimeAsync(2000)
    const day = Number(column('day').getAttribute('aria-valuenow'))
    expect(day).toBeGreaterThan(2)
    expect(field()).toBe('2024-03-01')
    await action('accept')
    expect(field()).toBe(`2024-03-${String(day).padStart(2, '0')}`)
  })

  it('重新打开或外部回写后，旧手势的剩余动画不会改动新草稿', async () => {
    fakeTimers()
    const { wrapper, field, open } = await show({ modelValue: '2024-01-31' })
    // 抬手时仍在两行之间，在吸附完成之前关闭或替换值。
    await drag('month', 'touch', 1.5)
    await action('dismiss')
    await open()
    await vi.advanceTimersByTimeAsync(2000)
    expect(column('month').getAttribute('aria-valuenow')).toBe('1')
    expect(field()).toBe('2024-01-31')
    await drag('day', 'touch', 1.5)
    await wrapper.setProps({ modelValue: '2025-05-16' })
    await vi.advanceTimersByTimeAsync(2000)
    expect(column('day').getAttribute('aria-valuenow')).toBe('16')
    await action('accept')
    expect(field()).toBe('2025-05-16')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.emitted('change')).toBeUndefined()
  })
})
