/**
 * 触摸输入适配层：用原生 Touch Events 驱动共用的平移 / 捏合状态机。
 *
 * 与「笔」（use-pointer-input，走 Pointer Events）分离，保证同一触摸手势只会
 * 被一个 hook 处理。触摸事件在整段手势中由浏览器隐式捕获并稳定冒泡到
 * presenter，因此无需 setPointerCapture。
 *
 * 关键点：`touchmove` 上调用 `preventDefault()`（监听器以 `passive: false` 注册）
 * —— 压掉残余的原生滚动 / 手势，避免浏览器在 `pointermove` 交付前用
 * `pointercancel` 抢走手势（这正是「触摸屏上滑不动」类问题的根因）。`touchstart`
 * 不 preventDefault，以保留内容区内元素（链接 / 按钮）的轻点。
 *
 * 起点落在滚动条命中区内的触摸不纳入本层（滚动条自有指针交互），既不注册进
 * 状态机也不 preventDefault，避免抢占滚动条拖拽。
 */
/* oxlint-disable max-statements, id-length, no-magic-numbers, unicorn/prefer-spread --
 * 触摸适配层属 FluereScrollView 的交互流程（对齐 WinUI 3 ScrollView）：
 * TouchList 是 array-like（未声明 iterable，运行时无 Symbol.iterator），
 * 只能用 Array.from 展开而非展开运算符；`activeIds.size === 0` 的结构性 0
 * 字面量与简短标识符（id / el）属 DOM 事件适配需要。
 */
import { onMounted, onScopeDispose } from 'vue'
import type { ScrollViewCore } from './core'
import { canStartGesture, claimInput, hasNativeScroller } from './scroll-chain'
import type { PanGesture, PanSample } from './use-pan-gesture'

/** 触摸输入层暴露给模板 / 测试的对象 */
interface TouchInput {
  onTouchStart: (event: TouchEvent) => void
  onTouchMove: (event: TouchEvent) => void
  onTouchEnd: (event: TouchEvent) => void
  onTouchCancel: (event: TouchEvent) => void
}

const useTouchInput = (core: ScrollViewCore, gesture: PanGesture): TouchInput => {
  const activeIds = new Set<number>()
  const pending = new Map<number, { start: PanSample; nativeX: boolean }>()

  const onTouchStart = (event: TouchEvent): void => {
    if (!canStartGesture(core, event, 'touch')) {
      return
    }
    const nativeX = hasNativeScroller(event.target, core.viewportEl.value, 'horizontal')
    const nativeY = hasNativeScroller(event.target, core.viewportEl.value, 'vertical')
    if (
      (nativeX && nativeY) ||
      (nativeX && !core.canScrollVertical()) ||
      (nativeY && !core.canScrollHorizontal())
    ) {
      return
    }
    for (const touch of Array.from(event.changedTouches)) {
      const id = touch.identifier
      if (activeIds.has(id)) {
        continue
      }
      const start = { id, x: touch.clientX, y: touch.clientY }
      if (nativeX || nativeY) {
        // 横向溢出的代码块仍应允许纵滑页面。先记录起点，不打断动画或阻止原生滑动。
        pending.set(id, { start: { ...start, time: globalThis.performance.now() }, nativeX })
        claimInput(event)
      } else if (gesture.begin(start, 'touch')) {
        claimInput(event)
        activeIds.add(id)
      }
    }
  }

  const onTouchMove = (event: TouchEvent): void => {
    const samples: PanSample[] = []
    for (const touch of Array.from(event.changedTouches)) {
      const { identifier: id, clientX: x, clientY: y } = touch
      const candidate = pending.get(id)
      if (candidate) {
        const { start, nativeX } = candidate
        const dx = Math.abs(x - start.x)
        const dy = Math.abs(y - start.y)
        if (!dx && !dy) {
          continue
        }
        pending.delete(id)
        const horizontal = dx > dy
        if (horizontal === nativeX || event.defaultPrevented || !gesture.begin(start, 'touch')) {
          continue
        }
        activeIds.add(id)
      }
      if (activeIds.has(id)) {
        samples.push({ id, x, y })
      }
    }
    if (samples.length === 0) {
      return
    }
    if (event.cancelable) {
      event.preventDefault()
    }
    // 同一帧内两指都移动时，只按最终的两指间距计算一次，避免中间结果触到缩放边界。
    gesture.move(samples)
  }

  const endTouches = (event: TouchEvent, cancelled = false): void => {
    for (const touch of Array.from(event.changedTouches)) {
      pending.delete(touch.identifier)
      if (activeIds.delete(touch.identifier)) {
        gesture.end(touch.identifier, cancelled)
      }
    }
  }
  const cancelTouches = (event: TouchEvent): void => endTouches(event, true)

  let attachedEl: HTMLElement | null = null

  onMounted(() => {
    const viewport = core.viewportEl.value
    if (!viewport) {
      return
    }
    attachedEl = viewport
    viewport.addEventListener('touchstart', onTouchStart, { passive: false })
    viewport.addEventListener('touchmove', onTouchMove, { passive: false })
    viewport.addEventListener('touchend', endTouches)
    viewport.addEventListener('touchcancel', cancelTouches)
  })

  onScopeDispose(() => {
    const el = attachedEl
    if (!el) {
      return
    }
    el.removeEventListener('touchstart', onTouchStart)
    el.removeEventListener('touchmove', onTouchMove)
    el.removeEventListener('touchend', endTouches)
    el.removeEventListener('touchcancel', cancelTouches)
    attachedEl = null
  })

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd: endTouches,
    onTouchCancel: cancelTouches,
  }
}

export { useTouchInput, type TouchInput }
