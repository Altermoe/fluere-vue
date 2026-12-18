---
title: Scroll View
description: Pan and zoom content that extends beyond the viewport. Control scrollbars, focus, and snap points.
nav:
  title: Scroll View
---

# Scroll View

Use `FluereScrollView` for long lists, horizontal cards, and zoomable canvases. Give the container a height. Its scrollbars overlay the edges of the content without taking up layout space.

:ScrollViewHashWarning

## Basic usage (vertical)

With the default `content-orientation="vertical"`, the content matches the viewport width and grows vertically. Use the wheel, pan with a finger or pen, or drag the scrollbar.

Both `horizontalScrollMode` and `verticalScrollMode` default to `auto`. An axis resolves to `enabled` when it has a scrollable range or zooming is enabled. Moving still requires available range. Use `disabled` to turn off user scrolling on that axis.

::demo-block{title="Basic usage (vertical)"}
#preview
:ScrollViewVerticalDemo
#code

```vue
<FluereScrollView class="h-80">
  <div v-for="index in 18" :key="index" class="p-fluent-m">Row {{ index }}</div>
</FluereScrollView>
```

::

## Horizontal scrolling

Set `content-orientation="horizontal"` to match the viewport height and let the content grow horizontally. Hold Shift while scrolling the wheel or swipe sideways.

::demo-block{title="Horizontal scrolling"}
#preview
:ScrollViewHorizontalDemo
#code

```vue
<FluereScrollView class="h-40" content-orientation="horizontal">
  <div class="flex gap-fluent-m">
    <div v-for="index in 10" :key="index" class="w-56 shrink-0">Card {{ index }}</div>
  </div>
</FluereScrollView>
```

::

## Bidirectional scrolling

With `content-orientation="both"`, the content can grow along both axes. Select a button, then use the arrow keys to move focus through the grid. The viewport follows focus as it moves out of view.

::demo-block{title="Pan and navigate with arrow keys"}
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

## Nested scrolling

Keep the pointer over inner view A and scroll past the end. The outer view stays put. Try the same action over B and the outer view continues scrolling. Use `horizontalScrollChainMode`, `verticalScrollChainMode`, and `zoomChainMode` to control what happens to the remaining movement or zoom at a boundary.

| Mode     | Wheel scrolling or zooming | Touch or pen panning and pinch zoom |
| -------- | -------------------------- | ----------------------------------- |
| `auto`   | Keep in the current view   | Pass to the parent view             |
| `always` | Pass to the parent view    | Pass to the parent view             |
| `never`  | Stop at the boundary       | Stop at the boundary                |

These rules apply when the inner view supports the operation. If the axis has no scrollable range or scrolling is disabled, the wheel can reach the parent. If zooming is off, Ctrl or ⌘ plus the wheel can reach a parent view or the browser.

::demo-block{title="Compare auto and always"}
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
  <div v-for="index in 6" :key="index" class="h-16">Outer · {{ index }}</div>
</FluereScrollView>
```

::

## Focus scrolling

When Tab or `focus()` moves focus into the content, the view scrolls just enough to reveal the target. In `bring-into-view`, change `targetHorizontalOffset` and `targetVerticalOffset` to adjust the destination, or set `cancel` to `true` to cancel the request.

- Arrow keys scroll in steps by default. With `xyFocusKeyboardNavigation` enabled, each arrow first looks for a focusable element in that direction and scrolls if none is found.
- Page Up and Page Down move one vertical page. Home and End use the vertical axis first, falling back to the horizontal axis when only that axis can scroll. On the web, Space pages down and Shift + Space pages up. Editable controls keep their editing keys, and Space still activates buttons.
- In browsers with the Gamepad API, a standard gamepad controls the focused view. The D-pad and left stick move focus, the shoulder buttons page horizontally, and the triggers page vertically.

## Zoom

Set `zoom-mode="enabled"` and hold Ctrl or ⌘ while scrolling the wheel to zoom around the pointer. You can also pinch with two fingers. Use `minZoomFactor` and `maxZoomFactor` to limit the zoom range.

::demo-block{title="Zoom"}
#preview
:ScrollViewZoomDemo
#code

```vue
<FluereScrollView class="h-80" content-orientation="both" zoom-mode="enabled">
  <div class="w-[800px] h-[600px] bg-colorNeutralBackground2">
    Hold Ctrl or ⌘ and scroll to zoom
  </div>
</FluereScrollView>
```

::

## Snap points

Each row is 96 px high. The first two buttons both request an offset of 128 px. By default the view snaps to the nearest row boundary at 96 px. With `snapPointsMode: 'ignore'` it stops at 128 px. You can also scroll the list and check the final offset.

::demo-block{title="Snap to rows"}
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
      Row {{ index }}
    </div>
  </FluereScrollView>
  <button @click="sv?.scrollTo(0, 128)">Snap to a row</button>
  <button @click="sv?.scrollTo(0, 128, { snapPointsMode: 'ignore' })">Ignore snap points</button>
  <button @click="sv?.scrollTo(0, 0)">Back to top</button>
  {{ Math.round(sv?.verticalOffset ?? 0) }} px
</template>
```

::

`horizontalSnapPoints` and `verticalSnapPoints` use unscaled content coordinates. Set `alignment` to align a point with the start (`near`, the default), center (`center`), or end (`far`) of the viewport. `zoomSnapPoints` takes zoom factors such as `[1, 1.5, 2]` and has no alignment option.

- For a fixed point, use a number or an object, such as `96` or `{ value: 96, alignment: 'center' }`.
- For repeated points, use `{ offset, interval, start, end }` with `start < end`. The point at `offset` must lie within the range and repeats in both directions at the positive `interval`. Ranges can share endpoints. Keep other points outside their interiors.
- `scrollTo`, `scrollBy`, `zoomTo`, and `zoomBy` snap by default. `bringIntoView` skips snapping by default to keep the focused item in view. Set `snapPointsMode` to override this per call.
- Arrow keys and the step buttons at either end of a scrollbar skip the current snap point so that even a small step can move the view forward. Wheel and trackpad input accumulates until a brief pause, then snaps.

## Scrollbar visibility

With `auto`, the scrollbar is available when scrolling is enabled on that axis and there is room to scroll. Hover over the bar for 400 ms to start expanding its track and step buttons. They start to collapse 500 ms after the pointer leaves. Once idle with the pointer off the bar, mouse indicators hide after 2 seconds and touch indicators after 500 ms.

Use `visible` to keep the bar on screen. With `hidden`, the bar disappears and wheel, touch, and keyboard scrolling remain available.

::demo-block{title="Scrollbar visibility"}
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

## Custom scroll controllers

On the web, replace either scrollbar with `#horizontalScrollController` or `#verticalScrollController`. The scrollbar visibility setting determines whether that slot renders. Position the control yourself and leave room for it beside the content. This vertical slider starts at the top and disables animation while dragging.

::demo-block{title="Control scrolling with a slider"}
#preview
:ScrollViewControllerDemo
#code

```vue
<FluereScrollView class="h-48">
  <div class="pr-fluent-xxxl">
    <div v-for="index in 12" :key="index" class="h-10">Row {{ index }}</div>
  </div>
  <template #verticalScrollController="{ offset, maxOffset, viewport, enabled, scrollTo }">
    <FluereSlider
      class="absolute top-0 right-0"
      orientation="vertical"
      inverted
      :vertical-length="viewport"
      label="Vertical scroll position"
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

## Programmatic API

Use a template ref to scroll or zoom. Zoom out and watch `scrollableWidth`, `scrollableHeight`, and the scrollbar visibility values change. Computed visibility tells you whether the bar is rendered. It can remain `visible` while the bar fades away.

::demo-block{title="Read the view state"}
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
  <button @click="sv?.scrollBy(0, 120)">Scroll down 120 px</button>
  <button @click="sv?.scrollTo(0, 0)">Back to top</button>
  <button @click="sv?.zoomBy(0.25)">Zoom in</button>
  <button @click="sv?.zoomBy(-0.25)">Zoom out</button>
  {{ sv?.computedVerticalScrollMode }} · {{ sv?.computedVerticalScrollBarVisibility }}
</template>
```

::

## Dynamic content and anchors

Keep the row being read in place when inserting items above it. Give each row a stable `key` and mark it with `data-can-scroll-anchor`, or call `registerAnchorCandidate`. The component chooses an anchor among visible candidates. In `anchor-requested` you can edit `anchorCandidates` or set `anchorElement` explicitly.

Both anchor ratios default to `0`, the start edge. Use `0.5` for the center, `1` for the end edge, and `NaN` to disable anchoring on an axis. With the following log list, a reader already at the bottom stays there as new entries arrive.

```vue
<FluereScrollView class="h-56" :vertical-anchor-ratio="1">
  <div v-for="entry in entries" :key="entry.id" data-can-scroll-anchor>
    {{ entry.message }}
  </div>
</FluereScrollView>
```

## Events

In a synchronous `scroll-animation-starting` or `zoom-animation-starting` handler, adjust `duration` in milliseconds and supply an `easing` function of type `(progress: number) => number`. You can also change `endPosition` or `endZoomFactor`. This example sets scroll duration to 480 ms. With reduced motion enabled, the default behavior skips animation and still emits the completion event.

::demo-block{title="Set the duration and track completion"}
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
      Row {{ index }}
    </div>
  </FluereScrollView>
  <button @click="sv?.scrollBy(0, 120)">Scroll down 120 px</button>
  <button @click="sv?.scrollTo(0, 0)">Back to top</button>
  <code v-if="completedId !== undefined">scroll-completed #{{ completedId }}</code>
</template>
```

::

The default easing is Fluent deceleration. Scrolling takes 5 ms per whole pixel of straight-line distance. Zooming takes 250 ms per whole unit of absolute change in zoom factor. Default durations range from 50 to 1000 ms. Set `duration` to `0` to jump to the destination.

## Agent / Automation access

The component moves content using `transform`. Browser `scrollTop` cannot report these offsets. Native `scrollIntoView()`, fragment links, text fragments, and Playwright auto-scrolling cannot reliably reach offscreen content. Web automation can use attributes and commands on the root element without a Vue instance.

### Read-only reflection attributes

| Attribute           | Description                                           |
| ------------------- | ----------------------------------------------------- |
| `data-scroll-x`     | Horizontal offset in pixels                           |
| `data-scroll-y`     | Vertical offset in pixels                             |
| `data-scroll-max-x` | Maximum horizontal offset                             |
| `data-scroll-max-y` | Maximum vertical offset                               |
| `data-zoom-factor`  | Current zoom factor                                   |
| `data-scroll-state` | `'idle' \| 'interaction' \| 'inertia' \| 'animation'` |

Pixel values are rounded. Test `el.dataset.scrollY === el.dataset.scrollMaxY` to check whether the view is at the bottom. Avoid CSS selectors that match these attributes because they update every frame.

### Command events

Dispatch a `CustomEvent` on the target `.fui-scrollview` root. In nested views, only the nearest ScrollView handles a command, even when it bubbles. Wait for the bubbling `fluere:scroll-settled` event before a screenshot or assertion. Multiple commands in one update can share a single receipt.

| DOM event                | `event.detail`                                                      | Description                                                            |
| ------------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `fluere:scroll-to`       | `{ x?, y?, animationMode?, snapPointsMode? }`                       | Request absolute offsets, keeping omitted axes at their current values |
| `fluere:scroll-by`       | `{ x?, y?, animationMode?, snapPointsMode? }`                       | Scroll by a delta, with omitted axes defaulting to `0`                 |
| `fluere:bring-into-view` | `{ element?, selector?, margin?, animationMode?, snapPointsMode? }` | Reveal a content descendant, preferring `element`                      |
| `fluere:scroll-settled`  | `{ x, y, zoomFactor }`                                              | Receipt emitted when the view settles                                  |

Set `animationMode` and `snapPointsMode` directly on `detail`. For example, use `animationMode: 'disabled'` to skip animation. Setting `agentCommands` to `false` turns off command handling and keeps the read-only attributes current. Event names are also available in `SCROLL_VIEW_AGENT_EVENTS` from `@fluere-vue/ui`.

::demo-block{title="Send DOM commands to a log list"}
#preview
:ScrollViewAgentDemo
#code

```vue
<FluereScrollView class="h-56" data-log-view label="Log list">
  <div v-for="index in 30" :key="index" class="h-8" :data-row="index">
    Row {{ index }}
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

### Props

| Prop                            | Type                                             | Default      | Description                                                                       |
| ------------------------------- | ------------------------------------------------ | ------------ | --------------------------------------------------------------------------------- |
| `contentOrientation`            | `'vertical' \| 'horizontal' \| 'both' \| 'none'` | `'vertical'` | Axes on which content can grow. `none` constrains both dimensions to the viewport |
| `horizontalScrollMode`          | `'auto' \| 'enabled' \| 'disabled'`              | `'auto'`     | Horizontal user scrolling policy                                                  |
| `verticalScrollMode`            | `'auto' \| 'enabled' \| 'disabled'`              | `'auto'`     | Vertical user scrolling policy                                                    |
| `horizontalScrollBarVisibility` | `'auto' \| 'visible' \| 'hidden'`                | `'auto'`     | Horizontal scrollbar visibility                                                   |
| `verticalScrollBarVisibility`   | `'auto' \| 'visible' \| 'hidden'`                | `'auto'`     | Vertical scrollbar visibility                                                     |
| `horizontalScrollChainMode`     | `'auto' \| 'always' \| 'never'`                  | `'auto'`     | Horizontal scroll chaining at a boundary                                          |
| `verticalScrollChainMode`       | `'auto' \| 'always' \| 'never'`                  | `'auto'`     | Vertical scroll chaining at a boundary                                            |
| `horizontalScrollRailMode`      | `'enabled' \| 'disabled'`                        | `'enabled'`  | Constrain horizontal panning to its axis                                          |
| `verticalScrollRailMode`        | `'enabled' \| 'disabled'`                        | `'enabled'`  | Constrain vertical panning to its axis                                            |
| `zoomMode`                      | `'enabled' \| 'disabled'`                        | `'disabled'` | Allow user zooming                                                                |
| `zoomChainMode`                 | `'auto' \| 'always' \| 'never'`                  | `'auto'`     | Zoom chaining at a limit                                                          |
| `minZoomFactor`                 | `number`                                         | `0.1`        | Minimum zoom factor                                                               |
| `maxZoomFactor`                 | `number`                                         | `10`         | Maximum zoom factor                                                               |
| `horizontalSnapPoints`          | `readonly ScrollSnapPoint[]`                     | `[]`         | Horizontal snap points in unscaled content coordinates                            |
| `verticalSnapPoints`            | `readonly ScrollSnapPoint[]`                     | `[]`         | Vertical snap points in unscaled content coordinates                              |
| `zoomSnapPoints`                | `readonly ZoomSnapPoint[]`                       | `[]`         | Zoom factors to snap to                                                           |
| `horizontalAnchorRatio`         | `number`                                         | `0`          | Horizontal anchor ratio from 0 to 1. `NaN` disables anchoring                     |
| `verticalAnchorRatio`           | `number`                                         | `0`          | Vertical anchor ratio from 0 to 1. `NaN` disables anchoring                       |
| `ignoredInputKinds`             | `ScrollingInputKinds \| ScrollingInputKinds[]`   | `[]`         | One or more input kinds to ignore                                                 |
| `xyFocusKeyboardNavigation`     | `boolean`                                        | `false`      | Prioritize directional focus navigation for arrow keys                            |
| `background`                    | `string`                                         | —            | View background color                                                             |
| `tabIndex`                      | `number`                                         | `0`          | Tab order of the root element                                                     |
| `label`                         | `string`                                         | —            | Set the accessible name and `role="region"`                                       |
| `locale`                        | `string`                                         | Inherited    | Language for scrollbar and step button labels. Falls back to `zh-Hans`            |
| `agentCommands`                 | `boolean`                                        | `true`       | Accept DOM commands on the web                                                    |

`ScrollingInputKinds` accepts `'none'`, `'touch'`, `'pen'`, `'mouseWheel'`, `'keyboard'`, `'gamepad'`, or `'all'`.

### Events

| Event                       | Payload                                               | Description                                                    |
| --------------------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| `view-changed`              | —                                                     | Offsets or zoom changed. Fires continuously during interaction |
| `extent-changed`            | —                                                     | Content size changed                                           |
| `state-changed`             | `'idle' \| 'interaction' \| 'inertia' \| 'animation'` | Interaction state changed                                      |
| `scroll-animation-starting` | `ScrollingScrollAnimationStartingEventArgs`           | Adjust `endPosition`, `duration`, or `easing`                  |
| `scroll-completed`          | `ScrollingScrollCompletedEventArgs`                   | A scroll operation ended. Includes `correlationId`             |
| `zoom-animation-starting`   | `ScrollingZoomAnimationStartingEventArgs`             | Adjust `endZoomFactor`, `centerPoint`, `duration`, or `easing` |
| `zoom-completed`            | `ScrollingZoomCompletedEventArgs`                     | A zoom operation ended. Includes `correlationId`               |
| `anchor-requested`          | `ScrollingAnchorRequestedEventArgs`                   | Edit `anchorCandidates` or select `anchorElement`              |
| `bring-into-view`           | `ScrollingBringingIntoViewEventArgs`                  | Adjust target offsets or set `cancel = true` to cancel         |

### Methods

Call these methods on a template ref. Scrolling, zooming, and `bringIntoView` return a `correlationId` that identifies the matching completion event. In the table, `Point` means `{ x: number, y: number }`. In right-to-left layouts, horizontal offsets start at the right edge. Zoom coordinates in `centerPoint` always start at the top left of the viewport.

| Method                      | Signature                                                                                      | Description                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `scrollTo`                  | `(x: number, y: number, options?: ScrollingScrollOptions) => number`                           | Scroll to absolute offsets                                              |
| `scrollBy`                  | `(dx: number, dy: number, options?: ScrollingScrollOptions) => number`                         | Scroll by a delta                                                       |
| `zoomTo`                    | `(zoom: number, centerPoint?: Point \| null, options?: ScrollingZoomOptions) => number`        | Zoom to a factor around the given point or the center of the viewport   |
| `zoomBy`                    | `(delta: number, centerPoint?: Point \| null, options?: ScrollingZoomOptions) => number`       | Add a delta to the zoom factor                                          |
| `addScrollVelocity`         | `(velocity: Point, inertiaDecayRate?: Point \| null) => number`                                | Add velocity for inertial scrolling                                     |
| `addZoomVelocity`           | `(velocity: number, centerPoint?: Point \| null, inertiaDecayRate?: number \| null) => number` | Add zoom velocity                                                       |
| `bringIntoView`             | `(element: HTMLElement, options?: ScrollingScrollOptions & { margin?: number }) => number`     | Reveal a content descendant with an optional margin, defaulting to 0 px |
| `registerAnchorCandidate`   | `(element: HTMLElement) => void`                                                               | Register an anchor candidate                                            |
| `unregisterAnchorCandidate` | `(element: HTMLElement) => void`                                                               | Unregister an anchor candidate                                          |

`ScrollingScrollOptions` and `ScrollingZoomOptions` support two optional fields.

- `animationMode` defaults to `'auto'` and respects `prefers-reduced-motion`. Set it to `'enabled'` or `'disabled'` to override that preference.
- `snapPointsMode` accepts `'default'` to apply snap points or `'ignore'` to skip them. Only `bringIntoView` defaults to `'ignore'`.

### Readonly properties

| Readonly property                       | Type                                                  | Description                                                |
| --------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| `horizontalOffset`                      | `number`                                              | Horizontal offset                                          |
| `verticalOffset`                        | `number`                                              | Vertical offset                                            |
| `zoomFactor`                            | `number`                                              | Current zoom factor                                        |
| `extentWidth`                           | `number`                                              | Unscaled content width                                     |
| `extentHeight`                          | `number`                                              | Unscaled content height                                    |
| `viewportWidth`                         | `number`                                              | Viewport width                                             |
| `viewportHeight`                        | `number`                                              | Viewport height                                            |
| `scrollableWidth`                       | `number`                                              | `max(0, extentWidth × zoomFactor − viewportWidth)`         |
| `scrollableHeight`                      | `number`                                              | `max(0, extentHeight × zoomFactor − viewportHeight)`       |
| `computedHorizontalScrollMode`          | `'enabled' \| 'disabled'`                             | Effective horizontal scroll mode                           |
| `computedVerticalScrollMode`            | `'enabled' \| 'disabled'`                             | Effective vertical scroll mode                             |
| `computedHorizontalScrollBarVisibility` | `'visible' \| 'hidden'`                               | Whether the horizontal scrollbar or controller is rendered |
| `computedVerticalScrollBarVisibility`   | `'visible' \| 'hidden'`                               | Whether the vertical scrollbar or controller is rendered   |
| `state`                                 | `'idle' \| 'interaction' \| 'inertia' \| 'animation'` | Current interaction state                                  |
| `currentAnchor`                         | `HTMLElement \| undefined`                            | Current anchor element, if any                             |

### Slots

| Slot                         | Props                     | Description                      |
| ---------------------------- | ------------------------- | -------------------------------- |
| `default`                    | —                         | Scrollable content               |
| `horizontalScrollController` | `ScrollingControllerSlot` | Replace the horizontal scrollbar |
| `verticalScrollController`   | `ScrollingControllerSlot` | Replace the vertical scrollbar   |

Controller slots receive `offset`, `maxOffset`, and `viewport` in pixels, plus the boolean `enabled`. The axis-specific methods `scrollTo(value, options?)` and `scrollBy(delta, options?)` take `ScrollingScrollOptions` and return an operation ID when enabled or `-1` when disabled.

## Reference version and web adaptations

This component follows the [WinUI 3 sources](https://github.com/microsoft/microsoft-ui-xaml/tree/b237d09/src/controls/dev) used by WinUI Gallery v3.1.0 (`winui3/release/2.7.1-experimental`), including `ScrollView`, `ScrollPresenter`, and `CommonStyles/ScrollBar_themeresources.xaml`. The web implementation uses browser input events and animation frames for scrolling and zooming. It adds a wheel boundary policy, Space to page, `tabIndex`, controller slots, and DOM commands.
