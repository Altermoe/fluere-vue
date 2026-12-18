import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { h, nextTick } from 'vue'
import FluereContentDialog from '../content-dialog/content-dialog.vue'
/* oxlint-disable import/no-duplicates -- 样式契约同时导入组件与其 SFC 源码 */
import FluereDatePicker, { type FluereDatePickerProps } from './date-picker.vue'
import template from './date-picker.vue?raw'
import wheelSource from './date-wheel.vue?raw'

// 浮层经 Teleport 挂在表单外，使用真实 FormData 区分草稿与已提交日期。
const picker = (props: FluereDatePickerProps = {}) => {
  const form = document.body.appendChild(document.createElement('form'))
  const wrapper = mount(FluereDatePicker, { props: { name: 'date', ...props }, attachTo: form })
  onTestFinished(() => {
    wrapper.unmount()
    form.remove()
  })
  const trigger = wrapper.get<HTMLButtonElement>('.fui-date-picker__trigger').element
  const field = () => new FormData(form).get('date')
  const open = async () => {
    trigger.focus()
    trigger.click()
    await nextTick()
    await nextTick()
  }
  return { wrapper, trigger, field, open }
}

const panel = () => document.querySelector('[role="dialog"]')
const columns = () =>
  [...document.querySelectorAll<HTMLElement>('[role="spinbutton"]')].map((el) => el.dataset.part)
const column = (part: string) =>
  document.querySelector<HTMLElement>(`[role="spinbutton"][data-part="${part}"]`)!
const value = (part: string) => column(part).getAttribute('aria-valuenow')
const alt = (key: string, repeat = false) =>
  new KeyboardEvent('keydown', { key, altKey: true, repeat, bubbles: true, cancelable: true })
const press = async (part: string, key: string) => {
  column(part).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await nextTick()
}

describe('FluereDatePicker', () => {
  it('RTL 按屏幕方向切换列，长按打开快捷键不会误确认，操作栏可用 Alt + ↑ 确认', async () => {
    const { trigger, field } = picker({ locale: 'en', defaultValue: '2024-02-01' })
    trigger.style.direction = 'rtl'
    trigger.focus()
    trigger.dispatchEvent(alt('ArrowDown'))
    await nextTick()
    await nextTick()
    expect(panel()?.getAttribute('dir')).toBe('rtl')
    column('month').dispatchEvent(alt('ArrowDown', true))
    await nextTick()
    expect(panel()).not.toBeNull()
    await press('month', 'ArrowRight')
    expect(document.activeElement).toBe(column('month'))
    await press('month', 'ArrowLeft')
    expect(document.activeElement).toBe(column('day'))
    await press('day', 'ArrowUp')
    const button = document.querySelector<HTMLButtonElement>('.fui-date-picker__accept')!
    button.focus()
    button.dispatchEvent(alt('ArrowUp'))
    await nextTick()
    expect(panel()).toBeNull()
    expect(field()).toBe('2024-02-29')
  })

  it('按钮、滚轮与读屏复用同一套格式，动态修改格式和语言不改表单日期', async () => {
    const { trigger, wrapper, field, open } = picker({
      defaultValue: '2024-02-09',
      locale: 'en',
      yearFormat: 'year.abbreviated(2)',
      monthFormat: 'month.abbreviated',
      dayFormat: '{day.integer(2)} {dayofweek.abbreviated}',
    })
    expect(trigger.textContent).toBe('Feb09 Fri24')
    await open()
    expect(column('day').querySelector('[data-selected]')?.textContent).toBe('09 Fri')
    expect(column('day').getAttribute('aria-valuetext')).toBe('09 Fri')
    expect(column('day').getAttribute('aria-valuenow')).toBe('9')
    await wrapper.setProps({ locale: 'zh-Hans', monthFormat: '{month.integer(2)} 月' })
    expect(columns()).toEqual(['year', 'month', 'day'])
    expect(trigger.textContent).toBe('2402 月09 周五')
    expect(column('month').getAttribute('aria-valuetext')).toBe('02 月')
    expect(field()).toBe('2024-02-09')
    expect(wrapper.emitted('change')).toBeUndefined()
  })

  it.each([
    ['2023-12-15', '2024-01-01'],
    ['2026-01-15', '2025-12-31'],
  ])('越界日期 %s 按完整边界显示和提交，直到确认才通知父级', async (input, expected) => {
    const { wrapper, field, open } = picker({ modelValue: input, minYear: 2024, maxYear: 2025 })
    expect(field()).toBe(expected)
    await open()
    expect([value('year'), value('month'), value('day')].map(Number)).toEqual(
      expected.split('-').map(Number),
    )
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await press('year', 'Enter')
    expect(wrapper.emitted('update:modelValue')).toEqual([[expected]])
    expect(wrapper.emitted('change')).toEqual([[{ value: expected, previousValue: input }]])
  })

  it('空值且今天越界时从完整边界开始，确认前不写入表单', async () => {
    vi.setSystemTime(new Date(2026, 4, 8))
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const { field, open } = picker({ maxYear: 2025 })
    await open()
    expect([value('year'), value('month'), value('day')]).toEqual(['2025', '12', '31'])
    expect(field()).toBe('')
    await press('year', 'Enter')
    expect(field()).toBe('2025-12-31')
  })

  it('嵌入模态框时允许点选，Esc 仅关闭日期浮层并还焦', async () => {
    const host = mount(FluereContentDialog, {
      attachTo: document.body,
      props: { open: true, title: '选择入住日期' },
      slots: { default: () => h(FluereDatePicker, { defaultValue: '2024-02-29' }) },
    })
    onTestFinished(() => host.unmount())
    await nextTick()
    await nextTick()
    const trigger = document.querySelector<HTMLButtonElement>('.fui-date-picker__trigger')!
    trigger.focus()
    trigger.click()
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(column('year'))
    await press('year', 'Escape')
    expect(document.querySelector('.fui-date-picker__panel')).toBeNull()
    expect(host.emitted('update:open')).toBeUndefined()
    expect(document.activeElement).toBe(trigger)
  })

  it('隐藏正在操作的列后焦点落到首个可见列，语言改变时仍可继续操作', async () => {
    const { wrapper, open } = picker()
    await open()
    await wrapper.setProps({ yearVisible: false })
    await nextTick()
    expect(document.activeElement).toBe(column('month'))
    await wrapper.setProps({ locale: 'en', yearVisible: true })
    await nextTick()
    expect(document.activeElement).toBe(column('month'))
    expect(column('month').getAttribute('aria-label')).toBe('Month')
  })

  it('滚轮拖过两行后仍保留原行的捕获，抬起合成的点击不会再选一次', async () => {
    const { open, field } = picker({ defaultValue: '2024-02-29' })
    await open()
    const year = column('year')
    const row = year.querySelector<HTMLElement>('[data-selected] + .fui-date-wheel__row')!
    const capture = vi.fn()
    row.setPointerCapture = capture
    const pointer = async (type: string, clientY: number) => {
      row.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 8,
          pointerType: 'touch',
          isPrimary: true,
          clientY,
          bubbles: true,
        }),
      )
      await nextTick()
    }
    await pointer('pointerdown', 100)
    expect(capture).toHaveBeenCalledWith(8)
    await pointer('pointermove', 60)
    expect(value('year')).toBe('2025')
    await pointer('pointermove', 20)
    await pointer('pointerup', 20)
    row.click()
    await nextTick()
    expect(value('year')).toBe('2026')
    await press('year', 'Enter')
    expect(field()).toBe('2026-02-28')
  })

  it('Alt + ↓ 打开，Home / End 定位，确认原值只关闭，不派发变更', async () => {
    const { trigger, wrapper } = picker({ defaultValue: '2024-12-01' })
    trigger.focus()
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true }))
    await nextTick()
    await press('month', 'Home')
    expect(value('month')).toBe('1')
    await press('month', 'End')
    expect(value('month')).toBe('12')
    await press('month', ' ')
    expect(panel()).toBeNull()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.emitted('change')).toBeUndefined()
  })

  it('滚动只调整当前列，受控日期或年份区间变化时重新同步草稿', async () => {
    const { wrapper, open, field } = picker({ modelValue: '2024-01-31' })
    await open()
    const wheel = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
    // 鼠标在顶部箭头区域时也由当前列消费滚轮事件。
    document
      .querySelector<HTMLElement>('.fui-date-wheel[data-part="month"] button')!
      .dispatchEvent(wheel)
    await nextTick()
    expect(wheel.defaultPrevented).toBe(true)
    expect(value('day')).toBe('29')
    expect(field()).toBe('2024-01-31')
    await wrapper.setProps({ modelValue: '2026-03-25' })
    expect(value('day')).toBe('25')
    await wrapper.setProps({ minYear: 2025, maxYear: 2025 })
    expect(value('year')).toBe('2025')
    expect(field()).toBe('2025-12-31')
    await wrapper.setProps({ maxYear: 2024 })
    expect(panel()).toBeNull()
    expect(field()).toBeNull()
  })

  it('隐藏全部列时不可打开，非法日期不进入表单', async () => {
    const { wrapper, trigger, field } = picker({ defaultValue: '2025-02-29' })
    expect(field()).toBe('')
    await wrapper.setProps({ yearVisible: false, monthVisible: false, dayVisible: false })
    expect(trigger.disabled).toBe(true)
    expect(field()).toBeNull()
  })

  it('保持 DatePicker 模板的度量、高亮和层级语义', () => {
    expect(template).toContain('--fui-date-picker-min-width: 296px')
    expect(template).toContain('--fui-date-picker-row: 40px')
    expect(template).toContain('--fui-date-picker-actions: 41px')
    expect(template).toContain('--fui-date-picker-height: min(398px, 100dvh)')
    expect(template).toContain('background: var(--colorCompoundBrandBackground)')
    expect(template).toContain("tier: '--zIndexNavFlyout'")
    expect(template).toContain('pointer-events: auto')
    expect(wheelSource).toContain('flex: 0 0 var(--fui-date-picker-row)')
    expect(wheelSource).toContain('color: var(--colorStrokeFocus1)')
  })

  it('键盘调年会夹取闰日，Enter 提交后才更新表单并归还焦点', async () => {
    const { wrapper, trigger, field, open } = picker({
      defaultValue: '2024-02-29',
      minYear: 2024,
      maxYear: 2025,
    })
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    await open()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(trigger.getAttribute('aria-controls')).toBe(panel()?.id)
    expect(columns()).toEqual(['year', 'month', 'day'])
    expect(document.activeElement).toBe(column('year'))
    expect(column('day').getAttribute('aria-valuemax')).toBe('29')
    await press('year', 'ArrowUp')
    expect(value('year')).toBe('2024')
    await press('year', 'ArrowDown')
    await press('year', 'ArrowDown')
    expect(value('year')).toBe('2025')
    expect(value('day')).toBe('28')
    expect(column('day').getAttribute('aria-valuemax')).toBe('28')
    expect(field()).toBe('2024-02-29')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await press('year', 'ArrowRight')
    expect(document.activeElement).toBe(column('month'))
    await press('month', 'Enter')
    await nextTick()
    expect(wrapper.emitted('update:modelValue')).toEqual([['2025-02-28']])
    expect(wrapper.emitted('change')).toEqual([
      [{ value: '2025-02-28', previousValue: '2024-02-29' }],
    ])
    expect(field()).toBe('2025-02-28')
    expect(trigger.textContent).toContain('2025')
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('受控的开合和日期都要等父级回写', async () => {
    const { wrapper, field, open } = picker({ modelValue: '2024-12-31', open: false })
    await open()
    expect(wrapper.emitted('update:open')).toEqual([[true]])
    expect(panel()).toBeNull()
    await wrapper.setProps({ open: true })
    await press('month', 'ArrowDown')
    expect(value('month')).toBe('1')
    document.querySelector<HTMLButtonElement>('.fui-date-picker__accept')!.click()
    await nextTick()
    expect(wrapper.emitted('update:open')).toEqual([[true], [false]])
    expect(wrapper.emitted('update:modelValue')).toEqual([['2024-01-31']])
    expect(field()).toBe('2024-12-31')
    expect(panel()).not.toBeNull()
    await wrapper.setProps({ modelValue: '2024-01-31', open: false })
    expect(field()).toBe('2024-01-31')
    expect(panel()).toBeNull()
  })

  it.each(['取消按钮', 'Esc', '外部点击'])(
    '%s 丢弃草稿，重新打开从已选日期开始',
    async (action) => {
      const { wrapper, open } = picker({ defaultValue: '2024-04-30' })
      await open()
      await press('day', 'ArrowDown')
      expect(value('day')).toBe('1')
      if (action === 'Esc') {
        await press('day', 'Escape')
      } else if (action === '外部点击') {
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      } else {
        document.querySelector<HTMLButtonElement>('.fui-date-picker__dismiss')!.click()
      }
      await nextTick()
      expect(panel()).toBeNull()
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
      expect(wrapper.emitted('change')).toBeUndefined()
      await open()
      expect(value('day')).toBe('30')
    },
  )

  it('英文按月、日、年排列，隐藏年份仍保留其值', async () => {
    const { wrapper, field, open } = picker({ locale: 'en', defaultValue: '2024-01-31' })
    await open()
    expect(columns()).toEqual(['month', 'day', 'year'])
    expect(column('month').getAttribute('aria-label')).toBe('Month')
    await wrapper.setProps({ yearVisible: false })
    expect(columns()).toEqual(['month', 'day'])
    await press('month', 'ArrowDown')
    await press('month', 'Enter')
    expect(field()).toBe('2024-02-29')
  })

  it('空值以本地今天初始化滚轮，确认前不产生日期', async () => {
    vi.setSystemTime(new Date(2026, 4, 8))
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const { wrapper, field, open } = picker({ defaultValue: null })
    await open()
    expect([value('year'), value('month'), value('day')]).toEqual(['2026', '5', '8'])
    expect(field() ?? '').toBe('')
    await press('year', 'Enter')
    expect(wrapper.emitted('change')).toEqual([[{ value: '2026-05-08', previousValue: null }]])
    expect(field()).toBe('2026-05-08')
  })

  it('禁用时不能打开，日期不参与表单提交', async () => {
    const { trigger, wrapper, field, open } = picker({ disabled: true, defaultValue: '2024-02-29' })
    expect(trigger.disabled).toBe(true)
    await open()
    expect(panel()).toBeNull()
    expect(wrapper.emitted('update:open')).toBeUndefined()
    expect(field()).toBeNull()
  })
})
