---
title: Scroll View 滚动视图
description: 用滚动视图平移、缩放超出视口的内容，并控制滚动条、焦点和吸附位置。
nav:
  title: Scroll View 滚动视图
---

# Scroll View 滚动视图

`FluereScrollView` 为长列表、横向卡片和可缩放画布提供滚动视口。给容器指定高度，滚动条会覆盖在内容边缘，不占用布局空间。

:ScrollViewHashWarning

## 基础用法（垂直）

默认的 `content-orientation="vertical"` 让内容与视口等宽，高度随内容增长。用滚轮、触摸或笔平移，也可以拖动滚动条。

`horizontalScrollMode` 和 `verticalScrollMode` 默认均为 `auto`。某一轴有可滚动距离或开启了缩放时，该轴的计算模式为 `enabled`。实际滚动仍需要可用空间。用 `disabled` 可关闭该轴的用户滚动。

::demo-block{title="基础用法（垂直）"}
#preview
:ScrollViewVerticalDemo
#code

```vue
<FluereScrollView class="h-80">
  <div v-for="index in 18" :key="index" class="p-fluent-m">第 {{ index }} 行</div>
</FluereScrollView>
```

::

## 横向滚动

`content-orientation="horizontal"` 让内容与视口等高，宽度随内容增长。按住 Shift 滚动滚轮，或横向滑动。

::demo-block{title="横向滚动"}
#preview
:ScrollViewHorizontalDemo
#code

```vue
<FluereScrollView class="h-40" content-orientation="horizontal">
  <div class="flex gap-fluent-m">
    <div v-for="index in 10" :key="index" class="w-56 shrink-0">卡片 {{ index }}</div>
  </div>
</FluereScrollView>
```

::

## 双向滚动

`content-orientation="both"` 允许内容沿两个方向扩展。点选一个按钮，再用方向键在网格中移动焦点。焦点移出视口时，视图会跟着滚动。

::demo-block{title="双向滚动与方向键导航"}
#preview
:ScrollViewBothDemo
#code

```vue
<FluereScrollView class="h-36 max-w-sm" content-orientation="both" xy-focus-keyboard-navigation>
  <div class="grid w-[32rem] grid-cols-4 gap-fluent-m p-fluent-l">
    <FluereToggleButton v-for="index in 16" :key="index">{{ index }}</FluereToggleButton>
  </div>
</FluereScrollView>
```

::

## 嵌套滚动

把指针放在内层 A 上，滚到底后继续滚动，外层会停在原位。换到内层 B 再试，外层会接着滚动。`horizontalScrollChainMode`、`verticalScrollChainMode` 和 `zoomChainMode` 分别决定在边界如何处理剩余位移或缩放量。

| 模式     | 滚轮滚动或缩放 | 触摸或笔平移、双指捏合 |
| -------- | -------------- | ---------------------- |
| `auto`   | 由当前视图处理 | 传给外层视图           |
| `always` | 传给外层视图   | 传给外层视图           |
| `never`  | 停在边界       | 停在边界               |

上表适用于内层支持该操作的情况。若内层在该方向没有可滚动距离或已禁用滚动，滚轮可交给外层。内层未开启缩放时，Ctrl 或 ⌘ 加滚轮可交给外层或浏览器处理。

::demo-block{title="比较 auto 和 always"}
#preview
:ScrollViewNestedDemo
#code

```vue
<FluereScrollView class="h-96">
  <FluereScrollView class="h-32">
    <div v-for="index in 10" :key="index" class="h-8">A · {{ index }}</div>
  </FluereScrollView>
  <FluereScrollView class="h-32" vertical-scroll-chain-mode="always">
    <div v-for="index in 10" :key="index" class="h-8">B · {{ index }}</div>
  </FluereScrollView>
  <div v-for="index in 6" :key="index" class="h-16">外层 · {{ index }}</div>
</FluereScrollView>
```

::

## 焦点滚动

Tab 或 `focus()` 将焦点移到内容区时，视图会尽量少滚动，让目标进入视口。可在 `bring-into-view` 事件中修改 `targetHorizontalOffset` 和 `targetVerticalOffset`，或将 `cancel` 设为 `true` 取消本次滚动。

- 方向键默认按步长滚动。启用 `xyFocusKeyboardNavigation` 后，方向键优先在对应方向查找可聚焦元素，找不到时再滚动。
- Page Up 和 Page Down 纵向翻页。Home 和 End 优先滚到纵向起点或终点，仅横向可滚时沿横轴移动。Web 端还支持空格下翻、Shift 加空格上翻。输入框保留编辑按键，按钮保留空格激活操作。
- 在支持 Gamepad API 的浏览器中，标准映射手柄控制当前拥有焦点的视图。方向键和左摇杆移动焦点，肩键横向翻页，扳机键纵向翻页。

## 缩放

设置 `zoom-mode="enabled"` 后，按住 Ctrl 或 ⌘ 滚动滚轮，以指针位置为中心缩放。也可以双指捏合。通过 `minZoomFactor` 和 `maxZoomFactor` 限制缩放范围。

::demo-block{title="缩放"}
#preview
:ScrollViewZoomDemo
#code

```vue
<FluereScrollView class="h-80" content-orientation="both" zoom-mode="enabled">
  <div class="w-[800px] h-[600px] bg-colorNeutralBackground2">
    按住 Ctrl 或 ⌘ 并滚动滚轮缩放
  </div>
</FluereScrollView>
```

::

## 吸附点

下面每行高 96 px。前两个按钮都请求滚到 128 px。默认情况下，视图吸附到最近的行首 96 px。传入 `snapPointsMode: 'ignore'` 后，视图会停在 128 px。也可以滚动列表，观察停下后的垂直偏移。

::demo-block{title="按行吸附"}
#preview
:ScrollViewSnapDemo
#code

```vue
<script setup lang="ts">
import { FluereScrollView } from '@fluere-vue/ui'
import { ref } from 'vue'

const sv = ref<InstanceType<typeof FluereScrollView>>()
</script>

<template>
  <FluereScrollView
    ref="sv"
    style="height: 192px"
    :vertical-snap-points="[{ offset: 0, interval: 96, start: 0, end: 384 }]"
  >
    <div
      v-for="index in 6"
      :key="index"
      style="height: 96px"
    >
      第 {{ index }} 行
    </div>
  </FluereScrollView>
  <button @click="sv?.scrollTo(0, 128)">吸附到行首</button>
  <button @click="sv?.scrollTo(0, 128, { snapPointsMode: 'ignore' })">忽略吸附</button>
  <button @click="sv?.scrollTo(0, 0)">回到顶部</button>
  {{ Math.round(sv?.verticalOffset ?? 0) }} px
</template>
```

::

`horizontalSnapPoints` 和 `verticalSnapPoints` 使用缩放前的内容坐标。`alignment` 指定内容点要对准的视口位置，可取 `near`（起始边，默认）、`center`（中心）或 `far`（结束边）。`zoomSnapPoints` 使用倍率，例如 `[1, 1.5, 2]`，无需设置对齐方式。

- 固定点可以用数字或对象表示，例如 `96`、`{ value: 96, alignment: 'center' }`。
- 重复点由 `{ offset, interval, start, end }` 定义。`start < end`，`offset` 是区间内的一个点，向两端每隔 `interval` 重复一次。间隔必须为正。重复区间可以相接，避免在区间内部再放其他点。
- `scrollTo`、`scrollBy`、`zoomTo` 和 `zoomBy` 默认吸附。`bringIntoView` 默认忽略吸附，避免焦点移出视口。可为单次调用显式选择 `snapPointsMode`。
- 方向键和滚动条两端的步进按钮会跳过当前位置的吸附点，避免一次小幅移动又回到原处。滚轮或触控板会先累计本次移动，在输入短暂停顿后吸附。

## 滚动条可见性

`auto` 仅在该轴允许滚动且有滚动距离时提供滚动条。鼠标悬停在滚动条上 400 ms 后，轨道和步进按钮开始展开。指针离开 500 ms 后开始收起。交互结束且指针离开滚动条后，鼠标指示条等待 2 秒再隐藏，触摸指示条等待 500 ms。

`visible` 让该轴的滚动条常驻。`hidden` 隐藏滚动条，仍可用滚轮、触摸和键盘滚动。

::demo-block{title="滚动条可见性"}
#preview
:ScrollViewBarVisibilityDemo
#code

```vue
<script setup lang="ts">
import { FluereScrollView } from '@fluere-vue/ui'

const modes = ['auto', 'visible', 'hidden'] as const
</script>

<template>
  <FluereScrollView
    v-for="visibility in modes"
    :key="visibility"
    class="h-40"
    :vertical-scroll-bar-visibility="visibility"
  >
    <div
      v-for="index in 12"
      :key="index"
      class="h-8"
    >
      {{ visibility }} · {{ index }}
    </div>
  </FluereScrollView>
</template>
```

::

## 自定义滚动控制器

Web 端可以用 `#horizontalScrollController` 或 `#verticalScrollController` 替换单轴滚动条。插槽是否渲染由该轴的滚动条可见性决定。控制器需要自行定位，并为内容留出空间。下面的垂直滑块把起点放在顶部，拖动时关闭动画。

::demo-block{title="用 Slider 控制滚动位置"}
#preview
:ScrollViewControllerDemo
#code

```vue
<FluereScrollView class="h-48">
  <div class="pr-fluent-xxxl">
    <div v-for="index in 12" :key="index" class="h-10">第 {{ index }} 行</div>
  </div>
  <template #verticalScrollController="{ offset, maxOffset, viewport, enabled, scrollTo }">
    <FluereSlider
      class="absolute top-0 right-0"
      orientation="vertical"
      inverted
      :vertical-length="viewport"
      label="垂直滚动位置"
      :model-value="offset"
      :max="maxOffset"
      :disabled="!enabled"
      @keydown.stop
      @update:model-value="scrollTo($event, { animationMode: 'disabled' })"
    />
  </template>
</FluereScrollView>
```

::

## 程序化 API

通过模板引用滚动或缩放视图。试着缩小内容，观察 `scrollableWidth`、`scrollableHeight` 和滚动条可见性如何变化。可见性的计算结果表示该轴是否渲染滚动条，自动淡出时也可能是 `visible`。

::demo-block{title="读取视图状态"}
#preview
:ScrollViewApiDemo
#code

```vue
<script setup lang="ts">
import { FluereScrollView } from '@fluere-vue/ui'
import { ref } from 'vue'

const sv = ref<InstanceType<typeof FluereScrollView>>()
</script>

<template>
  <FluereScrollView
    ref="sv"
    class="h-56"
    content-orientation="both"
    zoom-mode="enabled"
  >
    <div class="grid min-w-[48rem] grid-cols-8">
      <div
        v-for="index in 64"
        :key="index"
        class="h-14"
      >
        {{ index }}
      </div>
    </div>
  </FluereScrollView>
  <button @click="sv?.scrollBy(0, 120)">下滚 120 px</button>
  <button @click="sv?.scrollTo(0, 0)">回到顶部</button>
  <button @click="sv?.zoomBy(0.25)">放大</button>
  <button @click="sv?.zoomBy(-0.25)">缩小</button>
  {{ sv?.computedVerticalScrollMode }} · {{ sv?.computedVerticalScrollBarVisibility }}
</template>
```

::

## 动态内容与锚点

列表上方插入内容时，可以让正在阅读的行留在原位。给有稳定 `key` 的行添加 `data-can-scroll-anchor`，或调用 `registerAnchorCandidate`。组件会从视口内的候选元素中选择锚点。也可以在 `anchor-requested` 中修改 `anchorCandidates` 或指定 `anchorElement`。

两个轴的锚点比例默认为 `0`，从起始边计算。`0.5` 对应中心，`1` 对应结束边，`NaN` 禁用该轴的锚定。下例适用于日志列表。原本停在底部时，追加内容后仍贴着底部。

```vue
<FluereScrollView class="h-56" :vertical-anchor-ratio="1">
  <div v-for="entry in entries" :key="entry.id" data-can-scroll-anchor>
    {{ entry.message }}
  </div>
</FluereScrollView>
```

## 事件

在 `scroll-animation-starting` 或 `zoom-animation-starting` 的同步回调里调整 `duration`（毫秒）和 `easing`（类型为 `(progress: number) => number` 的进度函数），也可以改写 `endPosition` 或 `endZoomFactor`。下面将滚动时长改为 480 ms。系统开启减少动态效果时，默认跳过动画，仍会触发完成事件。

::demo-block{title="设置动画时长并跟踪完成事件"}
#preview
:ScrollViewEventsDemo
#code

```vue
<script setup lang="ts">
import { FluereScrollView } from '@fluere-vue/ui'
import type { ScrollingScrollAnimationStartingEventArgs } from '@fluere-vue/ui'
import { ref } from 'vue'

const sv = ref<InstanceType<typeof FluereScrollView>>()
const customizeScroll = (args: ScrollingScrollAnimationStartingEventArgs) => {
  args.duration = 480
}
const completedId = ref<number>()
</script>

<template>
  <FluereScrollView
    ref="sv"
    class="h-40"
    @scroll-animation-starting="customizeScroll"
    @scroll-completed="completedId = $event.correlationId"
  >
    <div
      v-for="index in 12"
      :key="index"
      class="h-8"
    >
      第 {{ index }} 行
    </div>
  </FluereScrollView>
  <button @click="sv?.scrollBy(0, 120)">下滚 120 px</button>
  <button @click="sv?.scrollTo(0, 0)">回到顶部</button>
  <code v-if="completedId !== undefined">scroll-completed #{{ completedId }}</code>
</template>
```

::

默认采用 Fluent 减速曲线。滚动时按直线距离的整数部分每像素 5 ms 计算，缩放时按倍率变化绝对值的整数部分每单位 250 ms 计算。默认时长限制在 50 至 1000 ms。将 `duration` 改为 `0` 可以直接到达终点。

## Agent / 自动化访问

组件通过 `transform` 改变内容位置。浏览器的 `scrollTop` 无法读出这里的偏移，`scrollIntoView()`、页内锚点、文本片段和 Playwright 的自动滚动也无法可靠定位视口外的元素。Web 端可通过根元素上的 DOM 属性和命令控制滚动，无需取得 Vue 实例。

### 只读反射属性

| 属性                | 说明                                                  |
| ------------------- | ----------------------------------------------------- |
| `data-scroll-x`     | 当前水平偏移，单位为像素                              |
| `data-scroll-y`     | 当前垂直偏移，单位为像素                              |
| `data-scroll-max-x` | 最大水平偏移                                          |
| `data-scroll-max-y` | 最大垂直偏移                                          |
| `data-zoom-factor`  | 当前缩放倍率                                          |
| `data-scroll-state` | `'idle' \| 'interaction' \| 'inertia' \| 'animation'` |

像素值已取整，可用 `el.dataset.scrollY === el.dataset.scrollMaxY` 判断是否到底。这些属性逐帧更新，避免用作 CSS 选择器。

### 命令事件

向目标 `.fui-scrollview` 根元素派发 `CustomEvent`。在嵌套视图中，即使命令冒泡，也只有最近的 ScrollView 响应。`fluere:scroll-settled` 回执会冒泡，等回执到达后再截图或断言。同一轮更新中的多个命令可能共用一次回执。

| DOM 事件                 | `event.detail`                                                      | 说明                                   |
| ------------------------ | ------------------------------------------------------------------- | -------------------------------------- |
| `fluere:scroll-to`       | `{ x?, y?, animationMode?, snapPointsMode? }`                       | 请求绝对偏移，未指定的轴保留当前值     |
| `fluere:scroll-by`       | `{ x?, y?, animationMode?, snapPointsMode? }`                       | 按增量滚动，缺省分量为 `0`             |
| `fluere:bring-into-view` | `{ element?, selector?, margin?, animationMode?, snapPointsMode? }` | 显示内容区内的目标，优先使用 `element` |
| `fluere:scroll-settled`  | `{ x, y, zoomFactor }`                                              | 视图稳定后由组件派发的回执             |

将 `animationMode` 和 `snapPointsMode` 直接放入 `detail`。例如，`animationMode: 'disabled'` 可跳过动画。将 `agentCommands` 设为 `false` 可关闭命令处理，根元素仍会更新只读属性。事件名也可以从 `@fluere-vue/ui` 导出的 `SCROLL_VIEW_AGENT_EVENTS` 读取。

::demo-block{title="向日志列表派发 DOM 命令"}
#preview
:ScrollViewAgentDemo
#code

```vue
<FluereScrollView class="h-56" data-log-view label="日志列表">
  <div v-for="index in 30" :key="index" class="h-8" :data-row="index">
    第 {{ index }} 行
  </div>
</FluereScrollView>
```

```js
const el = document.querySelector('[data-log-view]')
const settled = new Promise((resolve) =>
  el.addEventListener('fluere:scroll-settled', resolve, { once: true }),
)
el.dispatchEvent(
  new CustomEvent('fluere:bring-into-view', {
    detail: { selector: '[data-row="24"]', animationMode: 'disabled', snapPointsMode: 'ignore' },
  }),
)
await settled
const remaining = Number(el.dataset.scrollMaxY) - Number(el.dataset.scrollY)
```

::

## API

### 属性（Props）

| 属性（Props）                   | 类型                                             | 默认          | 说明                                               |
| ------------------------------- | ------------------------------------------------ | ------------- | -------------------------------------------------- |
| `contentOrientation`            | `'vertical' \| 'horizontal' \| 'both' \| 'none'` | `'vertical'`  | 内容可扩展的方向，`none` 将宽高都约束到视口        |
| `horizontalScrollMode`          | `'auto' \| 'enabled' \| 'disabled'`              | `'auto'`      | 水平滚动输入策略                                   |
| `verticalScrollMode`            | `'auto' \| 'enabled' \| 'disabled'`              | `'auto'`      | 垂直滚动输入策略                                   |
| `horizontalScrollBarVisibility` | `'auto' \| 'visible' \| 'hidden'`                | `'auto'`      | 水平滚动条可见性                                   |
| `verticalScrollBarVisibility`   | `'auto' \| 'visible' \| 'hidden'`                | `'auto'`      | 垂直滚动条可见性                                   |
| `horizontalScrollChainMode`     | `'auto' \| 'always' \| 'never'`                  | `'auto'`      | 水平滚动到边界时的传递方式                         |
| `verticalScrollChainMode`       | `'auto' \| 'always' \| 'never'`                  | `'auto'`      | 垂直滚动到边界时的传递方式                         |
| `horizontalScrollRailMode`      | `'enabled' \| 'disabled'`                        | `'enabled'`   | 水平平移时锁定方向                                 |
| `verticalScrollRailMode`        | `'enabled' \| 'disabled'`                        | `'enabled'`   | 垂直平移时锁定方向                                 |
| `zoomMode`                      | `'enabled' \| 'disabled'`                        | `'disabled'`  | 是否允许用户缩放                                   |
| `zoomChainMode`                 | `'auto' \| 'always' \| 'never'`                  | `'auto'`      | 缩放到边界时的传递方式                             |
| `minZoomFactor`                 | `number`                                         | `0.1`         | 最小缩放倍率                                       |
| `maxZoomFactor`                 | `number`                                         | `10`          | 最大缩放倍率                                       |
| `horizontalSnapPoints`          | `readonly ScrollSnapPoint[]`                     | `[]`          | 水平吸附点，使用未缩放的内容坐标                   |
| `verticalSnapPoints`            | `readonly ScrollSnapPoint[]`                     | `[]`          | 垂直吸附点，使用未缩放的内容坐标                   |
| `zoomSnapPoints`                | `readonly ZoomSnapPoint[]`                       | `[]`          | 缩放吸附倍率                                       |
| `horizontalAnchorRatio`         | `number`                                         | `0`           | 水平锚点比例，取值 0 到 1，`NaN` 禁用              |
| `verticalAnchorRatio`           | `number`                                         | `0`           | 垂直锚点比例，取值 0 到 1，`NaN` 禁用              |
| `ignoredInputKinds`             | `ScrollingInputKinds \| ScrollingInputKinds[]`   | `[]`          | 忽略一种或多种输入                                 |
| `xyFocusKeyboardNavigation`     | `boolean`                                        | `false`       | 方向键优先移动焦点                                 |
| `background`                    | `string`                                         | —             | 视图背景色                                         |
| `tabIndex`                      | `number`                                         | `0`           | 根元素的 Tab 键顺序                                |
| `label`                         | `string`                                         | —             | 设置可访问名和 `role="region"`                     |
| `locale`                        | `string`                                         | 跟随 Provider | 滚动条和步进按钮的可访问名称语言，回退到 `zh-Hans` |
| `agentCommands`                 | `boolean`                                        | `true`        | 响应 Web 端 DOM 命令                               |

`ScrollingInputKinds` 可取 `'none'`、`'touch'`、`'pen'`、`'mouseWheel'`、`'keyboard'`、`'gamepad'` 或 `'all'`。

### 事件（Events）

| 事件（Events）              | 载荷                                                  | 说明                                                        |
| --------------------------- | ----------------------------------------------------- | ----------------------------------------------------------- |
| `view-changed`              | —                                                     | 偏移或缩放发生变化，交互过程中连续触发                      |
| `extent-changed`            | —                                                     | 内容尺寸发生变化                                            |
| `state-changed`             | `'idle' \| 'interaction' \| 'inertia' \| 'animation'` | 交互状态发生变化                                            |
| `scroll-animation-starting` | `ScrollingScrollAnimationStartingEventArgs`           | 可修改 `endPosition`、`duration`、`easing`                  |
| `scroll-completed`          | `ScrollingScrollCompletedEventArgs`                   | 滚动结束，包含 `correlationId`                              |
| `zoom-animation-starting`   | `ScrollingZoomAnimationStartingEventArgs`             | 可修改 `endZoomFactor`、`centerPoint`、`duration`、`easing` |
| `zoom-completed`            | `ScrollingZoomCompletedEventArgs`                     | 缩放结束，包含 `correlationId`                              |
| `anchor-requested`          | `ScrollingAnchorRequestedEventArgs`                   | 可调整 `anchorCandidates` 或指定 `anchorElement`            |
| `bring-into-view`           | `ScrollingBringingIntoViewEventArgs`                  | 可调整目标偏移，或设 `cancel = true` 取消                   |

### 方法（Methods）

通过模板引用调用。滚动、缩放和 `bringIntoView` 返回操作的 `correlationId`，可与完成事件对应。下表中的 `Point` 表示 `{ x: number, y: number }`。从右向左排版时，水平偏移从右边缘计算。缩放中心 `centerPoint` 始终从视口左上角计算。

| 方法（Methods）             | 签名                                                                                           | 说明                                    |
| --------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------- |
| `scrollTo`                  | `(x: number, y: number, options?: ScrollingScrollOptions) => number`                           | 滚到绝对偏移                            |
| `scrollBy`                  | `(dx: number, dy: number, options?: ScrollingScrollOptions) => number`                         | 按增量滚动                              |
| `zoomTo`                    | `(zoom: number, centerPoint?: Point \| null, options?: ScrollingZoomOptions) => number`        | 缩放到指定倍率，默认以视口中心为原点    |
| `zoomBy`                    | `(delta: number, centerPoint?: Point \| null, options?: ScrollingZoomOptions) => number`       | 按增量缩放                              |
| `addScrollVelocity`         | `(velocity: Point, inertiaDecayRate?: Point \| null) => number`                                | 追加滚动速度，产生惯性滚动              |
| `addZoomVelocity`           | `(velocity: number, centerPoint?: Point \| null, inertiaDecayRate?: number \| null) => number` | 追加缩放速度                            |
| `bringIntoView`             | `(element: HTMLElement, options?: ScrollingScrollOptions & { margin?: number }) => number`     | 将内容区内的元素滚入视口，边距默认 0 px |
| `registerAnchorCandidate`   | `(element: HTMLElement) => void`                                                               | 注册锚点候选元素                        |
| `unregisterAnchorCandidate` | `(element: HTMLElement) => void`                                                               | 注销锚点候选元素                        |

`ScrollingScrollOptions` 和 `ScrollingZoomOptions` 支持两个可选字段。

- `animationMode` 默认为 `'auto'`，遵循 `prefers-reduced-motion`。可显式设为 `'enabled'` 或 `'disabled'`。
- `snapPointsMode` 可设为 `'default'`（应用吸附）或 `'ignore'`（忽略吸附）。仅 `bringIntoView` 默认取 `'ignore'`。

### 只读属性（Readonly）

| 只读属性                                | 类型                                                  | 说明                                                 |
| --------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| `horizontalOffset`                      | `number`                                              | 水平偏移                                             |
| `verticalOffset`                        | `number`                                              | 垂直偏移                                             |
| `zoomFactor`                            | `number`                                              | 当前缩放倍率                                         |
| `extentWidth`                           | `number`                                              | 未缩放的内容宽度                                     |
| `extentHeight`                          | `number`                                              | 未缩放的内容高度                                     |
| `viewportWidth`                         | `number`                                              | 视口宽度                                             |
| `viewportHeight`                        | `number`                                              | 视口高度                                             |
| `scrollableWidth`                       | `number`                                              | `max(0, extentWidth × zoomFactor − viewportWidth)`   |
| `scrollableHeight`                      | `number`                                              | `max(0, extentHeight × zoomFactor − viewportHeight)` |
| `computedHorizontalScrollMode`          | `'enabled' \| 'disabled'`                             | 计算后的水平滚动模式                                 |
| `computedVerticalScrollMode`            | `'enabled' \| 'disabled'`                             | 计算后的垂直滚动模式                                 |
| `computedHorizontalScrollBarVisibility` | `'visible' \| 'hidden'`                               | 是否渲染水平滚动条或控制器                           |
| `computedVerticalScrollBarVisibility`   | `'visible' \| 'hidden'`                               | 是否渲染垂直滚动条或控制器                           |
| `state`                                 | `'idle' \| 'interaction' \| 'inertia' \| 'animation'` | 当前交互状态                                         |
| `currentAnchor`                         | `HTMLElement \| undefined`                            | 当前生效的锚点元素                                   |

### 插槽（Slots）

| 插槽（Slots）                | 参数                      | 说明           |
| ---------------------------- | ------------------------- | -------------- |
| `default`                    | —                         | 滚动内容       |
| `horizontalScrollController` | `ScrollingControllerSlot` | 替换水平滚动条 |
| `verticalScrollController`   | `ScrollingControllerSlot` | 替换垂直滚动条 |

控制器插槽提供该轴的偏移 `offset`、最大偏移 `maxOffset`、视口尺寸 `viewport`（单位均为像素）以及可用状态 `enabled`。`scrollTo(value, options?)` 和 `scrollBy(delta, options?)` 接受 `ScrollingScrollOptions`，可用时返回操作编号，禁用时返回 `-1`。

## 对照版本与 Web 适配

本组件参考 WinUI Gallery v3.1.0 对应的 [WinUI 3 源码](https://github.com/microsoft/microsoft-ui-xaml/tree/b237d09/src/controls/dev)（`winui3/release/2.7.1-experimental`）中的 `ScrollView`、`ScrollPresenter` 和 `CommonStyles/ScrollBar_themeresources.xaml`。Web 端使用浏览器输入事件和动画帧实现滚动与缩放，并提供滚轮边界策略、空格翻页、`tabIndex`、控制器插槽和 DOM 命令。
