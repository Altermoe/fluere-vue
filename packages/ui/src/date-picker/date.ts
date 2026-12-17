/**
 * DatePicker 的公历运算。只处理年月日，避免 Date 自动进位、时区偏移与 0–99 年重映射。
 *
 * 对照 WinUI Gallery v3.1.0 使用的 microsoft-ui-xaml
 * winui3/release/2.7.1-experimental（b237d09）
 * src/dxaml/phone/lib/DatePickerFlyoutPresenter_Partial.cpp
 * - GetDateFromIndices 在切换年或月时保留原日，超出新月份范围则收至月末。
 * - 三列 LoopingSelector 中仅年份显式关闭 ShouldLoop。
 */
export interface DateParts {
  year: number
  month: number
  day: number
}

export type DatePart = keyof DateParts

export const daysInMonth = (year: number, month: number): number => {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    return leap ? 29 : 28
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** 只接受 YYYY-MM-DD，年份范围为 0001–9999。 */
export const parseDate = (value: string | null | undefined): DateParts | null => {
  const fields = value?.match(/^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/)?.groups
  if (!fields) {
    return null
  }
  const year = Number(fields.year)
  const month = Number(fields.month)
  const day = Number(fields.day)
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return null
  }
  return { year, month, day }
}

export const formatDate = ({ year, month, day }: DateParts): string =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

/** 将某列改为该列内的合法值，并同步更新日列。 */
export const setPart = (date: DateParts, part: DatePart, value: number): DateParts => {
  const next = { ...date, [part]: value }
  next.day = Math.min(next.day, daysInMonth(next.year, next.month))
  return next
}

// oxlint-disable-next-line max-params -- 两个列运算保留相同的 minYear、maxYear 边界参数。
export const partBounds = (
  date: DateParts,
  part: DatePart,
  minYear: number,
  maxYear: number,
): [number, number] => {
  if (part === 'year') {
    return [minYear, maxYear]
  }
  return [1, part === 'month' ? 12 : daysInMonth(date.year, date.month)]
}

/** 月、日独立回绕，不向相邻列进位。负偏移也允许跨越多圈。 */
// oxlint-disable-next-line max-params -- 与 partBounds 共用相同的末两个边界参数。
export const offsetPart = (
  date: DateParts,
  part: DatePart,
  offset: number,
  minYear: number,
  maxYear: number,
): DateParts => {
  const [min, max] = partBounds(date, part, minYear, maxYear)
  const value = date[part] + offset
  const size = max - min + 1
  const next =
    part === 'year'
      ? Math.min(max, Math.max(min, value))
      : min + ((((value - min) % size) + size) % size)
  return setPart(date, part, next)
}
