---
title: Date Picker
description: Pick a Gregorian date with scroll wheels, customize the display format, and limit the available years. Read the confirmed date as YYYY-MM-DD with v-model.
nav:
  title: Date Picker
---

# Date Picker

`FluereDatePicker` lets you choose a Gregorian date with scroll wheels. English displays month, day, and year. Simplified Chinese displays year, month, and day. In both languages, `v-model` holds a `YYYY-MM-DD` string or `null` for an empty field.

## Select and clear a date

Try changing the year from 2024 to 2025. February 2025 has only 28 days, so the day wheel moves to 28. The date below the picker updates when you select the check mark to confirm.

::demo-block{title="Choose a check-in date"}
#preview
:DatePickerBasicDemo
#code

```vue
<script setup lang="ts">
import { FluereButton, FluereDatePicker } from '@fluere-vue/ui'
import { ref } from 'vue'

const date = ref<string | null>('2024-02-29')
</script>

<template>
  <FluereDatePicker
    v-model="date"
    header="Check-in date"
    locale="en"
  />
  <FluereButton
    size="small"
    :disabled="date === null"
    @click="date = null"
  >
    Clear date
  </FluereButton>
  <span role="status">{{ date === null ? 'No date selected' : 'Selected date ' + date }}</span>
</template>
```

::

Press Esc, select the X, or click outside the panel to discard your edits. The picker emits `update:modelValue` and `change` only when you confirm a different date.

Set the bound value to `null` to clear the field. Malformed strings and nonexistent dates also leave the field empty. Opening an empty picker starts at today's local date. The value stays empty until you confirm.

## Limit years and hide columns

The year wheel stops at `minYear` and `maxYear`, both inclusive. The month and day wheels wrap independently. For example, scrolling from December to January keeps the same year.

If a valid date falls before the allowed range, the picker displays January 1 of the earliest year. For dates after the range, it displays December 31 of the latest year. If today is outside the range, an empty picker opens at the nearest allowed date.

When you set `name`, a native form submits the date shown by the picker. The picker updates `v-model` only on confirmation. For example, with `minYear` set to `2024` and a bound value of `2023-12-15`, the form submits `2024-01-01`. Confirming the displayed date without moving the wheels still emits `change` with `previousValue` set to `2023-12-15`.

Set `:year-visible="false"` to show just the month and day. The bound value still includes the year. The annual reminder below uses 2024, a leap year, so you can select February 29.

::demo-block{title="Year limits, hidden year, and disabled state"}
#preview
:DatePickerStatesDemo
#code

```vue
<FluereDatePicker
  locale="en"
  header="Enrollment date"
  description="Choose a year from 2023 to 2027."
  :min-year="2023"
  :max-year="2027"
/>
<FluereDatePicker
  locale="en"
  header="Annual reminder"
  default-value="2024-12-25"
  :year-visible="false"
/>
<FluereDatePicker locale="en" header="Last updated" default-value="2024-03-01" disabled />
```

::

An invalid year range or hiding all three columns disables the picker. Disabled pickers are excluded from form submissions.

## Format the columns

`yearFormat`, `monthFormat`, and `dayFormat` set the text on both the trigger and the wheels. The example below uses two digits for the month and day and shows an abbreviated weekday. The bound value keeps its `YYYY-MM-DD` format.

The example starts on January 31, 2024. Swipe the month wheel from January to March in one gesture. The day stays at 31 as you pass February, so you land on March 31. If you stop at February, the day adjusts to 29.

::demo-block{title="Show the weekday and two-digit dates"}
#preview
:DatePickerFormatDemo
#code

```vue
<script setup lang="ts">
import { FluereDatePicker } from '@fluere-vue/ui'
import { ref } from 'vue'

const date = ref('2024-01-31')
</script>

<template>
  <FluereDatePicker
    v-model="date"
    header="Appointment date"
    locale="en"
    year-format="year.full"
    month-format="month.integer(2)"
    day-format="{day.integer(2)} {dayofweek.abbreviated}"
  />
  <span role="status">Bound value {{ date }}</span>
</template>
```

::

For a single field, use a format such as `month.abbreviated`. To combine fields or add text, wrap each field in braces, as in `{day.integer(2)} ({dayofweek.abbreviated})`. Unrecognized formats fall back to the column default.

| Field   | Supported formats                                                               |
| ------- | ------------------------------------------------------------------------------- |
| Year    | `year`, `year.full`, `year.abbreviated`, `year.abbreviated(2)`                  |
| Month   | `month`, `month.full`, `month.abbreviated`, `month.integer`, `month.integer(2)` |
| Day     | `day`, `day.integer`, `day.integer(2)`                                          |
| Weekday | `dayofweek`, `dayofweek.full`, `dayofweek.abbreviated`                          |

## Controls

| Action                                        | Result                                                                |
| --------------------------------------------- | --------------------------------------------------------------------- |
| Alt + ↑ / ↓ on the trigger                    | Open the picker                                                       |
| Click or tap an item                          | Center the item in the highlighted row                                |
| Swipe or drag vertically                      | Move the wheel and snap to a row on release                           |
| Flick                                         | Keep scrolling after release and snap to a row when the wheel stops   |
| Scroll the mouse wheel or hold a column arrow | Step through the values in that column                                |
| ↑ / ↓                                         | Change the value in the focused column                                |
| ← / →                                         | Move focus to the adjacent visible column. Directions reverse in RTL. |
| Home / End                                    | Jump to the first or last item in this column                         |
| Page Up / Page Down                           | Scroll half a page up or down                                         |
| Enter or Space on a wheel                     | Confirm the date and close the panel                                  |
| Alt + ↑ / ↓ anywhere in the panel             | Confirm the date and close the panel                                  |
| Esc                                           | Discard edits and close the panel                                     |

## API

### `FluereDatePicker`

| Prop           | Type             | Default                      | Description                                                    |
| -------------- | ---------------- | ---------------------------- | -------------------------------------------------------------- |
| `modelValue`   | `string \| null` | `undefined`                  | Controlled date (`v-model`). Omit for an uncontrolled picker.  |
| `defaultValue` | `string \| null` | `null`                       | Initial uncontrolled date                                      |
| `minYear`      | `number`         | Current year − 100           | Earliest selectable year, an integer from 1 to 9999            |
| `maxYear`      | `number`         | Current year + 100           | Latest selectable year, an integer from 1 to 9999              |
| `yearFormat`   | `string`         | `'year.full'`                | Year display format                                            |
| `monthFormat`  | `string`         | `'{month.full}'`             | Month display format                                           |
| `dayFormat`    | `string`         | `'day'`                      | Day display format                                             |
| `yearVisible`  | `boolean`        | `true`                       | Show the year column                                           |
| `monthVisible` | `boolean`        | `true`                       | Show the month column                                          |
| `dayVisible`   | `boolean`        | `true`                       | Show the day column                                            |
| `open`         | `boolean`        | `undefined`                  | Controlled panel visibility (`v-model:open`)                   |
| `defaultOpen`  | `boolean`        | `false`                      | Initial panel visibility when uncontrolled                     |
| `disabled`     | `boolean`        | `false`                      | Disable the picker                                             |
| `header`       | `string`         | —                            | Heading above the control                                      |
| `label`        | `string`         | —                            | Accessible name. Supply this when there is no visible heading. |
| `description`  | `string`         | —                            | Help text below the control                                    |
| `name`         | `string`         | —                            | Field name for native form submission                          |
| `locale`       | `string`         | Provider locale or `zh-Hans` | Column order and built-in text. Supports `zh-Hans` and `en`.   |

| Event               | Payload                                            | Description                                   |
| ------------------- | -------------------------------------------------- | --------------------------------------------- |
| `update:modelValue` | `string`                                           | Confirmed date                                |
| `change`            | `{ value: string, previousValue: string \| null }` | New and previous values when the date changes |
| `update:open`       | `boolean`                                          | Request to open or close the panel            |

## Specification sources

WinUI 3 Gallery `v3.1.0` uses `microsoft-ui-xaml` tag `winui3/release/2.7.1-experimental` (`b237d09`). The picker supports the Gregorian calendar and the WinUI date formats listed above.

- `OnViewChanged` in `src/dxaml/phone/lib/LoopingSelector_Partial.cpp` updates the selected item when the wheel stops.
- `src/controls/dev/CommonStyles/DatePicker_themeresources.xaml` defines the trigger, highlighted row, and confirmation area.
- `GetDateFromIndices` in `src/dxaml/phone/lib/DatePickerFlyoutPresenter_Partial.cpp` adjusts the day when the month or year changes.
- `OnConfirmedImpl` in `src/dxaml/phone/lib/DatePickerFlyout_Partial.cpp` commits the selected date.
