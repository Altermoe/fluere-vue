<script lang="ts">
/**
 * FluereDatePicker 对照 WinUI Gallery v3.1.0，Windows App SDK 2.7.1-experimental
 * （microsoft-ui-xaml，winui3/release/2.7.1-experimental，b237d09）。
 * - src/controls/dev/CommonStyles/DatePicker_themeresources.xaml：单按钮、按语种排列的
 *   日期列、HighlightRect、AcceptButton / DismissButton。按钮画刷为 KeyTime=0 离散切换。
 * - src/dxaml/xcp/dxaml/lib/DatePicker_Partial.cpp：空值、日期格式顺序、本年 ±100。
 * - src/dxaml/phone/lib/DatePickerFlyout{,Presenter}_Partial.cpp：滚动只改临时日期，
 *   确认才回写。Web 层用纯公历字符串保存日期，不将它转换为带时区的时间戳。
 *
 * Chromium 验证方法：在中英文 /components/date-picker 首例打开弹层，比较触发按钮、
 * [data-selected] 与面板的 getBoundingClientRect()。1440×950 视口下按钮 296×32、
 * 面板 296×398，行高 40，两中心纵坐标差 0。getComputedStyle 读取面板圆角 4px、
 * z-index 1000，滚轮 ::before 高亮亮 / 暗两档分别解析为强调色 token 的对应值。
 * 375×700 触屏与 650×320 横屏实测边缘避让后确认栏完整可见。
 */
export interface FluereDatePickerProps {
  /** YYYY-MM-DD，null 表示空日期，undefined 使用内部状态。 */
  modelValue?: string | null
  defaultValue?: string | null
  open?: boolean
  defaultOpen?: boolean
  /** 可选年份的闭区间，公历 1–9999。 */
  minYear?: number
  maxYear?: number
  yearVisible?: boolean
  monthVisible?: boolean
  dayVisible?: boolean
  disabled?: boolean
  header?: string
  label?: string
  description?: string
  name?: string
  locale?: string
}

export interface FluereDatePickerChangeEventArgs {
  value: string
  previousValue: string | null
}
</script>

<script setup lang="ts">
import { useFocusTrap, useScopeMessages } from '@fluere-vue/hooks'
import { FluentIconCheckmark16Regular, FluentIconDismiss16Regular } from '@fluere-vue/icons'
import { FocusScope } from 'reka-ui'
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useFlyout } from '../flyout/use-flyout'
import { useFocusVisual } from '../focus-visual/use-focus-visual'
import FluerePortal from '../overlay/portal.vue'
import { formatDate, parseDate, setPart, type DatePart, type DateParts } from './date'
import DateWheel from './date-wheel.vue'
import { datePickerLocale } from './locale'
import { usePickerPosition } from './use-picker-position'

defineOptions({ name: 'FluereDatePicker' })

const props = withDefaults(defineProps<FluereDatePickerProps>(), {
  modelValue: undefined,
  defaultValue: null,
  open: undefined,
  defaultOpen: false,
  minYear: undefined,
  maxYear: undefined,
  yearVisible: true,
  monthVisible: true,
  dayVisible: true,
  disabled: false,
  header: undefined,
  label: undefined,
  description: undefined,
  name: undefined,
  locale: undefined,
})
const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:open': [value: boolean]
  'change': [args: FluereDatePickerChangeEventArgs]
}>()

const id = useId()
const { locale, t } = useScopeMessages('date-picker', datePickerLocale, () => props.locale)
const focusVisual = useFocusVisual()
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const label = computed(() => props.label || props.header || t('choose'))
const parts = computed(() => {
  const order: DatePart[] =
    locale.value === 'en' ? ['month', 'day', 'year'] : ['year', 'month', 'day']
  return order.filter((part) => props[`${part}Visible`])
})
// 模板中日 / 月 / 年的星号列宽分别为 78* / 132* / 78*，隐藏列不占位。
const columns = computed(() =>
  parts.value.map((part) => (part === 'month' ? '132fr' : '78fr')).join(' '),
)

// Intl 仅负责生成月份名称。用固定 UTC 参考月避免服务器与浏览器时区影响显示。
const monthNames = computed(() => {
  const formatter = new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' })
  return Array.from({ length: 12 }, (_, index) => formatter.format(Date.UTC(2000, index)))
})
const formatPart = (part: DatePart, value: number): string =>
  part === 'month' ? monthNames.value[value - 1]! : String(value)

const currentYear = new Date().getFullYear()
const minYear = computed(() => props.minYear ?? currentYear - 100)
const maxYear = computed(() => props.maxYear ?? currentYear + 100)
const validRange = computed(
  () =>
    Number.isInteger(minYear.value) &&
    Number.isInteger(maxYear.value) &&
    minYear.value >= 1 &&
    minYear.value <= maxYear.value &&
    maxYear.value <= 9999,
)
const disabled = computed(() => props.disabled || !validRange.value || !parts.value.length)
const internalValue = ref(props.defaultValue)
const selected = computed(() => {
  const value = parseDate(props.modelValue === undefined ? internalValue.value : props.modelValue)
  return value && validRange.value && value.year >= minYear.value && value.year <= maxYear.value
    ? value
    : null
})
const committed = computed(() => selected.value && formatDate(selected.value))

const internalOpen = ref(props.defaultOpen)
const setOpen = (value: boolean): void => {
  if (props.open === undefined) {
    internalOpen.value = value
  }
  emit('update:open', value)
}
const flyout = useFlyout({
  tier: '--zIndexNavFlyout',
  role: 'dialog',
  hasPopup: 'dialog',
  open: () => !disabled.value && (props.open ?? internalOpen.value),
  onUpdateOpen: setOpen,
  // 统一让 useFocusTrap 处理 Tab、Esc、外点及焦点归还，避免外点后抢焦点。
  closeOnEscape: false,
  closeOnOutsidePointer: false,
  returnFocus: false,
})
const { isOpen, layerStyle, triggerAttrs, contentAttrs } = flyout
const position = usePickerPosition(trigger, panel)
useFocusTrap({
  active: isOpen,
  container: panel,
  trigger,
  onEscape: (event) => {
    // 只关闭最上层的选择器，不能让同一次 Esc 再关闭外层 ContentDialog。
    event.stopPropagation()
    flyout.close('esc')
  },
  onOutsidePointer: () => flyout.close('outside-pointer'),
})
watch(disabled, (value) => {
  if (value && (props.open ?? internalOpen.value)) {
    setOpen(false)
  }
})
// 无退出动画，关闭时销毁滚轮并清理临时状态。外部回写或范围变化时重新取值。
const draft = ref<DateParts | null>(null)
watch(
  [isOpen, selected, minYear, maxYear],
  ([open, date]) => {
    if (!open) {
      draft.value = null
      flyout.finishClose()
      return
    }
    if (date) {
      draft.value = date
      return
    }
    const now = new Date()
    const today = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
    draft.value = setPart(
      today,
      'year',
      Math.max(minYear.value, Math.min(maxYear.value, today.year)),
    )
  },
  { immediate: true },
)

const accept = (): void => {
  if (!draft.value || !isOpen.value) {
    return
  }
  const value = formatDate(draft.value)
  const previousValue = committed.value
  if (value !== previousValue) {
    if (props.modelValue === undefined) {
      internalValue.value = value
    }
    emit('update:modelValue', value)
    emit('change', { value, previousValue })
  }
  flyout.close()
}

const onTriggerKey = (event: KeyboardEvent): void => {
  if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    event.preventDefault()
    flyout.toggle()
  }
}
// 列被隐藏或因语言切换而重排时，保留原列焦点；若已隐藏则退回首个可见列。
watch(parts, async (visible, previous) => {
  const focused = previous.find((part) =>
    panel.value?.querySelector(`[role="spinbutton"][data-part="${part}"]:focus`),
  )
  if (focused) {
    await nextTick()
    focusPart(visible.includes(focused) ? focused : visible[0])
  }
})

const focusPart = (part: DatePart | undefined): void => {
  if (part) {
    panel.value?.querySelector<HTMLElement>(`[role="spinbutton"][data-part="${part}"]`)?.focus()
  }
}
// DateTimePickerFlyoutHelper::OnKeyDownImpl 在可见列间移动，边缘不回绕。
const moveFocus = (part: DatePart, direction: number): void => {
  focusPart(parts.value[parts.value.indexOf(part) + direction])
}
</script>

<template>
  <div
    class="fui-date-picker"
    :data-disabled="disabled || undefined"
  >
    <span
      v-if="header"
      class="fui-date-picker__header"
      >{{ header }}</span
    >
    <button
      ref="trigger"
      type="button"
      class="fui-date-picker__trigger"
      :class="focusVisual.class"
      :style="{ gridTemplateColumns: columns }"
      :disabled="disabled"
      :data-empty="!selected || undefined"
      v-bind="triggerAttrs"
      :aria-label="label"
      :aria-controls="isOpen ? id : undefined"
      :aria-describedby="description ? `${id}-value ${id}-description` : `${id}-value`"
      @click="flyout.toggle"
      @keydown="onTriggerKey"
    >
      <span
        :id="`${id}-value`"
        class="fui-date-picker__value"
      >
        <span
          v-for="part in parts"
          :key="part"
          :data-part="part"
          class="fui-date-picker__field"
        >
          {{ selected ? formatPart(part, selected[part]) : t(part) }}
        </span>
      </span>
    </button>
    <span
      v-if="description"
      :id="`${id}-description`"
      class="fui-date-picker__description"
      >{{ description }}</span
    >
    <input
      v-if="name"
      type="hidden"
      :name="name"
      :disabled="disabled"
      :value="committed ?? ''"
    />

    <FluerePortal>
      <!-- 加入 reka 焦点栈，暂停父级 ContentDialog 的焦点陷阱。归还仍由 useFocusTrap 负责。 -->
      <FocusScope
        v-if="isOpen && draft"
        as-child
        @unmount-auto-focus.prevent
      >
        <div
          :id="id"
          ref="panel"
          class="fui-date-picker__panel"
          :style="[layerStyle, position]"
          :aria-label="label"
          v-bind="contentAttrs"
        >
          <div
            class="fui-date-picker__wheels"
            :style="{ gridTemplateColumns: columns }"
          >
            <DateWheel
              v-for="part in parts"
              :key="part"
              :part="part"
              :date="draft"
              :label="t(part)"
              :previous-label="t('previous')"
              :next-label="t('next')"
              :format-part="formatPart"
              :min-year="minYear"
              :max-year="maxYear"
              @select="draft = $event"
              @move="moveFocus(part, $event)"
              @accept="accept"
            />
          </div>
          <div class="fui-date-picker__actions">
            <button
              type="button"
              class="fui-date-picker__accept"
              :class="focusVisual.class"
              :aria-label="t('accept')"
              @click="accept"
            >
              <FluentIconCheckmark16Regular aria-hidden="true" />
            </button>
            <button
              type="button"
              class="fui-date-picker__dismiss"
              :class="focusVisual.class"
              :aria-label="t('dismiss')"
              @click="flyout.close()"
            >
              <FluentIconDismiss16Regular aria-hidden="true" />
            </button>
          </div>
        </div>
      </FocusScope>
    </FluerePortal>
  </div>
</template>

<style scoped>
/*
 * 两个根都在本模板内创建，FluerePortal 只搬运插槽，浮层保留本组件的 scopeId。
 * DatePickerThemeMinWidth/MaxWidth、Presenter.MaxHeight 和 AcceptDismissHostGridHeight
 * 在 Fluent 间距表无对应档，保留 WinUI 度量，窄视口优先保证确认按钮可见。
 */
.fui-date-picker,
.fui-date-picker__panel {
  --fui-date-picker-min-width: 296px;
  --fui-date-picker-max-width: 456px;
  box-sizing: border-box;
  font: var(--fontWeightRegular) var(--fontSizeBase300) / var(--lineHeightBase300)
    var(--fontFamilyBase);
  color: var(--colorNeutralForeground1);
}

.fui-date-picker {
  display: inline-flex;
  flex-direction: column;
  width: var(--fui-date-picker-min-width);
  min-width: min(100%, var(--fui-date-picker-min-width));
  max-width: min(100%, var(--fui-date-picker-max-width));
  vertical-align: middle;
}
.fui-date-picker__header {
  margin-bottom: var(--spacingVerticalXS);
}
.fui-date-picker__description {
  margin-top: var(--spacingVerticalXS);
  font-size: var(--fontSizeBase200);
  line-height: var(--lineHeightBase200);
  color: var(--colorNeutralForeground2);
}
.fui-date-picker[data-disabled] .fui-date-picker__header {
  color: var(--colorNeutralForegroundDisabled);
}

/* ControlFillColorDefault / Secondary / Tertiary 沿用 Select 的中性表面三档。
   ControlElevationBorderBrush 四边用 Alpha，底边压一档 Stroke1。 */
.fui-date-picker__trigger,
.fui-date-picker__wheels {
  display: grid;
  column-gap: var(--strokeWidthThin);
  min-width: 0;
}
.fui-date-picker__trigger {
  box-sizing: border-box;
  padding: 0;
  min-height: var(--spacingVerticalXXXL);
  border: var(--strokeWidthThin) solid var(--colorNeutralStrokeAlpha);
  border-bottom-color: var(--colorNeutralStroke1);
  border-radius: var(--borderRadiusMedium);
  font: inherit;
  color: inherit;
  background: var(--colorNeutralBackground1);
  cursor: pointer;
}
.fui-date-picker__trigger[data-empty] {
  color: var(--colorNeutralForeground2);
}
.fui-date-picker__trigger:enabled:hover {
  background: var(--colorNeutralBackground1Hover);
  color: var(--colorNeutralForeground1);
}
.fui-date-picker__trigger:enabled:active {
  background: var(--colorNeutralBackground1Pressed);
  border-bottom-color: var(--colorNeutralStrokeAlpha);
  color: var(--colorNeutralForeground2);
}
.fui-date-picker__trigger:disabled {
  background: var(--colorNeutralBackgroundDisabled);
  color: var(--colorNeutralForegroundDisabled);
  border-bottom-color: var(--colorNeutralStrokeAlpha);
  cursor: not-allowed;
}
.fui-date-picker__value {
  display: contents;
}
/* DatePickerHostPadding 上 3 下 6，MonthTextBlock 左侧 9 + 1。 */
.fui-date-picker__field {
  --fui-date-picker-top-padding: 3px;
  position: relative;
  align-content: center;
  padding-block: var(--fui-date-picker-top-padding) var(--spacingVerticalSNudge);
  text-align: center;
  white-space: nowrap;
}
.fui-date-picker__field[data-part='month'] {
  padding-inline-start: var(--spacingHorizontalMNudge);
  text-align: start;
}
.fui-date-picker__field + .fui-date-picker__field::before,
.fui-date-wheel + .fui-date-wheel::before {
  content: '';
  position: absolute;
  inset-block: 0;
  inset-inline-end: 100%;
  width: var(--strokeWidthThin);
  background: var(--dividerStrokeColorDefault);
}

/* AcrylicBackgroundFillColorDefaultBrush 无同值毛玻璃 token，用卡片实色近似。
   SurfaceStrokeColorFlyoutBrush → 中性描边；投影按与 Select 相同的浮层语义取值。 */
.fui-date-picker__panel {
  --fui-date-picker-row: 40px;
  --fui-date-picker-actions: 41px;
  --fui-date-picker-height: min(398px, 100dvh);
  --fui-date-picker-size: min(
    100vw,
    max(var(--fui-date-picker-width), var(--fui-date-picker-min-width))
  );
  position: fixed;
  /* 嵌入模态框时 body 继承了 pointer-events: none，门户需要单独恢复命中。 */
  pointer-events: auto;
  z-index: var(--zIndexNavFlyout);
  left: clamp(
    0px,
    var(--fui-date-picker-x) - var(--fui-date-picker-size) / 2,
    100vw - var(--fui-date-picker-size)
  );
  top: clamp(
    0px,
    var(--fui-date-picker-y) - (var(--fui-date-picker-height) - var(--fui-date-picker-actions)) / 2,
    100dvh - var(--fui-date-picker-height)
  );
  display: grid;
  grid-template-rows: minmax(0, 1fr) var(--fui-date-picker-actions);
  width: var(--fui-date-picker-size);
  height: var(--fui-date-picker-height);
  background: var(--colorNeutralCardBackground);
  border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
  border-radius: var(--borderRadiusMedium);
  box-shadow: var(--shadow16);
  overflow: hidden;
  overscroll-behavior: contain;
}
.fui-date-picker__wheels {
  position: relative;
  min-height: 0;
}
/* HighlightRect：AccentAAFillColorDefault → 强调色，横向内收 4，整行共用同一底色。 */
.fui-date-picker__wheels::before {
  content: '';
  position: absolute;
  inset-inline: var(--spacingHorizontalXS);
  top: calc(50% - var(--fui-date-picker-row) / 2);
  height: var(--fui-date-picker-row);
  border-radius: var(--borderRadiusMedium);
  background: var(--colorCompoundBrandBackground);
  pointer-events: none;
}
.fui-date-picker__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacingHorizontalXS);
  border-top: var(--strokeWidthThin) solid var(--dividerStrokeColorDefault);
  padding: var(--spacingVerticalXS) var(--spacingHorizontalXS);
}
.fui-date-picker__actions button {
  display: grid;
  place-items: center;
  border: none;
  border-radius: var(--borderRadiusMedium);
  background: var(--colorSubtleBackground);
  color: inherit;
  cursor: pointer;
  padding: var(--spacingVerticalXS);
}
.fui-date-picker__actions button:hover {
  background: var(--colorSubtleBackgroundHover);
}
.fui-date-picker__actions button:active {
  background: var(--colorSubtleBackgroundPressed);
}
@media (forced-colors: active) {
  .fui-date-picker__wheels::before {
    background: Highlight;
  }
}
</style>
