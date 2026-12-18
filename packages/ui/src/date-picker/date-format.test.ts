import { describe, expect, it } from 'vitest'
import { parseDate } from './date'
import { createDateFormatter } from './date-format'

const leapDay = { year: 2024, month: 2, day: 29 }

describe('DatePicker 格式与列序', () => {
  it.each([
    ['zh-Hans', ['year', 'month', 'day'], ['2024', '二月', '29']],
    ['en', ['month', 'day', 'year'], ['February', '29', '2024']],
  ] as const)('%s 按本地化顺序显示，默认值与 WinUI 的缺省格式等价', (locale, order, labels) => {
    const defaults = createDateFormatter(locale)
    const explicit = createDateFormatter(locale, {
      yearFormat: 'year.full',
      monthFormat: '{month.full}',
      dayFormat: 'day',
    })
    expect(defaults.order).toEqual(order)
    for (const formatter of [defaults, explicit]) {
      expect(formatter.order.map((part) => formatter.formatPart(part, leapDay))).toEqual(labels)
    }
  })

  it('中英文列独立支持数字、名称与星期，列序不会受格式影响', () => {
    const zh = createDateFormatter('zh-Hans', {
      yearFormat: '{year.full}年',
      monthFormat: '{month.integer(2)}月',
      dayFormat: '{day.integer}日（{dayofweek.abbreviated}）',
    })
    const en = createDateFormatter('en', {
      yearFormat: '{year.abbreviated(2)}',
      monthFormat: 'month.abbreviated',
      dayFormat: '{dayofweek.full}, {day.integer(2)}',
    })
    const date = { year: 2004, month: 1, day: 1 }
    expect(zh.order.map((part) => zh.formatPart(part, date))).toEqual([
      '2004年',
      '01月',
      '1日（周四）',
    ])
    expect(en.order.map((part) => en.formatPart(part, date))).toEqual(['Jan', 'Thursday, 01', '04'])
    expect(zh.formatPart('day', leapDay)).toBe('29日（周四）')
    expect(en.formatPart('day', { ...leapDay, year: 2025, day: 28 })).toBe('Friday, 28')
  })

  it('支持简写、无分隔符的多字段和保留字面空白', () => {
    const { formatPart } = createDateFormatter('en', {
      yearFormat: 'year.abbreviated',
      monthFormat: 'month.integer',
      dayFormat: ' {year.full}{month.integer(2)}{day.integer(2)} ',
    })
    expect(formatPart('year', leapDay)).toBe('24')
    expect(formatPart('month', leapDay)).toBe('2')
    expect(formatPart('day', leapDay)).toBe(' 20240229 ')
  })

  it.each([
    ['0001-01-01', 'Monday'],
    ['0096-02-29', 'Wednesday'],
    ['0099-12-31', 'Thursday'],
    ['2100-02-28', 'Sunday'],
    ['9999-12-31', 'Friday'],
  ])('星期使用公历日期 %s，不受本地时区或早期年份映射影响', (date, expected) => {
    const { formatPart } = createDateFormatter('en', { dayFormat: 'dayofweek' })
    expect(formatPart('day', parseDate(date)!)).toBe(expected)
  })

  it.each([
    '',
    '{}',
    'toString',
    '{__proto__}',
    '{month',
    '{{month}}',
    '{month.integer}{unknown}',
    '{month.integer(99999999)}',
  ])('无效格式 %s 仅回退对应列，不影响其他日期格式', (monthFormat) => {
    const { formatPart } = createDateFormatter('en', { monthFormat, dayFormat: '{day}th' })
    expect(formatPart('month', leapDay)).toBe('February')
    expect(formatPart('day', leapDay)).toBe('29th')
  })
})
