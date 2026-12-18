/**
 * WinUI Gallery v3.1.0 → microsoft-ui-xaml winui3/release/2.7.1-experimental（b237d09）
 * src/dxaml/phone/lib/DatePickerFlyout_Partial.cpp 的 GetDefault*Format 分别返回
 * year.full、{month.full} 和 day。DatePickerFlyoutPresenter_Partial.cpp 的 GetOrder
 * 从「day month.full year」的本地化模式推导列序，不受各列的格式影响。
 * Web 端用 Intl 提供月份、星期与列序，支持常用公历模板，不解析整个 Windows 格式语言。
 */
import type { FluereLocale } from '@fluere-vue/utils'
import type { DatePart, DateParts } from './date'

interface DateFormats {
  yearFormat?: string
  monthFormat?: string
  dayFormat?: string
}

type Render = (date: DateParts) => string

const twoDigits = (value: number): string => String(value).padStart(2, '0')

// 格式器只在语种或模板变化时创建。滚轮渲染时直接查表，不逐行创建 Intl 实例。
function monthName(locale: FluereLocale, month: 'long' | 'short'): Render {
  const formatter = new Intl.DateTimeFormat(locale, { month, timeZone: 'UTC' })
  const names = Array.from({ length: 12 }, (_, index) => formatter.format(Date.UTC(2000, index)))
  return (date) => names[date.month - 1]!
}

function weekdayName(locale: FluereLocale, weekday: 'long' | 'short'): Render {
  const formatter = new Intl.DateTimeFormat(locale, { weekday, timeZone: 'UTC' })
  return ({ year, month, day }) => {
    // Date.UTC 会将 1–99 年映射到 1901–1999 年。用 UTC setter 一次写入完整公历日期。
    const date = new Date(0)
    date.setUTCFullYear(year, month - 1, day)
    return formatter.format(date)
  }
}

const fullYear: Render = (date) => String(date.year)
const shortYear: Render = (date) => twoDigits(date.year % 100)
const dayNumber: Render = (date) => String(date.day)

function fieldFormats(locale: FluereLocale) {
  const month = monthName(locale, 'long')
  const weekday = weekdayName(locale, 'long')
  return new Map<string, Render>([
    ['year', fullYear],
    ['year.full', fullYear],
    ['year.abbreviated', shortYear],
    ['year.abbreviated(2)', shortYear],
    ['month', month],
    ['month.full', month],
    ['month.abbreviated', monthName(locale, 'short')],
    ['month.integer', (date) => String(date.month)],
    ['month.integer(2)', (date) => twoDigits(date.month)],
    ['day', dayNumber],
    ['day.integer', dayNumber],
    ['day.integer(2)', (date) => twoDigits(date.day)],
    ['dayofweek', weekday],
    ['dayofweek.full', weekday],
    ['dayofweek.abbreviated', weekdayName(locale, 'short')],
  ])
}

/** 单字段可省略花括号。模板里保留字段之间的字面文本，格式无效则整列回退。 */
function compile(fields: ReadonlyMap<string, Render>, part: DatePart, pattern?: string): Render {
  const fallback = fields.get(part)!
  if (!pattern || typeof pattern !== 'string') {
    return fallback
  }
  const chunks = pattern.split(/\{(?<field>[^{}]*)\}/u)
  if (chunks.length === 1) {
    return fields.get(pattern) ?? fallback
  }
  const segments: Render[] = []
  for (const [index, text] of chunks.entries()) {
    if (index % 2 === 0) {
      if (text.includes('{') || text.includes('}')) {
        return fallback
      }
      if (text) {
        segments.push(() => text)
      }
    } else {
      const render = fields.get(text)
      if (!render) {
        return fallback
      }
      segments.push(render)
    }
  }
  return (date) => segments.map((render) => render(date)).join('')
}

export function createDateFormatter(locale: FluereLocale, options: DateFormats = {}) {
  const formatter = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
  const order = formatter
    .formatToParts(0)
    .map(({ type }) => type)
    .filter((type): type is DatePart => type === 'year' || type === 'month' || type === 'day')
  const fields = fieldFormats(locale)
  const formats = {
    year: compile(fields, 'year', options.yearFormat),
    month: compile(fields, 'month', options.monthFormat),
    day: compile(fields, 'day', options.dayFormat),
  }
  return { order, formatPart: (part: DatePart, date: DateParts) => formats[part](date) }
}
