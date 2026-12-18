<script lang="ts">
/**
 * WinUI Gallery v3.1.0 → winui3/release/2.7.1-experimental (b237d09)
 * src/dxaml/phone/lib/LoopingSelector_Partial.cpp 的 Balance 复用可见区附近的行。
 * 最大视口 355px，40px 一行。中心两侧各保留五项，滚过半行时也不露白。
 * 行节点按相对位置复用，滚动时不移除正在捕获指针的元素。
 * Chromium 375×700 模拟触屏，CDP touchMove 上移 17px 时暂停，读取 strip 的
 * DOMMatrix.m42 为 -17，文字在固定高亮边缘变色。继续至 80px 停留再抬手，
 * 从 2024-01-31 得到 2024-03-31。鼠标按住翻页箭头 60ms，svg.scale 为 0.875。
 */
import type { DatePart, DateParts } from './date'

interface DateWheelProps {
  getDate: () => DateParts
  revision: number
  part: DatePart
  minYear: number
  maxYear: number
  label: string
  previousLabel: string
  nextLabel: string
  formatPart: (part: DatePart, date: DateParts) => string
}
</script>

<script setup lang="ts">
import { FluentIconChevronDown12Regular, FluentIconChevronUp12Regular } from '@fluere-vue/icons'
import { computed, ref, watch } from 'vue'
import { useFocusVisual } from '../focus-visual/use-focus-visual'
import { useSpinRepeat } from '../number-box/use-spin-repeat'
import { partBounds, setPart } from './date'
import { useWheelMotion } from './use-wheel-motion'

const props = defineProps<DateWheelProps>()
const emit = defineEmits<{
  select: [value: number, final: boolean]
  activate: []
  move: [direction: number]
  accept: []
}>()
const wheel = ref<HTMLElement | null>(null)
const focusVisual = useFocusVisual()
const hover = ref(false)
const bounds = computed(() => partBounds(props.getDate(), props.part, props.minYear, props.maxYear))
const rowHeight = () =>
  wheel.value?.querySelector('.fui-date-wheel__row')?.getBoundingClientRect().height || 40
const motion = useWheelMotion({
  initial: props.getDate()[props.part],
  bounds: () => bounds.value,
  loop: props.part !== 'year',
  height: rowHeight,
  select: (value, final) => emit('select', value, final),
})
const { center, selected, moving } = motion
const translation = computed(() => ({
  '--fui-date-wheel-shift': `calc(${center.value - motion.position.value} * var(--fui-date-picker-row))`,
}))
const text = (value: number) =>
  props.formatPart(props.part, setPart(props.getDate(), props.part, value))
const offsets = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]
const rows = computed(() =>
  offsets.map((offset) => {
    const index = center.value + offset
    const value = motion.normalize(index)
    return props.part === 'year' && value !== index ? null : text(value)
  }),
)

const activate = (): void => {
  emit('activate')
  wheel.value?.focus({ preventScroll: true })
}
const atBoundary = (offset: number): boolean =>
  props.part === 'year' && selected.value === (offset < 0 ? props.minYear : props.maxYear)
const repeat = (offset: number) =>
  useSpinRepeat({ onTrigger: () => motion.step(offset), isDisabled: () => atBoundary(offset) })
const arrows = [
  { offset: -1, icon: FluentIconChevronUp12Regular, repeat: repeat(-1) },
  { offset: 1, icon: FluentIconChevronDown12Regular, repeat: repeat(1) },
]
const clickArrow = (event: MouseEvent, offset: number): void => {
  if (!event.detail) {
    activate()
    motion.step(offset)
  }
}
const startRepeat = (controller: ReturnType<typeof useSpinRepeat>): void => {
  activate()
  controller.start()
}

const onKeydown = (event: KeyboardEvent): void => {
  const { key } = event
  if (event.defaultPrevented || event.altKey || event.isComposing) {
    return
  }
  if (key === 'Enter' || key === ' ') {
    emit('accept')
  } else if (key === 'ArrowUp' || key === 'ArrowDown') {
    motion.step(key === 'ArrowUp' ? -1 : 1)
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    emit('move', key === 'ArrowLeft' ? -1 : 1)
  } else if (key === 'Home' || key === 'End') {
    motion.goTo(bounds.value[key === 'Home' ? 0 : 1], false)
  } else if (key === 'PageUp' || key === 'PageDown') {
    const page = Math.max(1, Math.round((wheel.value?.clientHeight ?? 0) / rowHeight() / 2))
    motion.step(key === 'PageUp' ? -page : page)
  } else {
    return
  }
  event.preventDefault()
}

// Pointer Events 在单列上统一处理鼠标、触屏和笔。捕获原行，保留轻触的 click 目标。
interface Drag {
  id: number
  height: number
  lastY: number
  lastTime: number
  velocity: number
}
let drag: Drag | undefined = undefined
let dragged = false
const DRAG_THRESHOLD = 4
const RELEASE_PAUSE_MS = 100
const beginDrag = (event: PointerEvent): void => {
  if (event.button !== 0 || !event.isPrimary || drag) {
    return
  }
  if (event.pointerType === 'touch') {
    hover.value = false
  }
  activate()
  dragged = false
  if (event.target instanceof Element) {
    event.target.setPointerCapture?.(event.pointerId)
  }
  drag = {
    id: event.pointerId,
    lastY: event.clientY,
    height: rowHeight(),
    lastTime: event.timeStamp,
    velocity: 0,
  }
  if (moving.value) {
    motion.interrupt()
  }
}
const moveDrag = (event: PointerEvent): void => {
  if (!drag || drag.id !== event.pointerId) {
    return
  }
  const delta = drag.lastY - event.clientY
  if (!dragged && Math.abs(delta) < DRAG_THRESHOLD) {
    return
  }
  dragged = true
  const elapsed = Math.max(1, event.timeStamp - drag.lastTime)
  // 短暂停留或反向时丢弃前一段的速度。只采样滚轮实际消费的位移。
  if (elapsed > RELEASE_PAUSE_MS || delta * drag.velocity < 0) {
    drag.velocity = 0
  }
  const previous = motion.position.value
  motion.pan(delta / drag.height)
  const moved = (motion.position.value - previous) * drag.height
  drag.velocity = moved ? drag.velocity * 0.65 + (moved / elapsed) * 0.35 : 0
  drag.lastY = event.clientY
  drag.lastTime = event.timeStamp
}
const endDrag = (event: PointerEvent): void => {
  if (!drag || drag.id !== event.pointerId) {
    return
  }
  const cancelled = event.type !== 'pointerup'
  const paused = event.timeStamp - drag.lastTime > RELEASE_PAUSE_MS
  const velocity = cancelled || paused ? 0 : drag.velocity
  drag = undefined
  if (cancelled) {
    dragged = true
    motion.settle()
  } else if (dragged || moving.value) {
    motion.release(velocity)
  }
}
const choose = (offset: number): void => {
  if (!dragged) {
    activate()
    motion.goTo(center.value + offset)
  }
  dragged = false
}
const onWheel = (event: WheelEvent): void => {
  if (!event.deltaY || event.ctrlKey || event.metaKey || event.defaultPrevented) {
    return
  }
  event.preventDefault()
  if (drag) {
    return
  }
  activate()
  if (event.deltaMode !== 0 || Math.abs(event.deltaY) >= rowHeight()) {
    motion.step(Math.sign(event.deltaY))
  } else {
    motion.track(event.deltaY)
  }
}
const settle = (): void => {
  for (const arrow of arrows) {
    arrow.repeat.stop()
  }
  if (drag) {
    dragged = true
    drag = undefined
  }
  motion.settle()
}
defineExpose({ part: props.part, settle })

// 父级回写和日列范围变化令原轨迹失效。普通预览不打断本列动画。
watch(
  [
    () => props.revision,
    () => bounds.value[0],
    () => bounds.value[1],
    () => props.getDate()[props.part],
  ],
  ([revision, min, max, value], [oldRevision, oldMin, oldMax]) => {
    if (revision !== oldRevision || min !== oldMin || max !== oldMax) {
      for (const arrow of arrows) {
        arrow.repeat.stop()
      }
      dragged = Boolean(drag)
      drag = undefined
      motion.reset(value)
    } else if (!moving.value) {
      motion.reset(value)
    }
  },
  // 上一列落位可能改变本列范围，须在本次 pointerdown 创建拖动前完成重置。
  { flush: 'sync' },
)
</script>

<template>
  <div
    class="fui-date-wheel"
    :data-part="part"
    :data-hover="hover || undefined"
    @pointerenter="hover = $event.pointerType !== 'touch'"
    @pointerleave="hover = false"
    @wheel="onWheel"
  >
    <div
      ref="wheel"
      role="spinbutton"
      class="fui-date-wheel__viewport"
      :class="focusVisual.class"
      tabindex="0"
      :data-part="part"
      :data-moving="moving || undefined"
      :aria-label="label"
      :aria-valuemin="bounds[0]"
      :aria-valuemax="bounds[1]"
      :aria-valuenow="selected"
      :aria-valuetext="text(selected)"
      @focus="emit('activate')"
      @keydown="onKeydown"
      @pointerdown="beginDrag"
      @pointermove="moveDrag"
      @pointerup="endDrag"
      @pointercancel="endDrag"
      @lostpointercapture="endDrag"
    >
      <div
        class="fui-date-wheel__strip"
        aria-hidden="true"
        :style="translation"
      >
        <span
          v-for="(offset, index) in offsets"
          :key="offset"
          class="fui-date-wheel__row"
          :data-selected="offset === 0 || undefined"
          :data-empty="!rows[index] || undefined"
          @click="rows[index] && choose(offset)"
          >{{ rows[index] }}</span
        >
      </div>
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
      @click="clickArrow($event, arrow.offset)"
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
  height: 100%;
  overflow: clip;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: pointer;
}
/* 移动时文字渐变覆盖滚轮上下各半行，避免边缘刚进入视口的文字被裁掉。 */
.fui-date-wheel__strip {
  position: relative;
  top: calc(var(--fui-date-picker-row) / -2);
  height: calc(100% + var(--fui-date-picker-row));
  display: flex;
  flex-direction: column;
  justify-content: center;
  transform: translate3d(0, var(--fui-date-wheel-shift), 0);
}
/* 焦点环向内画，避免被面板的圆角裁掉。 */
.fui-date-wheel__viewport.fui-focus-visual:focus-visible {
  outline-offset: calc(-1 * var(--strokeWidthThicker));
  box-shadow: inset 0 0 0 var(--strokeWidthThin) var(--colorStrokeFocus1);
}
/* DateTimePickerFlyout_themeresources.xaml 的 LoopingSelectorItemMargin=4,2,4,2。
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
/* TextOnAccentAAFillColorPrimary 使用随明暗主题变换的白 / 黑。 */
.fui-date-wheel__row[data-selected] {
  color: var(--colorStrokeFocus1);
}
.fui-date-wheel__row[data-empty] {
  cursor: default;
}
.fui-date-wheel[data-hover]
  .fui-date-wheel__viewport:not([data-moving])
  .fui-date-wheel__row:not([data-empty], [data-selected]):hover {
  background-color: var(--subtleFillColorSecondary);
}
.fui-date-wheel__viewport:not([data-moving])
  .fui-date-wheel__row:not([data-empty], [data-selected]):active {
  background-color: var(--subtleFillColorTertiary);
  color: var(--fui-date-picker-text-secondary);
}
/* DatePicker_themeresources.xaml 的 MonochromaticOverlayPresenter 在固定的
   40px 高亮带内改变字色。用文字裁剪，拖动半行时两端各自跟随实际交界换色。 */
@supports (background-clip: text) {
  .fui-date-wheel__viewport[data-moving] .fui-date-wheel__strip {
    --fui-date-wheel-start: calc(
      50% - var(--fui-date-picker-row) / 2 - var(--fui-date-wheel-shift)
    );
    --fui-date-wheel-end: calc(var(--fui-date-wheel-start) + var(--fui-date-picker-row));
    background: linear-gradient(
      to bottom,
      var(--fui-date-picker-text) var(--fui-date-wheel-start),
      var(--colorStrokeFocus1) var(--fui-date-wheel-start) var(--fui-date-wheel-end),
      var(--fui-date-picker-text) var(--fui-date-wheel-end)
    );
    background-clip: text;
  }
  .fui-date-wheel__viewport[data-moving] .fui-date-wheel__row {
    color: transparent;
  }
}

/* LoopingSelectorUpDownButtonHeight=34，导航字形 8，悬停状态由实际输入类型决定。 */
.fui-date-wheel__arrow {
  --fui-date-picker-arrow-height: 34px;
  --fui-date-picker-press-delay: 16ms;
  --fui-date-picker-press-scale: 0.875;
  position: absolute;
  inset-inline: 0;
  display: none;
  place-items: center;
  height: var(--fui-date-picker-arrow-height);
  padding: 0;
  border: none;
  background: var(--acrylicBackgroundFillColorDefault);
  color: var(--fui-date-picker-text-secondary);
  cursor: pointer;
  touch-action: none;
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
@media (min-height: 240px) {
  .fui-date-wheel[data-hover] .fui-date-wheel__arrow {
    display: grid;
  }
}
.fui-date-wheel__arrow:disabled {
  cursor: default;
  color: var(--fui-date-picker-text-disabled);
}
.fui-date-wheel__arrow:enabled:is(:hover, :active) {
  color: var(--fui-date-picker-text);
}
@media (prefers-reduced-motion: no-preference) {
  .fui-date-wheel__arrow:enabled:active svg {
    scale: var(--fui-date-picker-press-scale);
    transition: scale 0s var(--fui-date-picker-press-delay);
  }
}
@media (forced-colors: active) {
  .fui-date-wheel__viewport[data-moving] .fui-date-wheel__strip {
    background: none;
  }
  .fui-date-wheel__viewport[data-moving] .fui-date-wheel__row {
    color: CanvasText;
  }
  .fui-date-wheel__viewport .fui-date-wheel__row[data-selected] {
    color: HighlightText;
  }
  .fui-date-wheel__arrow:enabled:hover {
    color: HighlightText;
    background: Highlight;
  }
}
</style>
