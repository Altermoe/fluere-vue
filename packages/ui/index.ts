// 引入全局 Fluent token CSS 变量（组件 scoped style 依赖 var(--TokenName)）
// oxlint-disable-next-line import/no-unassigned-import
import '@fluere-vue/designs/tokens.css'
// 共享原语样式：WinUI 双层焦点矩形（非 scoped，理由见该文件头注释；0.4.3）
// oxlint-disable-next-line import/no-unassigned-import
import './src/focus-visual/focus-visual.css'
// NavigationView 的行视觉（非 scoped，理由见该文件头注释；0.5.4）——
// 同一套行由父组件（内置设置项）与递归列表组件分别渲染，两个 scopeId 不同
// oxlint-disable-next-line import/no-unassigned-import
import './src/navigation-view/navigation-view.css'
import FluereAppWindow from './src/app-window/app-window.vue'
import FluereCaptionButtons from './src/app-window/caption-buttons.vue'
import FluereButton from './src/button/button.vue'
import FluereCheckbox from './src/checkbox/checkbox.vue'
import FluereCombobox from './src/combobox/combobox.vue'
import FluereConfigProvider from './src/config-provider/config-provider.vue'
import FluereContentDialog from './src/content-dialog/content-dialog.vue'
import FluereDatePicker from './src/date-picker/date-picker.vue'
import { FLYOUT_TIERS, acquireLayer, openLayerCount } from './src/flyout/layer-stack'
import { useFlyout } from './src/flyout/use-flyout'
// 共享原语（0.4.0 基建）：先 import 再本地 export —— 与下面组件一致。
// 不要写成 `export { A, B } from '...'`：当前 Vite 变换会把其中的常量再导出
// 提成一个引用本地绑定的 `export { A }`，而对应的 import 不生成，产物在运行期报
// 「Export 'A' is not defined in module」，文档站整页 500（2026-10-13 踩过）。
import { FOCUS_VISUAL_CLASS, useFocusVisual } from './src/focus-visual/use-focus-visual'
import FluereInfoBadge from './src/info-badge/info-badge.vue'
import FluereInfoBar from './src/infobar/infobar.vue'
import FluereInput from './src/input/input.vue'
import FluereMenuFlyoutItem from './src/menu-flyout/menu-flyout-item.vue'
import FluereMenuFlyoutSeparator from './src/menu-flyout/menu-flyout-separator.vue'
import FluereMenuFlyoutSubItem from './src/menu-flyout/menu-flyout-sub-item.vue'
import FluereMenuFlyoutToggleItem from './src/menu-flyout/menu-flyout-toggle-item.vue'
import FluereMenuFlyout from './src/menu-flyout/menu-flyout.vue'
// 内置「设置」项的保留哨兵值（消费方需要它来判断「选中的是不是设置项」，见 types.ts）
import { FLUERE_NAVIGATION_SETTINGS_VALUE } from './src/navigation-view/context'
import FluereNavigationViewItemHeader from './src/navigation-view/navigation-view-item-header.vue'
import FluereNavigationViewItemSeparator from './src/navigation-view/navigation-view-item-separator.vue'
import FluereNavigationViewItem from './src/navigation-view/navigation-view-item.vue'
import FluereNavigationView from './src/navigation-view/navigation-view.vue'
import FluereNumberBox from './src/number-box/number-box.vue'
import FluereSmokeLayer from './src/overlay/smoke-layer.vue'
import FluereProgressBar from './src/progress-bar/progress-bar.vue'
import FluereProgressRing from './src/progress-ring/progress-ring.vue'
import FluereRadioButton from './src/radio/radio-button.vue'
import FluereRadioGroup from './src/radio/radio-group.vue'
import FluereScrollView from './src/scrollview/scroll-view.vue'
import { SCROLL_VIEW_AGENT_EVENTS } from './src/scrollview/use-agent-surface'
import FluereSelect from './src/select/select.vue'
import FluereSlider from './src/slider/slider.vue'
import FluereSplitButton from './src/split-button/split-button.vue'
import FluereToggleSplitButton from './src/split-button/toggle-split-button.vue'
import FluereTabViewItem from './src/tab-view/tab-view-item.vue'
import FluereTabView from './src/tab-view/tab-view.vue'
import FluereText from './src/text/text.vue'
import FluereToggleButton from './src/toggle-button/toggle-button.vue'
import FluereToggleGroupItem from './src/toggle-group/toggle-group-item.vue'
import FluereToggleGroup from './src/toggle-group/toggle-group.vue'
import FluereToggleSwitch from './src/toggle-switch/toggle-switch.vue'
import FluereTooltipProvider from './src/tooltip/tooltip-provider.vue'
import FluereTooltip from './src/tooltip/tooltip.vue'

export {
  FluereAppWindow,
  FluereButton,
  FluereCaptionButtons,
  FluereCheckbox,
  FluereCombobox,
  FluereConfigProvider,
  FluereContentDialog,
  FluereDatePicker,
  FluereInfoBadge,
  FluereInfoBar,
  FluereInput,
  FluereMenuFlyout,
  FluereMenuFlyoutItem,
  FluereMenuFlyoutSeparator,
  FluereMenuFlyoutSubItem,
  FluereMenuFlyoutToggleItem,
  FluereNavigationView,
  FluereNavigationViewItem,
  FluereNavigationViewItemHeader,
  FluereNavigationViewItemSeparator,
  FluereNumberBox,
  FluereProgressBar,
  FluereProgressRing,
  FluereRadioButton,
  FluereRadioGroup,
  FluereScrollView,
  FluereSelect,
  FluereSlider,
  FluereSmokeLayer,
  FluereSplitButton,
  FluereTabView,
  FluereTabViewItem,
  FluereText,
  FluereToggleButton,
  FluereToggleGroup,
  FluereToggleGroupItem,
  FluereToggleSplitButton,
  FluereToggleSwitch,
  FluereTooltip,
  FluereTooltipProvider,
  SCROLL_VIEW_AGENT_EVENTS,
  // NavigationView 内置「设置」项的保留哨兵值（消费方据此判断「选中的是不是设置项」）
  FLUERE_NAVIGATION_SETTINGS_VALUE,
  // 共享原语（0.4.0 基建）
  FOCUS_VISUAL_CLASS,
  useFocusVisual,
  FLYOUT_TIERS,
  acquireLayer,
  openLayerCount,
  useFlyout,
}
export type { FlyoutTier } from './src/flyout/layer-stack'
export type {
  FlyoutCloseReason,
  FlyoutHasPopup,
  UseFlyoutOptions,
  UseFlyoutReturn,
} from './src/flyout/use-flyout'
export type {
  UseFocusVisualOptions,
  UseFocusVisualReturn,
} from './src/focus-visual/use-focus-visual'
export type { FluereButtonProps } from './src/button/button.vue'
export type { FluereTextAlignment, FluereTextProps, FluereTextVariant } from './src/text/types'
export type { FluereToggleButtonProps } from './src/toggle-button/toggle-button.vue'
export type {
  FluereSplitButtonFlyoutSlotProps,
  FluereSplitButtonProps,
  FluereSplitButtonSelectEventArgs,
  FluereToggleSplitButtonProps,
} from './src/split-button/types'
export type {
  FluereSelectChangeEventArgs,
  FluereSelectItem,
  FluereSelectProps,
} from './src/select/select.vue'
export type { FluereToggleGroupProps } from './src/toggle-group/toggle-group.vue'
export type { FluereToggleGroupItemProps } from './src/toggle-group/toggle-group-item.vue'
export type {
  FluereAppWindowDisplayMode,
  FluereAppWindowDragEndEventArgs,
  FluereAppWindowDragMoveEventArgs,
  FluereAppWindowDragStartEventArgs,
  FluereAppWindowLeftHeaderSpacing,
  FluereAppWindowProps,
  FluereAppWindowTitleBarDoubleClickEventArgs,
  FluereAppWindowTitleBarSize,
  FluereCaptionButtonsLabels,
  FluereCaptionButtonsProps,
} from './src/app-window/types'
export type {
  FluereDatePickerProps,
  FluereDatePickerChangeEventArgs,
} from './src/date-picker/date-picker.vue'
export type { FluereCheckboxProps } from './src/checkbox/checkbox.vue'
export type { FluereConfigProviderProps } from './src/config-provider/config-provider.vue'
export type {
  FluereComboboxItem,
  FluereComboboxProps,
  FluereComboboxSelectionChangedEventArgs,
  FluereComboboxSelectionChangedTrigger,
  FluereComboboxTextSubmittedEventArgs,
} from './src/combobox/types'
export type {
  FluereContentDialogButton,
  FluereContentDialogButtonClickEventArgs,
  FluereContentDialogButtonKind,
  FluereContentDialogButtonVisibility,
  FluereContentDialogClosedEventArgs,
  FluereContentDialogClosingEventArgs,
  FluereContentDialogProps,
  FluereContentDialogResult,
} from './src/content-dialog/types'
export type {
  FluereInfoBadgeDisplayKind,
  FluereInfoBadgeIconSeverity,
  FluereInfoBadgeProps,
  FluereInfoBadgeSeverity,
} from './src/info-badge/types'
export type {
  FluereInfoBarClosedEventArgs,
  FluereInfoBarClosingEventArgs,
  FluereInfoBarCloseReason,
  FluereInfoBarProps,
  FluereInfoBarSeverity,
} from './src/infobar/types'
export type { FluereInputProps } from './src/input/input.vue'
export type { FluerePasswordRevealMode } from './src/input/types'
export type {
  FluereMenuFlyoutCloseReason,
  FluereMenuFlyoutItemProps,
  FluereMenuFlyoutPlacement,
  FluereMenuFlyoutProps,
  FluereMenuFlyoutSelectEventArgs,
  FluereMenuFlyoutSubItemProps,
  FluereMenuFlyoutToggleItemProps,
} from './src/menu-flyout/types'
export type {
  FluereNavigationDisplayMode,
  FluereNavigationDisplayModeChangedEventArgs,
  FluereNavigationItemInvokedEventArgs,
  FluereNavigationPaneDisplayMode,
  FluereNavigationSelectionChangedEventArgs,
  FluereNavigationSelectionFollowsFocus,
  FluereNavigationViewItemHeaderProps,
  FluereNavigationViewItemProps,
  FluereNavigationViewProps,
} from './src/navigation-view/types'
export type {
  FluereNumberBoxProps,
  FluereNumberBoxSpinButtonPlacementMode,
  FluereNumberBoxValidationMode,
  FluereNumberBoxValueChangedEventArgs,
} from './src/number-box/types'
export type { FluereProgressBarProps } from './src/progress-bar/progress-bar.vue'
export type { FluereSmokeLayerProps } from './src/overlay/smoke-layer.vue'
export type {
  FluereProgressRingProps,
  FluereProgressRingSize,
} from './src/progress-ring/progress-ring.vue'
export type { FluereRadioButtonProps } from './src/radio/radio-button.vue'
export type { FluereRadioGroupProps } from './src/radio/radio-group.vue'
export type {
  FluereTooltipAlign,
  FluereTooltipPlacement,
  FluereTooltipProps,
  FluereTooltipProviderProps,
} from './src/tooltip/types'
export type {
  FluereToggleSwitchProps,
  FluereToggleSwitchSize,
} from './src/toggle-switch/toggle-switch.vue'
export type {
  FluereTabViewCloseButtonOverlayMode,
  FluereTabViewItemProps,
  FluereTabViewProps,
  FluereTabViewTabCloseRequestedEventArgs,
  FluereTabViewWidthMode,
} from './src/tab-view/types'
export type {
  FluereSliderOrientation,
  FluereSliderProps,
  FluereSliderTickPlacement,
} from './src/slider/types'
export type { ScrollSnapPoint, ZoomSnapPoint } from './src/scrollview/snap-points'
export type {
  FluereScrollViewProps,
  ScrollingControllerSlot,
  ScrollingAgentBringIntoViewDetail,
  ScrollingAgentScrollDetail,
  ScrollingAgentSettledDetail,
  ScrollingAnchorRequestedEventArgs,
  ScrollingAnimationMode,
  ScrollingBringingIntoViewEventArgs,
  ScrollingChainMode,
  ScrollingContentOrientation,
  ScrollingInputKinds,
  ScrollingInteractionState,
  ScrollingRailMode,
  ScrollingScrollAnimationStartingEventArgs,
  ScrollingScrollBarVisibility,
  ScrollingScrollCompletedEventArgs,
  ScrollingScrollMode,
  ScrollingScrollOptions,
  ScrollingSnapPointsMode,
  ScrollingZoomAnimationStartingEventArgs,
  ScrollingZoomCompletedEventArgs,
  ScrollingZoomMode,
  ScrollingZoomOptions,
} from './src/scrollview/types'
