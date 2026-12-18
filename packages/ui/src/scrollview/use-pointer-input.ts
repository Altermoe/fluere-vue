/**
 * 笔输入适配层：用 Pointer Events 驱动共用的平移 / 捏合状态机（use-pan-gesture）。
 *
 * 只处理 `pointerType === 'pen'`：
 *  - 触摸由 use-touch-input（原生 Touch Events）独占，鼠标不参与拖拽平移，
 *    两者都在入口直接跳过，避免同一个手势被多个 hook 重复处理；
 *  - 指针捕获留在本层（begin 时 setPointerCapture、end 时 releasePointerCapture），
 *    状态机本身不关心捕获——原生触摸依赖浏览器的隐式触摸捕获。
 */
/* oxlint-disable max-statements, no-ternary, no-magic-numbers --
 * 指针输入属于 FluereScrollView 的复杂交互流程（对齐 WinUI 3 ScrollView）：
 * 结构性字面量与简短的标识符属 DOM 事件适配需要。
 */
import type { ScrollViewCore } from './core'
import { canStartGesture, claimInput } from './scroll-chain'
import type { PanGesture } from './use-pan-gesture'

/** 指针输入层暴露给模板的对象 */
interface PointerInput {
  onPointerDown: (event: PointerEvent) => void
  onPointerMove: (event: PointerEvent) => void
  onPointerUp: (event: PointerEvent) => void
}

const usePointerInput = (core: ScrollViewCore, gesture: PanGesture): PointerInput => {
  const { viewportEl } = core
  const captured = new Set<number>()

  const onPointerDown = (event: PointerEvent): void => {
    const viewport = viewportEl.value
    if (
      !viewport ||
      event.pointerType !== 'pen' ||
      event.button !== 0 ||
      !canStartGesture(core, event, 'pen')
    ) {
      return
    }
    if (gesture.begin({ id: event.pointerId, x: event.clientX, y: event.clientY }, 'pen')) {
      claimInput(event)
      captured.add(event.pointerId)
      viewport.setPointerCapture(event.pointerId)
    }
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (captured.has(event.pointerId)) {
      gesture.move([{ id: event.pointerId, x: event.clientX, y: event.clientY }])
    }
  }

  const onPointerUp = (event: PointerEvent): void => {
    if (!captured.delete(event.pointerId)) {
      return
    }
    const lost = event.type === 'lostpointercapture'
    if (!lost && event.type !== 'pointercancel') {
      viewportEl.value?.releasePointerCapture?.(event.pointerId)
    }
    gesture.end(event.pointerId, lost || event.type === 'pointercancel')
  }

  return { onPointerDown, onPointerMove, onPointerUp }
}

export { usePointerInput, type PointerInput }
