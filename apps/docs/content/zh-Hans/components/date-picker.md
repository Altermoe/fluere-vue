---
title: Date Picker 日期选择器
description: 滑动滚轮选择公历日期，自定义列格式或限制可选年份。确认后通过 v-model 获取 YYYY-MM-DD 格式的值。
nav:
  title: Date Picker 日期选择器
---

# Date Picker 日期选择器

`FluereDatePicker` 用滚轮选择一个公历日期。简体中文按年、月、日排列，英文按月、日、年排列。`v-model` 始终使用 `YYYY-MM-DD` 字符串，空值用 `null` 表示。

## 选择和清空日期

试着把年份从 2024 调到 2025。由于 2025 年 2 月只有 28 天，日列会自动调整到 28 日。点击对勾确认后，示例下方的日期才会更新。

::demo-block{title="选择入住日期"}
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
    header="入住日期"
    locale="zh-Hans"
  />
  <FluereButton
    size="small"
    :disabled="date === null"
    @click="date = null"
  >
    清空日期
  </FluereButton>
  <span role="status">{{ date === null ? '尚未选择日期' : '已选日期 ' + date }}</span>
</template>
```

::

按 Esc、点击叉号或点击面板外部都会放弃本次修改。只有确认的日期与原值不同时，组件才会触发 `update:modelValue` 和 `change`。

将绑定值设为 `null` 即可清空。格式错误或不存在的日期也会显示为空。打开空的选择器时，滚轮从本地当天开始，确认前不会写入日期。

## 限制年份和隐藏列

`minYear` 和 `maxYear` 均包含在可选范围内。年份到达边界就会停止，月和日可以各自循环。例如从 12 月滚到 1 月时，年份保持不变。

如果传入的有效日期早于可选范围，选择器会显示最早年份的 1 月 1 日。晚于范围时则显示最晚年份的 12 月 31 日。打开空的选择器时，如果当天超出范围，滚轮也会从相应的边界日期开始。

设置了 `name` 时，原生表单提交的是选择器显示的日期。只有用户确认后，组件才会更新 `v-model`。例如，`minYear` 为 `2024`，绑定值为 `2023-12-15` 时，表单会提交 `2024-01-01`。即使用户直接确认这个日期，也会触发 `change`，其中 `previousValue` 为 `2023-12-15`。

设置 `:year-visible="false"` 可以只显示月和日。绑定值仍包含年份，示例中的每年提醒使用闰年 2024，因此可以选择 2 月 29 日。

::demo-block{title="限定年份、隐藏年份和禁用"}
#preview
:DatePickerStatesDemo
#code

```vue
<FluereDatePicker
  header="入学日期"
  description="可选年份为 2023 至 2027 年。"
  :min-year="2023"
  :max-year="2027"
/>
<FluereDatePicker header="每年提醒日期" default-value="2024-12-25" :year-visible="false" />
<FluereDatePicker header="上次更新日期" default-value="2024-03-01" disabled />
```

::

当年份范围无效或三列全部隐藏时，选择器会禁用。禁用的选择器不参与表单提交。

## 自定义列格式

`yearFormat`、`monthFormat` 和 `dayFormat` 同时控制触发按钮与滚轮的文字。下面的示例用两位数字显示月份和日期，并在日期旁显示星期。确认后，绑定值仍是 `YYYY-MM-DD`。

示例的初始日期是 2024 年 1 月 31 日。试着滑动月份滚轮，一次从 1 月滑到 3 月。经过 2 月时，日列不会跳到 29 日，最后选中的是 3 月 31 日。如果滚轮停在 2 月，日列才会调整到 29 日。

::demo-block{title="显示星期和两位数日期"}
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
    header="预约日期"
    locale="zh-Hans"
    year-format="year.full"
    month-format="month.integer(2)"
    day-format="{day.integer(2)} {dayofweek.abbreviated}"
  />
  <span role="status">绑定值 {{ date }}</span>
</template>
```

::

单个格式可以直接填写，例如 `month.abbreviated`。组合多个字段或附加文字时，用花括号包住每个字段，例如 `{year.full}年`。无法识别的格式会回退到该列的默认格式。

| 字段 | 支持的格式                                                                      |
| ---- | ------------------------------------------------------------------------------- |
| 年   | `year`、`year.full`、`year.abbreviated`、`year.abbreviated(2)`                  |
| 月   | `month`、`month.full`、`month.abbreviated`、`month.integer`、`month.integer(2)` |
| 日   | `day`、`day.integer`、`day.integer(2)`                                          |
| 星期 | `dayofweek`、`dayofweek.full`、`dayofweek.abbreviated`                          |

## 操作方式

| 操作                         | 效果                                     |
| ---------------------------- | ---------------------------------------- |
| 触发按钮上按 Alt + ↑ / ↓     | 打开选择器                               |
| 点击某一项                   | 将这一项移到高亮行                       |
| 上下滑动或拖动               | 滚轮跟随手指或指针，松手后自动对齐到一行 |
| 快速滑动                     | 松手后惯性滚动，停下时自动对齐           |
| 滚动鼠标滚轮或按住列上的箭头 | 连续调整当前列                           |
| ↑ / ↓                        | 调整当前列的值                           |
| ← / →                        | 将焦点移到相邻的可见列，RTL 下方向相反   |
| Home / End                   | 跳到当前列的第一项或最后一项             |
| Page Up / Page Down          | 向前或向后滚动半个视口                   |
| 在滚轮上按 Enter 或空格      | 确认日期并关闭面板                       |
| 在面板内按 Alt + ↑ / ↓       | 确认日期并关闭面板                       |
| Esc                          | 放弃修改并关闭面板                       |

## API

### `FluereDatePicker`

| 属性           | 类型             | 默认值                        | 说明                                         |
| -------------- | ---------------- | ----------------------------- | -------------------------------------------- |
| `modelValue`   | `string \| null` | `undefined`                   | 受控日期（`v-model`），省略时由组件管理      |
| `defaultValue` | `string \| null` | `null`                        | 非受控初始日期                               |
| `minYear`      | `number`         | 当年 − 100                    | 最早可选年份，取 1 至 9999 的整数            |
| `maxYear`      | `number`         | 当年 + 100                    | 最晚可选年份，取 1 至 9999 的整数            |
| `yearFormat`   | `string`         | `'year.full'`                 | 年列的显示格式                               |
| `monthFormat`  | `string`         | `'{month.full}'`              | 月列的显示格式                               |
| `dayFormat`    | `string`         | `'day'`                       | 日列的显示格式                               |
| `yearVisible`  | `boolean`        | `true`                        | 显示年列                                     |
| `monthVisible` | `boolean`        | `true`                        | 显示月列                                     |
| `dayVisible`   | `boolean`        | `true`                        | 显示日列                                     |
| `open`         | `boolean`        | `undefined`                   | 受控展开状态（`v-model:open`）               |
| `defaultOpen`  | `boolean`        | `false`                       | 非受控初始展开状态                           |
| `disabled`     | `boolean`        | `false`                       | 禁用选择器                                   |
| `header`       | `string`         | —                             | 控件上方的标题                               |
| `label`        | `string`         | —                             | 可访问名称，无可见标题时建议提供             |
| `description`  | `string`         | —                             | 控件下方的说明                               |
| `name`         | `string`         | —                             | 原生表单提交日期时使用的字段名               |
| `locale`       | `string`         | 继承 Provider，默认 `zh-Hans` | 设置列顺序与内置文案，支持 `zh-Hans` 和 `en` |

| 事件                | 载荷                                               | 说明                             |
| ------------------- | -------------------------------------------------- | -------------------------------- |
| `update:modelValue` | `string`                                           | 确认后的日期                     |
| `change`            | `{ value: string, previousValue: string \| null }` | 日期变更时提供新值和确认前的原值 |
| `update:open`       | `boolean`                                          | 请求展开或关闭面板               |

## 规格来源

WinUI 3 Gallery `v3.1.0` 使用的 `microsoft-ui-xaml` 版本为 `winui3/release/2.7.1-experimental`（`b237d09`）。本组件使用公历，支持上表列出的常用 WinUI 日期格式。

- `src/dxaml/phone/lib/LoopingSelector_Partial.cpp` 的 `OnViewChanged` 在滚轮停稳后更新选中项。
- `src/controls/dev/CommonStyles/DatePicker_themeresources.xaml` 定义了触发按钮、滚轮选中行和确认区的布局。
- `src/dxaml/phone/lib/DatePickerFlyoutPresenter_Partial.cpp` 中的 `GetDateFromIndices` 处理年月变化后的日期调整。
- `src/dxaml/phone/lib/DatePickerFlyout_Partial.cpp` 中的 `OnConfirmedImpl` 负责确认选中的日期。
