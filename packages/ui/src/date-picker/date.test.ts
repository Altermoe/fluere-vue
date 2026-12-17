import { describe, expect, it } from 'vitest'
import { daysInMonth, formatDate, offsetPart, parseDate, partBounds, setPart } from './date'

describe('DatePicker 公历日期', () => {
  it.each(['0001-01-01', '0096-02-29', '2000-02-29', '2024-12-31', '9999-12-31'])(
    '解析和序列化保留 %s',
    (value) => {
      const date = parseDate(value)
      expect(date).not.toBeNull()
      expect(formatDate(date!)).toBe(value)
    },
  )

  it.each([
    null,
    undefined,
    '',
    '0000-01-01',
    '10000-01-01',
    '2024-00-01',
    '2024-13-01',
    '2024-01-00',
    '2024-04-31',
    '2023-02-29',
    '1900-02-29',
    '2024-2-9',
    ' 2024-02-29',
    '2024-02-29T00:00:00Z',
  ])('拒绝空值、无效日期与非标准格式 %s', (value) => {
    expect(parseDate(value)).toBeNull()
  })

  it('平年各月天数与世纪闰年规则', () => {
    expect(Array.from({ length: 12 }, (_, index) => daysInMonth(2025, index + 1))).toEqual([
      31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31,
    ])
    expect(daysInMonth(2000, 2)).toBe(29)
    expect(daysInMonth(2100, 2)).toBe(28)
  })
})

describe('DatePicker 年月日列', () => {
  const leapDay = { year: 2024, month: 2, day: 29 }

  it('按当前年月动态计算边界', () => {
    expect(partBounds(leapDay, 'year', 2020, 2030)).toEqual([2020, 2030])
    expect(partBounds(leapDay, 'month', 2020, 2030)).toEqual([1, 12])
    expect(partBounds(leapDay, 'day', 2020, 2030)).toEqual([1, 29])
    expect(partBounds(setPart(leapDay, 'year', 2025), 'day', 2020, 2030)).toEqual([1, 28])
  })

  it('切换月和年时仅收至新的月末，不改原日期', () => {
    const december = { year: 2024, month: 12, day: 31 }
    expect(setPart(december, 'month', 2)).toEqual(leapDay)
    expect(setPart(december, 'month', 11).day).toBe(30)
    expect(setPart(leapDay, 'year', 2025)).toEqual({ year: 2025, month: 2, day: 28 })
    expect(setPart(leapDay, 'month', 3).day).toBe(29)
    expect(december).toEqual({ year: 2024, month: 12, day: 31 })
  })

  it('月与日各自双向回绕，跨多圈不改变其他列', () => {
    const first = { year: 2024, month: 1, day: 1 }
    expect(offsetPart(first, 'month', -25, 2020, 2030)).toEqual({ ...first, month: 12 })
    expect(offsetPart(leapDay, 'month', 11, 2020, 2030)).toEqual({ ...leapDay, month: 1 })
    expect(offsetPart(leapDay, 'day', 30, 2020, 2030)).toEqual({ ...leapDay, day: 1 })
    expect(offsetPart(first, 'day', -1, 2020, 2030)).toEqual({ ...first, day: 31 })
  })

  it('年列在上下界停下，单年范围不动', () => {
    expect(offsetPart(leapDay, 'year', 10, 2020, 2025)).toEqual({ year: 2025, month: 2, day: 28 })
    expect(offsetPart(leapDay, 'year', -10, 2020, 2025)).toEqual({ ...leapDay, year: 2020 })
    expect(offsetPart(leapDay, 'year', 1, 2024, 2024)).toEqual(leapDay)
  })
})
