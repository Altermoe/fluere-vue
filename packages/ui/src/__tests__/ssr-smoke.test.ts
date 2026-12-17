import { describe, expect, it } from 'vitest'
/**
 * SSR 兼容性冒烟测试（回归防线）。
 *
 * 组件库代码在服务端渲染时也会执行一遍 `setup()`——若某组件在 setup 阶段
 * 直接访问浏览器专属 API（matchMedia / window / document / ResizeObserver …），
 * 服务端会抛错导致整页 500（历史事故：FluereScrollView 的
 * `globalThis.matchMedia` 崩溃）。这里对每个组件做一次真正的 `renderToString`，
 * 断言「服务端渲染不抛错且产出标记」，把这类回归挡在测试层。
 *
 * 运行在 jsdom 环境，但 `renderToString` 是纯服务端渲染路径：jsdom 默认
 * 不提供 matchMedia 等 API，恰好真实覆盖「无能力」的 SSR 分支。
 */
import { createSSRApp, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import FluereAppWindow from '../app-window/app-window.vue'
import FluereCaptionButtons from '../app-window/caption-buttons.vue'
import FluereButton from '../button/button.vue'
import FluereCheckbox from '../checkbox/checkbox.vue'
import FluereCombobox from '../combobox/combobox.vue'
import FluereConfigProvider from '../config-provider/config-provider.vue'
import FluereContentDialog from '../content-dialog/content-dialog.vue'
import FluereDatePicker from '../date-picker/date-picker.vue'
import FluereInfoBadge from '../info-badge/info-badge.vue'
import FluereInfoBar from '../infobar/infobar.vue'
import FluereInput from '../input/input.vue'
import FluereMenuFlyoutItem from '../menu-flyout/menu-flyout-item.vue'
import FluereMenuFlyout from '../menu-flyout/menu-flyout.vue'
import FluereNavigationViewItem from '../navigation-view/navigation-view-item.vue'
import FluereNavigationView from '../navigation-view/navigation-view.vue'
import FluereNumberBox from '../number-box/number-box.vue'
import FluereSmokeLayer from '../overlay/smoke-layer.vue'
import FluereProgressBar from '../progress-bar/progress-bar.vue'
import FluereProgressRing from '../progress-ring/progress-ring.vue'
import FluereRadioButton from '../radio/radio-button.vue'
import FluereRadioGroup from '../radio/radio-group.vue'
import FluereScrollView from '../scrollview/scroll-view.vue'
import FluereSlider from '../slider/slider.vue'
import FluereSplitButton from '../split-button/split-button.vue'
import FluereToggleSplitButton from '../split-button/toggle-split-button.vue'
import FluereTabViewItem from '../tab-view/tab-view-item.vue'
import FluereTabView from '../tab-view/tab-view.vue'
import FluereText from '../text/text.vue'
import FluereToggleSwitch from '../toggle-switch/toggle-switch.vue'
import FluereTooltipProvider from '../tooltip/tooltip-provider.vue'
import FluereTooltip from '../tooltip/tooltip.vue'

/** 把单个组件以 SSR 模式渲染为 HTML 字符串 */
const renderServer = async (component: Component, slotText = ''): Promise<string> => {
  const app = createSSRApp({
    render: () => h(component, {}, { default: () => slotText }),
  })
  return renderToString(app)
}

/** 把组件包进给定 locale 的 provider 渲染为 HTML */
const renderUnder = async (locale: string, render: () => unknown): Promise<string> => {
  const app = createSSRApp({
    render: () => h(FluereConfigProvider, { locale }, { default: () => h(render() as Component) }),
  })
  return renderToString(app)
}

describe('SSR 兼容性冒烟测试', () => {
  it('FluereButton 可服务端渲染', async () => {
    const html = await renderServer(FluereButton, '确定')
    expect(html).toContain('fui-button')
    expect(html).toContain('确定')
  })

  it('FluereInput 可服务端渲染', async () => {
    const html = await renderServer(FluereInput)
    expect(html).toContain('fui-input')
  })

  it('FluereInput 的密码 / 标题 / 多行形态可服务端渲染', async () => {
    // 密码：服务端就该渲染掩码串（真值不进 HTML）；显示按钮要等挂载后量到宽度才出现
    const passwordApp = createSSRApp({
      render: () =>
        h(FluereInput, {
          type: 'password',
          passwordChar: '#',
          header: '密码',
          description: '至少 8 位',
          modelValue: 'secret',
        }),
    })
    const passwordHtml = await renderToString(passwordApp)
    expect(passwordHtml).toContain('fui-input__header')
    expect(passwordHtml).toContain('fui-input__description')
    expect(passwordHtml).toContain('value="######"')
    expect(passwordHtml).not.toContain('value="secret"')
    expect(passwordHtml).not.toContain('fui-input__reveal')

    // 多行：渲染 textarea
    const multilineApp = createSSRApp({
      render: () => h(FluereInput, { multiline: true, rows: 4, modelValue: '多行' }),
    })
    const multilineHtml = await renderToString(multilineApp)
    expect(multilineHtml).toContain('<textarea')
    expect(multilineHtml).toContain('rows="4"')
  })

  it('FluereCheckbox 可服务端渲染（复用 reka CheckboxRoot + VueUse，回归无浏览器 API 依赖）', async () => {
    const html = await renderServer(FluereCheckbox, '接收通知')
    expect(html).toContain('fui-checkbox')
    expect(html).toContain('接收通知')
  })

  it('FluereScrollView 可服务端渲染（回归：matchMedia SSR 崩溃）', async () => {
    const html = await renderServer(FluereScrollView, '滚动内容')
    expect(html).toContain('fui-scrollview')
    expect(html).toContain('滚动内容')
  })

  it('FluereToggleSwitch 可服务端渲染（纯客户端指针交互，setup 无浏览器 API 依赖）', async () => {
    const html = await renderServer(FluereToggleSwitch, '夜间模式')
    expect(html).toContain('fui-switch')
    expect(html).toContain('role="switch"')
    expect(html).toContain('夜间模式')
  })

  it('FluereSlider 可服务端渲染（复用 reka Slider，ResizeObserver / pointer capture 均在挂载后）', async () => {
    const app = createSSRApp({
      render: () => h(FluereSlider, { modelValue: 30, header: '音量' }),
    })
    const html = await renderToString(app)
    expect(html).toContain('fui-slider')
    expect(html).toContain('role="slider"')
    // SSR 阶段不含 aria-valuenow：它由 reka 的 collection 下标推导，首帧下标尚未回填，
    // 挂载后才会补上；SSR 阶段断言不依赖下标的那些语义
    expect(html).toContain('aria-valuemin="0"')
    expect(html).toContain('aria-valuemax="100"')
    expect(html).toContain('aria-orientation="horizontal"')
    expect(html).toContain('音量')
  })

  it('FluereRadioGroup + FluereRadioButton 可服务端渲染（复用 reka RadioGroup，回归 roving focus 无浏览器 API 依赖）', async () => {
    const app = createSSRApp({
      render: () =>
        h(FluereRadioGroup, { modelValue: 'a' }, () => [
          h(FluereRadioButton, { value: 'a' }, () => '苹果'),
          h(FluereRadioButton, { value: 'b' }, () => '香蕉'),
        ]),
    })
    const html = await renderToString(app)
    expect(html).toContain('role="radiogroup"')
    expect(html).toContain('role="radio"')
    expect(html).toContain('苹果')
    expect(html).toContain('data-state="checked"')
  })

  it('FluereNumberBox 可服务端渲染（取值 / 格式化均为纯函数，启动阶段不碰定时器与浏览器 API）', async () => {
    const app = createSSRApp({
      render: () =>
        h(FluereNumberBox, {
          modelValue: 12,
          header: '数量',
          spinButtonPlacementMode: 'inline',
        }),
    })
    const html = await renderToString(app)
    expect(html).toContain('fui-number-box')
    expect(html).toContain('role="spinbutton"')
    expect(html).toContain('aria-valuenow="12"')
    expect(html).toContain('value="12"')
    expect(html).toContain('数量')
    // 未显式给出 min / max 时不渲染 aria-valuemin / aria-valuemax（对应 WinUI 只在
    // Minimum/Maximum 被改写时才拼进 UIA name 的口径）
    expect(html).not.toContain('aria-valuemin')
    expect(html).not.toContain('aria-valuemax')
  })

  it('FluereDatePicker 直出本地化日期和表单值，预开时也不渲染滚轮浮层', async () => {
    const html = await renderUnder('en', () =>
      h(FluereDatePicker, { modelValue: '2024-02-29', name: 'birthday', open: true }),
    )
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('February')
    expect(html).toContain('value="2024-02-29"')
    expect(html).not.toContain('role="dialog"')
    expect(html).not.toContain('role="spinbutton"')
  })

  it('FluereProgressRing 可服务端渲染（纯 SVG + CSS 动画，setup 无浏览器 API 依赖）', async () => {
    const html = await renderServer(FluereProgressRing)
    expect(html).toContain('fui-pr')
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('fui-pr__arc')
    // determinate 语义同步进 SSR 标记
    const app = createSSRApp({
      render: () => h(FluereProgressRing, { indeterminate: false, modelValue: 40 }),
    })
    const determinateHtml = await renderToString(app)
    expect(determinateHtml).toContain('aria-valuenow="40"')
    expect(determinateHtml).toContain('aria-valuetext="40%"')
  })

  it('FluereProgressBar 可服务端渲染（纯 div + CSS 动画，复用 reka ProgressRoot）', async () => {
    const app = createSSRApp({
      render: () => h(FluereProgressBar, { modelValue: 30, label: '下载进度' }),
    })
    const html = await renderToString(app)
    expect(html).toContain('fui-pb')
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('data-state="determinate"')
    expect(html).toContain('aria-valuenow="30"')
    expect(html).toContain('aria-valuetext="30%"')
    expect(html).toContain('aria-label="下载进度"')
    expect(html).toContain('fui-pb__track')
    // 不确定态：不渲染 RangeValue 语义（对齐 ProgressBarAutomationPeer）
    const indeterminate = createSSRApp({
      render: () => h(FluereProgressBar, { indeterminate: true }),
    })
    const indeterminateHtml = await renderToString(indeterminate)
    expect(indeterminateHtml).toContain('data-state="indeterminate"')
    expect(indeterminateHtml).not.toContain('aria-valuenow')
    expect(indeterminateHtml).not.toContain('aria-valuemin')
  })

  it('FluereInfoBar 可服务端渲染（方向测量只在 onMounted 内建 ResizeObserver，SSR 落横排）', async () => {
    const closed = createSSRApp({
      render: () => h(FluereInfoBar, { title: '默认收起' }),
    })
    const closedHtml = await renderToString(closed)
    expect(closedHtml).toContain('fui-infobar')
    // 缺省 IsOpen=false ⇒ 内容不渲染（对齐 ContentRoot.Visibility=Collapsed）
    expect(closedHtml).toContain('data-orientation="horizontal"')
    expect(closedHtml).not.toContain('fui-infobar__content')

    const app = createSSRApp({
      render: () =>
        h(
          FluereInfoBar,
          { open: true, title: '标题', message: '正文', severity: 'warning', label: '系统提示' },
          { content: () => '补充内容' },
        ),
    })
    const html = await renderToString(app)
    expect(html).toContain('role="status"')
    expect(html).toContain('data-severity="warning"')
    expect(html).toContain('aria-label="系统提示"')
    expect(html).toContain('标题')
    expect(html).toContain('正文')
    expect(html).toContain('补充内容')
    expect(html).toContain('fui-infobar__close')
    // 隐藏测量层承担方向判定，SSR 阶段同样输出（不影响布局、不进无障碍树）
    expect(html).toContain('aria-hidden="true"')
  })

  it('FluereInfoBadge 可服务端渲染（形态推导是纯 computed，setup 无浏览器 API 依赖）', async () => {
    // 缺省：Value=-1 且无 IconSource ⇒ Dot 形态，且不进无障碍树（对齐没有 AutomationPeer）
    const dot = createSSRApp({ render: () => h(FluereInfoBadge) })
    const dotHtml = await renderToString(dot)
    expect(dotHtml).toContain('fui-info-badge')
    expect(dotHtml).toContain('data-display-kind="dot"')
    expect(dotHtml).toContain('data-severity="accent"')
    expect(dotHtml).toContain('aria-hidden="true"')

    // Value 形态 + 可访问名
    const value = createSSRApp({
      render: () =>
        h(FluereInfoBadge, { value: 5, severity: 'critical', label: '收件箱，5 条通知' }),
    })
    const valueHtml = await renderToString(value)
    expect(valueHtml).toContain('data-display-kind="value"')
    expect(valueHtml).toContain('data-severity="critical"')
    expect(valueHtml).toContain('role="img"')
    expect(valueHtml).toContain('aria-label="收件箱，5 条通知"')
    expect(valueHtml).toContain('fui-info-badge__value')
    expect(valueHtml).toContain('>5<')

    // Icon 形态：`icon: true` 取 severity 的内建字形（SSR 直出 svg）
    const icon = createSSRApp({
      render: () => h(FluereInfoBadge, { severity: 'attention', icon: true }),
    })
    const iconHtml = await renderToString(icon)
    expect(iconHtml).toContain('data-display-kind="icon"')
    expect(iconHtml).toContain('fui-info-badge__icon')
    expect(iconHtml).toContain('<svg')
  })

  it('FluereCombobox 可服务端渲染（弹层走 Teleport + Presence，收起时不进首帧）', async () => {
    const app = createSSRApp({
      render: () =>
        h(FluereCombobox, {
          modelValue: 'b',
          header: '水果',
          placeholder: '选一个',
          items: [
            { value: 'a', text: 'Apple' },
            { value: 'b', text: 'Banana' },
          ],
        }),
    })
    const html = await renderToString(app)
    expect(html).toContain('fui-combobox')
    expect(html).toContain('role="combobox"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('readonly')
    expect(html).toContain('value="Banana"')
    expect(html).toContain('水果')
    // 收起态不渲染下拉内容
    expect(html).not.toContain('fui-combobox__popup')
  })

  it('FluereContentDialog 可服务端渲染（门户 + Presence 都延迟到客户端，SSR 输出为空）', async () => {
    // 关闭态：什么都不输出
    const closed = createSSRApp({
      render: () => h(FluereContentDialog, { title: '标题', primaryButtonText: '确定' }),
    })
    const closedHtml = await renderToString(closed)
    expect(closedHtml).not.toContain('role="dialog"')
    expect(closedHtml).not.toContain('fui-content-dialog')
    expect(closedHtml).not.toContain('fui-smoke')

    // 打开态：reka 的 Teleport 与 FluerePortal 都在 mounted 之前不渲染，
    // 服务端因此不会出现 teleport 占位，也就没有水合不匹配
    const opened = createSSRApp({
      render: () =>
        h(FluereContentDialog, {
          open: true,
          title: '标题',
          primaryButtonText: '确定',
          secondaryButtonText: '取消',
        }),
    })
    const openedHtml = await renderToString(opened)
    expect(openedHtml).not.toContain('role="dialog"')
    expect(openedHtml).not.toContain('fui-content-dialog')
  })

  it('FluereTooltip 可服务端渲染（触发元素进首帧，提示面延迟到客户端 Teleport）', async () => {
    // reka 的 Tooltip 必须挂在 TooltipProvider 之下（与 WinUI 的 ToolTipService 对位）
    const app = createSSRApp({
      render: () =>
        h(
          FluereTooltipProvider,
          {},
          {
            default: () =>
              h(
                FluereTooltip,
                { content: 'Simple ToolTip', open: true },
                { default: () => h('button', { type: 'button' }, '按钮') },
              ),
          },
        ),
    })
    const html = await renderToString(app)
    expect(html).toContain('按钮')
    // 提示面走 Teleport，`onMounted` 之前不渲染 ⇒ 服务端无占位、无水合不匹配
    expect(html).not.toContain('fui-tooltip')
    expect(html).not.toContain('<!--teleport start-->')
  })

  it('FluereSmokeLayer 可服务端渲染（浮层属纯客户端，SSR 不输出）', async () => {
    const app = createSSRApp({ render: () => h(FluereSmokeLayer, { open: true }) })
    const html = await renderToString(app)
    expect(html).not.toContain('fui-smoke')
  })

  it('FluereAppWindow / FluereCaptionButtons 可服务端渲染（标题栏槽位 + caption 字形）', async () => {
    const app = createSSRApp({
      render: () =>
        h(
          FluereAppWindow,
          { title: '设置', subtitle: '21RU0000CD' },
          {
            'content': () => h('div', {}, '内容'),
            'right-header': () => h('div', {}, '右头'),
          },
        ),
    })
    const html = await renderToString(app)
    expect(html).toContain('fui-app-window')
    expect(html).toContain('fui-caption-buttons')
    expect(html).toContain('设置')
    expect(html).toContain('右头')
    // 有 RightHeader ⇒ 高度档位 expanded（对齐 UpdateHeight 的判据）
    expect(html).toContain('data-titlebar-size="expanded"')
    // 拖拽相关逻辑只在 pointer 事件里，服务端不得出现任何浏览器 API 崩溃
    expect(html).toContain('fui-app-window__titlebar')
  })
})

describe('SSR 兼容性（i18n：locale 内建文案 + 并发不串语言）', () => {
  it('NumberBox 内联按钮在 locale=en 下 SSR 直出英文可访问名', async () => {
    const html = await renderUnder('en', () =>
      h(FluereNumberBox, { spinButtonPlacementMode: 'inline' }),
    )
    expect(html).toContain('aria-label="Increase"')
    expect(html).toContain('aria-label="Decrease"')
    // 默认（无 provider）应为中文内置缺省
    const zh = await renderUnder('zh-Hans', () =>
      h(FluereNumberBox, { spinButtonPlacementMode: 'inline' }),
    )
    expect(zh).toContain('aria-label="增加"')
  })

  it('InfoBar 关闭按钮在 locale=en 下 SSR 直出 Close', async () => {
    const en = await renderUnder('en', () =>
      h(FluereInfoBar, { open: true, title: 't', message: 'm' }),
    )
    expect(en).toContain('aria-label="Close"')
    const zh = await renderUnder('zh-Hans', () =>
      h(FluereInfoBar, { open: true, title: 't', message: 'm' }),
    )
    expect(zh).toContain('aria-label="关闭"')
  })

  it('ProgressRing / ProgressBar 不确定态在 locale=en 下 SSR 直出 Loading', async () => {
    const ring = await renderUnder('en', () => h(FluereProgressRing))
    expect(ring).toContain('aria-label="Loading"')
    const bar = await renderUnder('en', () => h(FluereProgressBar, { indeterminate: true }))
    expect(bar).toContain('aria-label="Loading"')
  })

  it('AppWindow 返回 / 导航按钮与 caption 按钮在 locale 下 SSR 直出对应可访问名', async () => {
    const en = await renderUnder('en', () =>
      h(FluereAppWindow, { isBackButtonVisible: true, isPaneToggleButtonVisible: true }),
    )
    expect(en).toContain('aria-label="Back"')
    expect(en).toContain('aria-label="Toggle Navigation"')
    expect(en).toContain('aria-label="Minimize"')
    expect(en).toContain('aria-label="Close"')

    const zh = await renderUnder('zh-Hans', () =>
      h(FluereAppWindow, { isBackButtonVisible: true, isPaneToggleButtonVisible: true }),
    )
    expect(zh).toContain('aria-label="返回"')
    expect(zh).toContain('aria-label="切换导航"')
    expect(zh).toContain('aria-label="最小化"')
    expect(zh).toContain('aria-label="关闭"')

    // 独立使用时同样取内建文案（scope=caption-buttons，无 Provider 时缺省 zh-Hans）
    const standalone = await renderUnder('en', () => h(FluereCaptionButtons, { maximized: true }))
    expect(standalone).toContain('aria-label="Restore Down"')
  })

  it('NavigationView 直出导航项，内建文案跟随 locale（含递归子项与设置项）', async () => {
    const nav = (locale: string) =>
      renderUnder(locale, () =>
        h(
          FluereNavigationView,
          { label: 'Nav' },
          {
            default: () => [
              h(FluereNavigationViewItem, { value: 'home', content: 'Home' }),
              h(
                FluereNavigationViewItem,
                { value: 'music', content: 'Music' },
                {
                  children: () => [
                    h(FluereNavigationViewItem, { value: 'albums', content: 'Albums' }),
                  ],
                },
              ),
            ],
          },
        ),
      )

    const en = await nav('en')
    // 导航区有名字、项直出（SSR 不依赖 ResizeObserver 的实测宽度）
    expect(en).toContain('class="fui-navigation-view__nav"')
    expect(en).toContain('aria-label="Nav"')
    expect(en).toContain('data-value="home"')
    expect(en).toContain('data-value="music"')
    // 未展开的父项：子项不直出
    expect(en).not.toContain('data-value="albums"')
    // 设置项文案来自 scope=navigation-view 的 slice
    expect(en).toContain('aria-label="Settings"')

    const zh = await nav('zh-Hans')
    expect(zh).toContain('aria-label="设置"')
    expect(zh).toContain('Home')
  })

  it('TabView 直出 tab 条与面板，内建文案跟随 locale（含 v-for 之外的手写子项）', async () => {
    const tabs = (locale: string) =>
      renderUnder(locale, () =>
        h(
          FluereTabView,
          { label: 'Tabs' },
          {
            default: () => [
              h(FluereTabViewItem, { header: 'One' }, { default: () => 'panel-one' }),
              h(FluereTabViewItem, { header: 'Two' }, { default: () => 'panel-two' }),
            ],
          },
        ),
      )

    const en = await tabs('en')
    expect(en).toContain('role="tablist"')
    expect(en).toContain('aria-label="Add New Tab"')
    expect(en).toContain('aria-label="Close Tab"')
    // 只挂载选中面板的内容（默认选中第 0 个）
    expect(en).toContain('panel-one')
    expect(en).not.toContain('panel-two')

    const zh = await tabs('zh-Hans')
    expect(zh).toContain('aria-label="添加新标签页"')
    expect(zh).toContain('aria-label="关闭标签页"')
    expect(zh).toContain('One')
  })

  it('两个并发 SSR 请求在不同 locale 下渲染，互不串语言（实例级 context）', async () => {
    const [zh, en] = await Promise.all([
      renderUnder('zh-Hans', () => h(FluereProgressBar, { indeterminate: true })),
      renderUnder('en', () => h(FluereProgressBar, { indeterminate: true })),
    ])
    expect(zh).toContain('加载中')
    expect(en).toContain('Loading')
    expect(zh).not.toContain('Loading')
    expect(en).not.toContain('加载中')
  })
  it('FluereSplitButton / ToggleSplitButton 可服务端渲染（受控预开也不产生门户占位）', async () => {
    const split = await renderServer(FluereSplitButton, '新建')
    expect(split).toContain('fui-split-button')
    expect(split).toContain('新建')
    // SSR 期没有锚点元素（`anchor` = 控件根 ref 尚未赋值），菜单族不渲染面板：
    // 预开状态下也只直出控件本体，面板要等客户端挂载后才有锚点
    const preOpened = await renderServer(
      h(FluereSplitButton, { open: true, label: '新建' }),
      '新建',
    )
    expect(preOpened).toContain('fui-split-button')
    expect(preOpened).not.toContain('role="menu"')
    expect(preOpened).not.toContain('fui-menu-flyout__presenter')

    const toggle = await renderServer(
      h(FluereToggleSplitButton, { checked: true, label: '固定' }),
      '固定',
    )
    expect(toggle).toContain('fui-split-button')
    expect(toggle).toContain('aria-pressed="true"')
  })
  it('FluereMenuFlyout 可服务端渲染（关闭态只直出触发器，无浏览器 API 依赖）', async () => {
    const app = createSSRApp({
      render: () =>
        h(
          FluereMenuFlyout,
          { label: '菜单' },
          {
            default: () => h('button', { type: 'button' }, '菜单'),
            content: () => h(FluereMenuFlyoutItem, { text: '新建' }),
          },
        ),
    })
    const html = await renderToString(app)
    expect(html).toContain('aria-haspopup="menu"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('菜单')
    // 关闭态不直出菜单面板（面板由客户端交互后挂载）
    expect(html).not.toContain('role="menu"')
  })
  it('FluereText 可服务端渲染（纯样式组件，setup 无浏览器 API 依赖）', async () => {
    const html = await renderServer(FluereText, '标题')
    expect(html).toContain('fui-text')
    expect(html).toContain('fui-text--body')
    expect(html).toContain('data-variant="body"')
    expect(html).toContain('标题')

    // `as` 换成语义标签时 SSR 直出对应标签
    const headingApp = createSSRApp({
      render: () => h(FluereText, { as: 'h1', variant: 'titleLarge' }, { default: () => '标题' }),
    })
    const headingHtml = await renderToString(headingApp)
    expect(headingHtml).toContain('<h1')
    expect(headingHtml).toContain('fui-text--titleLarge')
  })
})
