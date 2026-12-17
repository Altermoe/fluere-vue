---
title: Date Picker 日期选择器
description: 使用滚轮选择公历日期，限制可选年份，或只显示月份和日期。确认后通过 v-model 获取 YYYY-MM-DD 格式的值。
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

将绑定值设为 `null` 即可清空。日期格式错误、日期不存在或年份超出范围时，选择器也会显示空值。打开空的选择器时，滚轮从本地当天开始，年份超出范围时取最近的可选年份。

## 限制年份和隐藏列

`minYear` 和 `maxYear` 均包含在可选范围内。年份到达边界就会停止，月和日可以各自循环。例如从 12 月滚到 1 月时，年份保持不变。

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

## 操作方式

| 操作                               | 效果                         |
| ---------------------------------- | ---------------------------- |
| 触发按钮上按 Alt + ↑ / ↓           | 打开选择器                   |
| 点击某一项、上下拖动或滚动鼠标滚轮 | 调整所在列                   |
| ↑ / ↓                              | 调整当前列的值               |
| ← / →                              | 将焦点移到相邻的可见列       |
| Home / End                         | 跳到当前列的第一项或最后一项 |
| Page Up / Page Down                | 向前或向后滚动半个视口       |
| 在滚轮上按 Enter 或空格            | 确认日期并关闭面板           |
| Esc                                | 放弃修改并关闭面板           |

## API

### `FluereDatePicker`

| 属性           | 类型             | 默认值                        | 说明                                         |
| -------------- | ---------------- | ----------------------------- | -------------------------------------------- |
| `modelValue`   | `string \| null` | `undefined`                   | 受控日期（`v-model`），省略时由组件管理      |
| `defaultValue` | `string \| null` | `null`                        | 非受控初始日期                               |
| `minYear`      | `number`         | 当年 − 100                    | 最早可选年份，取 1 至 9999 的整数            |
| `maxYear`      | `number`         | 当年 + 100                    | 最晚可选年份，取 1 至 9999 的整数            |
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
| `change`            | `{ value: string, previousValue: string \| null }` | 日期变更时提供新值和上次确认的值 |
| `update:open`       | `boolean`                                          | 请求展开或关闭面板               |

## 规格来源

WinUI 3 Gallery `v3.1.0` 使用的 `microsoft-ui-xaml` 版本为 `winui3/release/2.7.1-experimental`（`b237d09`）。本组件采用公历日期字符串，未提供 WinUI 的其他历法和自定义日期格式。

- `src/controls/dev/CommonStyles/DatePicker_themeresources.xaml` 定义了触发按钮、滚轮选中行和确认区的布局。
- `src/dxaml/phone/lib/DatePickerFlyoutPresenter_Partial.cpp` 中的 `GetDateFromIndices` 处理年月变化后的日期调整。
- `src/dxaml/phone/lib/DatePickerFlyout_Partial.cpp` 中的 `OnConfirmedImpl` 负责确认选中的日期。
