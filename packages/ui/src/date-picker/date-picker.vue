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
  /** 常用 WinUI 公历显示格式，仅改变列文本。 */
  yearFormat?: string
  monthFormat?: string
  dayFormat?: string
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
import { clampDate, formatDate, parseDate, setPart, type DatePart, type DateParts } from './date'
import { createDateFormatter } from './date-format'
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
  yearFormat: 'year.full',
  monthFormat: '{month.full}',
  dayFormat: 'day',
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
const formatter = computed(() => createDateFormatter(locale.value, props))
const parts = computed(() => formatter.value.order.filter((part) => props[`${part}Visible`]))
// 模板中日 / 月 / 年的星号列宽分别为 78* / 132* / 78*，隐藏列不占位。
const columns = computed(() =>
  parts.value.map((part) => (part === 'month' ? '132fr' : '78fr')).join(' '),
)

const today = (): DateParts => {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
}
const currentYear = today().year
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
// DatePicker_Partial.cpp::OnDateChanged 与 DatePickerFlyoutPresenter::UpdateState。
// 表单使用有效范围内的值，父级传入的日期仅在用户确认时回写。
const original = computed(() =>
  parseDate(props.modelValue === undefined ? internalValue.value : props.modelValue),
)
const selected = computed(() =>
  original.value && validRange.value
    ? clampDate(original.value, minYear.value, maxYear.value)
    : null,
)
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
const draft = ref(today())
const preview = ref<DateParts | null>(null)
// 换列时先让上一列落位。下一列在同一次输入中就能读取新日期，无须等待 Vue 刷新 props。
const getDate = (): DateParts => preview.value ?? draft.value
const wheels = ref<InstanceType<typeof DateWheel>[]>([])
const revision = ref(0)
const direction = ref<'rtl' | 'ltr'>('ltr')
watch(
  [isOpen, trigger],
  ([open, button]) => {
    if (open && button) {
      const dir = button.ownerDocument.defaultView?.getComputedStyle(button).direction
      direction.value =
        (dir || button.closest('[dir]')?.getAttribute('dir')) === 'rtl' ? 'rtl' : 'ltr'
    }
  },
  { flush: 'post', immediate: true },
)

// LoopingSelector::Balance 在整行落位后才改选中值。预览不作为下一行的计算基准，
// 因此从 1 月 31 日连续越过 2 月到 3 月仍选中 31 日。
const selectPart = (part: DatePart, value: number, final: boolean): void => {
  if (!isOpen.value) {
    return
  }
  const date = setPart(draft.value, part, value)
  if (final) {
    draft.value = date
    preview.value = null
  } else {
    preview.value = date
  }
}
const settleWheels = (except?: DatePart): void => {
  for (const wheel of wheels.value) {
    if (wheel.part !== except) {
      wheel.settle()
    }
  }
}
watch(
  [isOpen, selected, minYear, maxYear, parts],
  ([open, date, min, max], [wasOpen, oldDate, oldMin, oldMax]) => {
    // 只有列重排时才结算旧轨迹。同时收到新日期或范围时，由外部值优先。
    if (open && wasOpen && date === oldDate && min === oldMin && max === oldMax) {
      settleWheels()
      return
    }
    revision.value += 1
    preview.value = null
    if (!open) {
      flyout.finishClose()
      return
    }
    draft.value = date ?? clampDate(today(), min, max)
  },
  { immediate: true },
)

const accept = (): void => {
  if (!isOpen.value) {
    return
  }
  settleWheels()
  const value = formatDate(draft.value)
  const previousValue = original.value && formatDate(original.value)
  if (value !== previousValue) {
    if (props.modelValue === undefined) {
      internalValue.value = value
    }
    emit('update:modelValue', value)
    emit('change', { value, previousValue })
  }
  flyout.close()
}

const onPanelKey = (event: KeyboardEvent): void => {
  if (
    !event.defaultPrevented &&
    event.altKey &&
    (event.key === 'ArrowDown' || event.key === 'ArrowUp')
  ) {
    event.preventDefault()
    if (!event.repeat) {
      accept()
    }
  }
}

const onTriggerKey = (event: KeyboardEvent): void => {
  if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    event.preventDefault()
    if (!event.repeat) {
      flyout.open()
    }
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
    panel.value
      ?.querySelector<HTMLElement>(`[role="spinbutton"][data-part="${part}"]`)
      ?.focus({ preventScroll: true })
  }
}
// DateTimePickerFlyoutHelper::OnKeyDownImpl 在可见列间移动，边缘不回绕。
const moveFocus = (part: DatePart, delta: number): void => {
  const step = direction.value === 'rtl' ? -delta : delta
  focusPart(parts.value[parts.value.indexOf(part) + step])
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
          <span class="fui-date-picker__field-text">{{
            selected ? formatter.formatPart(part, selected) : t(part)
          }}</span>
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
        v-if="isOpen"
        as-child
        @unmount-auto-focus.prevent
      >
        <div
          :id="id"
          ref="panel"
          class="fui-date-picker__panel"
          :style="[layerStyle, position]"
          :aria-label="label"
          :dir="direction"
          v-bind="contentAttrs"
          @keydown="onPanelKey"
        >
          <div
            class="fui-date-picker__wheels"
            :style="{ gridTemplateColumns: columns }"
          >
            <DateWheel
              v-for="part in parts"
              :key="part"
              :part="part"
              ref="wheels"
              :get-date="getDate"
              :revision="revision"
              :label="t(part)"
              :previous-label="t('previous')"
              :next-label="t('next')"
              :format-part="formatter.formatPart"
              :min-year="minYear"
              :max-year="maxYear"
              @activate="settleWheels(part)"
              @select="(value, final) => selectPart(part, value, final)"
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
  /* Common_themeresources_any.xaml 的 TextFillColorPrimary、Secondary、Disabled。
     用明暗黑白 token 还原 8 位 alpha，保留空值、按下与禁用文字对底色的透射。
     亮色 228/158/92，暗色 255/197/93，同一底色 8 位合成后 ΔE = 0。 */
  --fui-date-picker-text: light-dark(
    color-mix(in srgb, var(--colorStrokeFocus2) 89.412%, var(--colorTransparentBackground)),
    var(--colorStrokeFocus2)
  );
  --fui-date-picker-text-secondary: light-dark(
    color-mix(in srgb, var(--colorStrokeFocus2) 61.961%, var(--colorTransparentBackground)),
    color-mix(in srgb, var(--colorStrokeFocus2) 77.255%, var(--colorTransparentBackground))
  );
  --fui-date-picker-text-disabled: light-dark(
    color-mix(in srgb, var(--colorStrokeFocus2) 36.078%, var(--colorTransparentBackground)),
    color-mix(in srgb, var(--colorStrokeFocus2) 36.471%, var(--colorTransparentBackground))
  );
  box-sizing: border-box;
  /* 使用控件自身的按下态，避免浏览器触摸高亮在弹层打开后继续遮盖选中行。 */
  -webkit-tap-highlight-color: var(--colorTransparentBackground);
  /* ContentControlThemeFontFamily 优先使用 WinUI 的可变字体，缺失时回退到基础字体栈。 */
  font:
    var(--fontWeightRegular) var(--fontSizeBase300) / var(--lineHeightBase300) 'Segoe UI Variable',
    var(--fontFamilyBase);
  color: var(--fui-date-picker-text);
}

.fui-date-picker {
  display: inline-flex;
  flex-direction: column;
  width: var(--fui-date-picker-min-width);
  min-width: min(100%, 100vw, var(--fui-date-picker-min-width));
  max-width: min(100%, 100vw, var(--fui-date-picker-max-width));
  vertical-align: middle;
  overflow-wrap: anywhere;
}
.fui-date-picker__header {
  margin-bottom: var(--spacingVerticalXS);
}
.fui-date-picker__description {
  margin-top: var(--spacingVerticalXS);
  font-size: var(--fontSizeBase200);
  line-height: var(--lineHeightBase200);
  color: var(--fui-date-picker-text-secondary);
}
.fui-date-picker[data-disabled] .fui-date-picker__header {
  color: var(--fui-date-picker-text-disabled);
}

/* DatePickerSpacerThemeWidth 为 1。两组列共用同一模板宽度和间距。 */
.fui-date-picker__trigger,
.fui-date-picker__wheels {
  display: grid;
  column-gap: var(--strokeWidthThin);
  min-width: 0;
}
/* DatePickerButton 的 KeyTime=0。ControlFillColorDefault 的亮色白 179/255
   与暗色白 15/255 各有同值 token。ControlFillColorDisabled 亮色同 Tertiary，
   暗色为白 11/255。ControlElevationBorderBrush 用 1px 分边框近似 3px 渐变，
   亮色下沿、暗色上沿用 ControlStrokeColorSecondary（41/255 黑、24/255 白），
   按下或禁用时四边均用 Default。 */
.fui-date-picker__trigger {
  --fui-date-picker-stroke-secondary: light-dark(
    color-mix(in srgb, var(--colorStrokeFocus2) 16.078%, var(--colorTransparentBackground)),
    color-mix(in srgb, var(--colorStrokeFocus2) 9.412%, var(--colorTransparentBackground))
  );
  box-sizing: border-box;
  padding: 0;
  min-height: var(--spacingVerticalXXXL);
  border: var(--strokeWidthThin) solid var(--controlStrokeColorDefault);
  border-top-color: light-dark(
    var(--controlStrokeColorDefault),
    var(--fui-date-picker-stroke-secondary)
  );
  border-bottom-color: light-dark(
    var(--fui-date-picker-stroke-secondary),
    var(--controlStrokeColorDefault)
  );
  border-radius: var(--borderRadiusMedium);
  font: inherit;
  color: inherit;
  background: light-dark(var(--cardBackgroundFillColorDefault), var(--subtleFillColorSecondary));
  cursor: pointer;
}
.fui-date-picker__trigger[data-empty] {
  color: var(--fui-date-picker-text-secondary);
}
@media (hover: hover) {
  .fui-date-picker__trigger:enabled:hover {
    background: var(--controlFillColorSecondary);
    color: var(--fui-date-picker-text);
  }
}
.fui-date-picker__trigger:enabled:active {
  background: var(--controlFillColorTertiary);
  border-color: var(--controlStrokeColorDefault);
  color: var(--fui-date-picker-text-secondary);
}
.fui-date-picker__trigger:disabled {
  background: light-dark(
    var(--controlFillColorTertiary),
    color-mix(in srgb, var(--colorStrokeFocus2) 4.314%, var(--colorTransparentBackground))
  );
  color: var(--fui-date-picker-text-disabled);
  -webkit-text-fill-color: currentColor;
  border-color: var(--controlStrokeColorDefault);
  cursor: not-allowed;
}
.fui-date-picker__value {
  display: contents;
}
/* DatePickerHostPadding 上 3 下 6，MonthTextBlock 左侧 9 + 1。 */
.fui-date-picker__field {
  --fui-date-picker-top-padding: 3px;
  position: relative;
  min-width: 0;
  align-content: center;
  padding-block: var(--fui-date-picker-top-padding) var(--spacingVerticalSNudge);
  text-align: center;
  white-space: nowrap;
}
.fui-date-picker__field-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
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
  pointer-events: none;
}
/* DatePickerSpacerFill 与 DatePickerFlyoutPresenterSpacerFill 在暗色主题不同。 */
.fui-date-picker__field + .fui-date-picker__field::before {
  background: var(--controlStrokeColorDefault);
}
.fui-date-wheel + .fui-date-wheel::before {
  background: var(--dividerStrokeColorDefault);
}

/* DatePickerFlyout_Partial.cpp 在打开时将 Width 和 MinWidth 都设为触发器实宽。
   AcrylicBackgroundFillColorDefaultBrush 使用同名 FallbackColor，未模拟系统噪点。
   SurfaceStrokeColorFlyoutBrush → 同名 token。ApplyElevationEffect 的投影按浮层
   语义取 shadow16，原生合成器未给出等价的 CSS 模糊半径。 */
.fui-date-picker__panel {
  --fui-date-picker-row: 40px;
  --fui-date-picker-actions: 41px;
  --fui-date-picker-height: min(398px, 100dvh);
  --fui-date-picker-size: min(
    100vw,
    var(--fui-date-picker-width, var(--fui-date-picker-min-width))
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
  background: var(--acrylicBackgroundFillColorDefault);
  border: var(--strokeWidthThin) solid var(--surfaceStrokeColorFlyout);
  border-radius: var(--borderRadiusMedium);
  box-shadow: var(--shadow16);
  overflow: hidden;
  overscroll-behavior: contain;
}
.fui-date-picker__wheels {
  position: relative;
  min-height: 0;
}
/* HighlightRect 使用 AccentAAFillColorDefault，横向内收 4，整行共用同一底色。 */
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
/* AcceptDismissHostGrid 的顶线与按钮叠放，不额外占一行。41 高度内上下各 4，
   两按钮高 33。按钮间距来自 AcceptMargin.right 和 DismissMargin.left 各 2。 */
.fui-date-picker__actions {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacingHorizontalXS);
  padding: var(--spacingVerticalXS) var(--spacingHorizontalXS);
}
.fui-date-picker__actions::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: var(--strokeWidthThin);
  background: var(--dividerStrokeColorDefault);
  pointer-events: none;
}
/* DateTimePickerFlyoutButtonStyle 的三态均为 KeyTime=0 离散切换。
   generic.xaml 的 DateTimeFlyoutButtonBorderThickness 仅高对比度为 1。 */
.fui-date-picker__actions button {
  display: grid;
  place-items: center;
  min-width: 0;
  border: none;
  border-radius: var(--borderRadiusMedium);
  background: var(--subtleFillColorTransparent);
  color: inherit;
  cursor: pointer;
  padding: var(--spacingVerticalXS);
}
@media (hover: hover) {
  .fui-date-picker__actions button:hover {
    background: var(--subtleFillColorSecondary);
  }
}
.fui-date-picker__actions button:active {
  background: var(--subtleFillColorTertiary);
}
/* FocusVisualMargin=0，双层焦点框向内绘制，避免相邻按钮的焦点框越过间隙。 */
.fui-date-picker__actions button:focus-visible {
  outline-offset: calc(-1 * var(--fui-focus-visual-outer-thickness));
  box-shadow: inset 0 0 0
    calc(var(--fui-focus-visual-inner-thickness) + var(--fui-focus-visual-outer-thickness))
    var(--fui-focus-visual-inner-color);
}
@media (forced-colors: active) {
  .fui-date-picker,
  .fui-date-picker__panel {
    --fui-date-picker-text: CanvasText;
    --fui-date-picker-text-secondary: CanvasText;
    --fui-date-picker-text-disabled: GrayText;
  }
  .fui-date-picker__header {
    forced-color-adjust: none;
    color: ButtonText;
  }
  .fui-date-picker__trigger,
  .fui-date-picker__trigger[data-empty],
  .fui-date-picker__actions button {
    forced-color-adjust: none;
    color: ButtonText;
    background: Canvas;
    border: var(--strokeWidthThin) solid ButtonText;
  }
  .fui-date-picker__trigger,
  .fui-date-picker__trigger[data-empty] {
    background: ButtonFace;
  }
  .fui-date-picker__trigger:enabled:is(:hover, :active),
  .fui-date-picker__actions button:is(:hover, :active) {
    color: Highlight;
    border-color: Highlight;
    background: HighlightText;
  }
  .fui-date-picker__trigger:enabled:active,
  .fui-date-picker__actions button:active {
    background: Canvas;
  }
  .fui-date-picker__trigger:disabled {
    background: Canvas;
    color: GrayText;
    border-color: GrayText;
  }
  .fui-date-picker__field + .fui-date-picker__field::before,
  .fui-date-wheel + .fui-date-wheel::before,
  .fui-date-picker__actions::before {
    forced-color-adjust: none;
    background: currentColor;
  }
  .fui-date-picker__wheels::before {
    forced-color-adjust: none;
    background: Highlight;
  }
}
</style>
