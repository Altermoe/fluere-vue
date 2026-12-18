import { describe, expect, it } from 'vitest'
import template from './date-picker.vue?raw'

// jsdom 无法解析 light-dark() 及 token。按规则检查 WinUI 3 DatePicker 与
// DateTimePickerFlyout 的资源绑定，分开普通主题与系统高对比度的同名选择器。
const [style, highContrast] = template
  .split('<style scoped>')[1]!
  .replaceAll(/\/\*[\s\S]*?\*\//gu, '')
  .replaceAll(/\s+/gu, ' ')
  .replaceAll('( ', '(')
  .replaceAll(' )', ')')
  .split('@media (forced-colors: active)')
const rule = (selector: string, css = style) =>
  css?.split(`${selector} {`).slice(1).at(-1)?.split('}')[0]

describe('FluereDatePicker · 触发器和浮层样式', () => {
  it('空值用次要色，悬停、按下和禁用分别使用对应的文字与表面', () => {
    const trigger = '.fui-date-picker__trigger'
    expect(rule(trigger)).toContain(
      'background: light-dark(var(--cardBackgroundFillColorDefault), var(--subtleFillColorSecondary))',
    )
    expect(rule(`${trigger}[data-empty]`)).toContain('color: var(--fui-date-picker-text-secondary)')
    expect(style).toContain(`@media (hover: hover) { ${trigger}:enabled:hover`)
    expect(rule(`${trigger}:enabled:hover`)).toContain(
      'background: var(--controlFillColorSecondary)',
    )
    expect(rule(`${trigger}:enabled:hover`)).toContain('color: var(--fui-date-picker-text)')
    expect(rule(`${trigger}:enabled:active`)).toContain(
      'background: var(--controlFillColorTertiary)',
    )
    expect(rule(`${trigger}:enabled:active`)).toContain(
      'border-color: var(--controlStrokeColorDefault)',
    )
    expect(rule(`${trigger}:disabled`)).toContain('color: var(--fui-date-picker-text-disabled)')
  })

  it('窄屏按触发器实宽打开，长文本在列内截断，保留两组列各自的分隔线', () => {
    expect(rule('.fui-date-picker__panel')).toContain(
      '--fui-date-picker-size: min(100vw, var(--fui-date-picker-width, var(--fui-date-picker-min-width)))',
    )
    expect(template).toContain('class="fui-date-picker__field-text"')
    expect(rule('.fui-date-picker__field')).not.toContain('overflow: hidden')
    expect(rule('.fui-date-picker__field-text')).toContain('text-overflow: ellipsis')
    expect(rule('.fui-date-picker__field + .fui-date-picker__field::before')).toContain(
      'background: var(--controlStrokeColorDefault)',
    )
    expect(rule('.fui-date-wheel + .fui-date-wheel::before')).toContain(
      'background: var(--dividerStrokeColorDefault)',
    )
  })

  it('使用浮层表面与描边，操作栏顶线不挤占按钮高度', () => {
    const panel = rule('.fui-date-picker__panel')
    expect(panel).toContain('background: var(--acrylicBackgroundFillColorDefault)')
    expect(panel).toContain('border: var(--strokeWidthThin) solid var(--surfaceStrokeColorFlyout)')
    const actions = '.fui-date-picker__actions'
    expect(rule(actions)).toContain('padding: var(--spacingVerticalXS) var(--spacingHorizontalXS)')
    expect(rule(actions)).not.toContain('border-top')
    expect(rule(`${actions}::before`)).toContain('position: absolute')
    expect(rule(`${actions} button:hover`)).toContain('background: var(--subtleFillColorSecondary)')
    expect(rule(`${actions} button:active`)).toContain('background: var(--subtleFillColorTertiary)')
    expect(rule(`${actions} button:focus-visible`)).toContain('box-shadow: inset')
  })

  it('高对比度下保留操作边框、高亮行与禁用文字', () => {
    expect(highContrast).toContain('border: var(--strokeWidthThin) solid ButtonText')
    expect(rule('.fui-date-picker__wheels::before', highContrast)).toContain(
      'background: Highlight;',
    )
    expect(rule('.fui-date-picker__trigger:disabled', highContrast)).toContain('color: GrayText')
  })
})
