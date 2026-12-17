<script lang="ts">
/**
 * 日期选择器内部的单列滚轮。对应 winui3/release/2.7.1-experimental
 * src/dxaml/phone/lib/LoopingSelector_Partial.cpp 与
 * src/controls/dev/CommonStyles/DateTimePickerFlyout_themeresources.xaml。
 * 按当前值前后各绘制 4 项，足以覆盖 398 高度中除去操作栏后的可见范围。
 * 交互焦点始终在列上，避免滚动、更换月份或收至月末时销毁焦点所在的节点。
 */
import type { DatePart, DateParts } from './date'

interface DateWheelProps {
  date: DateParts
  part: DatePart
  minYear: number
  maxYear: number
  label: string
  previousLabel: string
  nextLabel: string
  formatPart: (part: DatePart, value: number) => string
}
</script>

<script setup lang="ts">
import { FluentIconChevronDown12Regular, FluentIconChevronUp12Regular } from '@fluere-vue/icons'
import { computed, ref } from 'vue'
import { useFocusVisual } from '../focus-visual/use-focus-visual'
import { useSpinRepeat } from '../number-box/use-spin-repeat'
import { offsetPart, partBounds, setPart } from './date'

const props = defineProps<DateWheelProps>()
const emit = defineEmits<{
  select: [date: DateParts]
  move: [direction: number]
  accept: []
}>()
const wheel = ref<HTMLElement | null>(null)
const focusVisual = useFocusVisual()
const current = computed(() => props.date[props.part])
const bounds = computed(() => partBounds(props.date, props.part, props.minYear, props.maxYear))
const offsetDate = (offset: number) =>
  offsetPart(props.date, props.part, offset, props.minYear, props.maxYear)
const offsets = [-4, -3, -2, -1, 0, 1, 2, 3, 4]
const rows = computed(() =>
  offsets.map((offset) => {
    const value = offsetDate(offset)[props.part]
    // 年份不循环，越界行保留空位，不能重复显示起止年份。
    if (props.part === 'year' && value !== current.value + offset) {
      return null
    }
    return props.formatPart(props.part, value)
  }),
)

const step = (offset: number): void => {
  emit('select', offsetDate(offset))
}
const atBoundary = (offset: number): boolean =>
  props.part === 'year' && current.value === (offset < 0 ? props.minYear : props.maxYear)
const repeat = (offset: number) =>
  useSpinRepeat({ onTrigger: () => step(offset), isDisabled: () => atBoundary(offset) })
const startRepeat = (controller: ReturnType<typeof useSpinRepeat>): void => {
  wheel.value?.focus({ preventScroll: true })
  controller.start()
}
const arrows = [
  { offset: -1, icon: FluentIconChevronUp12Regular, repeat: repeat(-1) },
  { offset: 1, icon: FluentIconChevronDown12Regular, repeat: repeat(1) },
]

const rowHeight = (): number =>
  wheel.value?.querySelector('.fui-date-wheel__row')?.getBoundingClientRect().height || 40
const onKeydown = (event: KeyboardEvent): void => {
  const { key, altKey } = event
  if (key === 'Enter' || key === ' ' || (altKey && (key === 'ArrowDown' || key === 'ArrowUp'))) {
    emit('accept')
  } else if (key === 'ArrowUp' || key === 'ArrowDown') {
    step(key === 'ArrowUp' ? -1 : 1)
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    emit('move', key === 'ArrowLeft' ? -1 : 1)
  } else if (key === 'Home' || key === 'End') {
    emit('select', setPart(props.date, props.part, bounds.value[key === 'Home' ? 0 : 1]))
  } else if (key === 'PageUp' || key === 'PageDown') {
    // LoopingSelector::HandlePageDownKeyPress 以半个视口为一页。
    const page = Math.max(1, Math.round((wheel.value?.clientHeight ?? 0) / rowHeight() / 2))
    step(key === 'PageUp' ? -page : page)
  } else {
    return
  }
  event.preventDefault()
}

// 传统鼠标滚轮每次一步；触控板的连续小位移累积至一行再滚动。
let accumulated = 0
let lastWheelTime = -Infinity
const onWheel = (event: WheelEvent): void => {
  if (!event.deltaY || event.ctrlKey) {
    return
  }
  event.preventDefault()
  wheel.value?.focus({ preventScroll: true })
  if (
    event.timeStamp - lastWheelTime > 150 ||
    event.deltaMode !== 0 ||
    Math.abs(event.deltaY) >= rowHeight()
  ) {
    accumulated = 0
    step(Math.sign(event.deltaY))
  } else {
    accumulated += event.deltaY
    if (Math.abs(accumulated) >= rowHeight()) {
      step(Math.sign(accumulated))
      accumulated -= Math.sign(accumulated) * rowHeight()
    }
  }
  lastWheelTime = event.timeStamp
}

// 在按下的那一行捕获指针，保留点选的 click 目标。触屏默认也由该行捕获，
// 若拖动中转移到父级，原行冒泡的 lostpointercapture 会过早结束拖动。
let drag: { id: number; y: number; height: number } | null = null
let dragged = false
const beginDrag = (event: PointerEvent): void => {
  if (event.button !== 0 || !event.isPrimary) {
    return
  }
  dragged = false
  if (event.target instanceof Element) {
    event.target.setPointerCapture?.(event.pointerId)
  }
  drag = { id: event.pointerId, y: event.clientY, height: rowHeight() }
  wheel.value?.focus({ preventScroll: true })
}
const moveDrag = (event: PointerEvent): void => {
  if (drag?.id !== event.pointerId) {
    return
  }
  const offset = Math.round((drag.y - event.clientY) / drag.height)
  if (offset) {
    dragged = true
    drag.y -= offset * drag.height
    step(offset)
  }
}
</script>

<template>
  <div
    class="fui-date-wheel"
    :data-part="part"
    @wheel="onWheel"
  >
    <div
      ref="wheel"
      role="spinbutton"
      class="fui-date-wheel__viewport"
      :class="focusVisual.class"
      tabindex="0"
      :data-part="part"
      :aria-label="label"
      :aria-valuemin="bounds[0]"
      :aria-valuemax="bounds[1]"
      :aria-valuenow="current"
      :aria-valuetext="formatPart(part, current)"
      @keydown="onKeydown"
      @pointerdown="beginDrag"
      @pointermove="moveDrag"
      @pointerup="drag = null"
      @pointercancel="drag = null"
      @lostpointercapture="drag = null"
    >
      <span
        v-for="(offset, index) in offsets"
        :key="offset"
        aria-hidden="true"
        class="fui-date-wheel__row"
        :data-selected="offset === 0 || undefined"
        :data-empty="!rows[index] || undefined"
        @click="!dragged && rows[index] && step(offset)"
        >{{ rows[index] }}</span
      >
    </div>
    <button
      v-for="arrow in arrows"
      :key="arrow.offset"
      class="fui-date-wheel__arrow"
      type="button"
      tabindex="-1"
      :aria-label="`${label} ${arrow.offset < 0 ? previousLabel : nextLabel}`"
      :disabled="atBoundary(arrow.offset)"
      @pointerdown.left.prevent="startRepeat(arrow.repeat)"
      @pointerup="arrow.repeat.stop"
      @pointerleave="arrow.repeat.stop"
      @pointercancel="arrow.repeat.stop"
      @click="!$event.detail && step(arrow.offset)"
    >
      <component
        :is="arrow.icon"
        aria-hidden="true"
      />
    </button>
  </div>
</template>

<style scoped>
.fui-date-wheel {
  position: relative;
  min-width: 0;
  min-height: 0;
}
.fui-date-wheel__viewport {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  cursor: pointer;
}
/* 焦点环向内画，避免被面板的圆角裁掉。 */
.fui-date-wheel__viewport.fui-focus-visual:focus-visible {
  outline-offset: calc(-1 * var(--strokeWidthThicker));
  box-shadow: inset 0 0 0 var(--strokeWidthThin) var(--colorStrokeFocus1);
}
/* LoopingSelectorItemMargin=4,2,4,2；ContentPresenter 左右各 2。
   用透明边框保留整行点击区域。 */
.fui-date-wheel__row {
  box-sizing: border-box;
  flex: 0 0 var(--fui-date-picker-row);
  align-content: center;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: solid transparent;
  border-width: var(--spacingVerticalXXS) var(--spacingHorizontalXS);
  border-radius: var(--borderRadiusXLarge);
  background-clip: padding-box;
}
.fui-date-wheel[data-part='month'] .fui-date-wheel__row {
  text-align: start;
  padding-inline-start: var(--spacingHorizontalSNudge);
}
/* TextOnAccentAAFillColorPrimary → 亮色白字，暗色深色字。 */
.fui-date-wheel__row[data-selected] {
  color: var(--colorNeutralForegroundInverted2);
}
.fui-date-wheel__row[data-empty] {
  cursor: default;
}
.fui-date-wheel__row:not([data-empty], [data-selected]):hover {
  background-color: var(--colorSubtleBackgroundHover);
}
.fui-date-wheel__row:not([data-empty], [data-selected]):active {
  background-color: var(--colorSubtleBackgroundPressed);
}

/* LoopingSelectorUpDownButtonHeight=34，导航字形 8，鼠标悬停时出现。 */
.fui-date-wheel__arrow {
  --fui-date-picker-arrow-height: 34px;
  position: absolute;
  inset-inline: 0;
  display: none;
  place-items: center;
  height: var(--fui-date-picker-arrow-height);
  padding: 0;
  border: none;
  background: var(--colorNeutralCardBackground);
  color: inherit;
  cursor: pointer;
}
.fui-date-wheel__arrow:first-of-type {
  top: 0;
}
.fui-date-wheel__arrow:last-of-type {
  bottom: 0;
}
.fui-date-wheel__arrow svg {
  width: var(--spacingHorizontalS);
  height: var(--spacingVerticalS);
}
@media (hover: hover) and (min-height: 240px) {
  .fui-date-wheel:hover .fui-date-wheel__arrow:enabled {
    display: grid;
  }
}
.fui-date-wheel__arrow:hover {
  background: var(--colorSubtleBackgroundHover);
}
.fui-date-wheel__arrow:active {
  background: var(--colorSubtleBackgroundPressed);
}
@media (forced-colors: active) {
  .fui-date-wheel__row[data-selected] {
    color: HighlightText;
  }
}
</style>
