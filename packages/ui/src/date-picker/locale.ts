import type { ComponentLocaleSlice } from '@fluere-vue/hooks'

/** 日期列的占位符同时用作滚轮的可访问名。 */
export const datePickerLocale: ComponentLocaleSlice = {
  zhHans: {
    choose: '选择日期',
    year: '年',
    month: '月',
    day: '日',
    accept: '确认日期',
    dismiss: '取消',
    previous: '上一项',
    next: '下一项',
  },
  en: {
    choose: 'Choose a date',
    year: 'Year',
    month: 'Month',
    day: 'Day',
    accept: 'Confirm date',
    dismiss: 'Cancel',
    previous: 'Previous',
    next: 'Next',
  },
}
