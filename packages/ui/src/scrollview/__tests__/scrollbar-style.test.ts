/* oxlint-disable import/no-nodejs-modules -- 契约测试读取 CSS 源码，避免 Vitest 清空样式。 */
/**
 * WinUI 3 winui3/release/2.7.1-experimental，ScrollBar_themeresources.xaml
 * 的 MouseIndicator、TouchIndicator 和 ConsciousStates。jsdom 不解析 token，
 * 这里钉住资源、属性和时间线关系，实测步骤见 scroll-view.css 注释。
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(resolve(here, '../scroll-view.css'), 'utf8')
const style = css.replaceAll(/\/\*[\s\S]*?\*\//gu, '').replaceAll(/\s+/gu, ' ')

describe('FluereScrollView · 滚动条样式契约', () => {
  it('反射属性不被任何样式选择器匹配（否则动画期间逐帧样式重算）', () => {
    expect(style).not.toContain('data-scroll')
    expect(style).not.toContain('data-zoom')
    expect(style).not.toContain('[role=')
  })

  it('12px 轨道外另留 1px，双轴让出整槽，滚动条不挤占视口', () => {
    expect(style).toContain('--fui-scrollview-bar-size: var(--spacingHorizontalM)')
    expect(style).toContain('--fui-scrollview-bar-margin: var(--strokeWidthThin)')
    expect(style).toContain('var(--fui-scrollview-bar-size) + 2 * var(--fui-scrollview-bar-margin)')
    expect(style).toContain('inset-inline-end: var(--fui-scrollview-bar-margin)')
    expect(style).toContain('width: var(--fui-scrollview-bar-slot)')
    expect(style).toContain('--fui-scrollview-track-fill: var(--acrylicInAppFillColorDefault)')
  })

  it('沿外侧边缘从 2px 展开为 6px，直接插值宽高，轨道只淡入淡出', () => {
    expect(style).toContain('--fui-scrollview-thumb-size-collapsed: var(--strokeWidthThick)')
    expect(style).toContain('--fui-scrollview-thumb-size: var(--spacingHorizontalSNudge)')
    expect(style).toContain('--fui-scrollview-thumb-gap: var(--strokeWidthThicker)')
    expect(style).toContain('clip-path: inset(var(--fui-scrollview-thumb-gap) 0 round')
    expect(style).toContain('clip-path: inset(0 var(--fui-scrollview-thumb-gap) round')
    expect(style).toContain('transition-property: opacity, width')
    expect(style).toContain('transition-property: opacity, height')
    expect(style).toContain(
      'transition-timing-function: var(--curveLinear), var(--curveDecelerateMid)',
    )
    expect(style).not.toMatch(/scale[XY]\(/u)
  })

  it('展开和收起各自等待 400 和 500ms，淡变 83ms，尺寸变化 167ms', () => {
    expect(style).toContain('--fui-scrollview-expand-delay: var(--durationSlower)')
    expect(style).toContain('--fui-scrollview-contract-delay: var(--durationUltraSlow)')
    expect(style).toContain('--fui-scrollview-expand-duration: 167ms')
    expect(style).toContain('--fui-scrollview-opacity-duration: 83ms')
    expect(style).toContain('--fui-scrollview-delay: var(--fui-scrollview-contract-delay)')
    expect(style).toContain(
      '.fui-scrollview__scrollbar--expanded { --fui-scrollview-delay: var(--fui-scrollview-expand-delay)',
    )
    expect(style).toContain('transition-delay: 0s, var(--fui-scrollview-delay)')
    expect(style).toContain('--fui-scrollview-press-scale: 0.875')
    expect(style).toContain('--fui-scrollview-press-delay: 16ms')
  })

  it('触摸指示条不显示轨道，减少动效时保留状态，高对比度走系统色', () => {
    expect(style).toContain(
      '.fui-scrollview__scrollbar--panning .fui-scrollview__track { display: none',
    )
    expect(style).toContain('@media (prefers-reduced-motion: reduce)')
    expect(style).toContain('--fui-scrollview-expand-duration: 0s')
    expect(style).toContain('--fui-scrollview-opacity-duration: 0s')
    expect(style).toContain('@media (forced-colors: active)')
    expect(style).toContain('--fui-scrollview-thumb-fill: CanvasText')
    expect(style).toContain('--fui-scrollview-arrow-active: Highlight')
  })
})
