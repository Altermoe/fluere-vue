/**
 * WinUI Gallery v3.1.0，microsoft-ui-xaml winui3/release/2.7.1-experimental
 * (b237d09) src/controls/dev/ScrollPresenter/ScrollPresenter.cpp：
 * SetupVisualInteractionSourceChainingMode 分别设置 X、Y、Scale，
 * OnPointerPressed 先检查设备、滚动能力与子控件的手势配置。
 *
 * Web 使用 WeakSet 给冒泡事件标记单一接收方，WeakMap 查找接收剩余量的父视图。
 * 不阻止业务事件冒泡。鼠标滚轮与触控使用独立的链，避免传递中混用输入策略。
 */
import type { ScrollViewCore } from './core'
import type { ScrollingInputKinds } from './types'

interface ScrollChainHandle {
  chainScrollBy: (dx: number, dy: number) => void
  chainZoomBy?: (factor: number, client: ClientPoint) => void
}

interface ClientPoint {
  x: number
  y: number
}

const claimedEvents = new WeakSet<Event>()

const claimInput = (event: Event): void => {
  claimedEvents.add(event)
}

const isInputClaimed = (event: Event): boolean => event.defaultPrevented || claimedEvents.has(event)

const isInputIgnored = (core: ScrollViewCore, kind: ScrollingInputKinds): boolean => {
  const ignored = core.props.ignoredInputKinds
  const kinds = Array.isArray(ignored) ? ignored : [ignored]
  return kinds.includes('all') || kinds.includes(kind)
}

/** 命中原生滚动区时交给浏览器处理，保留其边界传播与 overscroll-behavior 语义。 */
const hasNativeScroller = (
  target: EventTarget | null,
  root: HTMLElement | null,
  axis?: 'horizontal' | 'vertical',
): boolean => {
  if (!(target instanceof Element)) {
    return false
  }
  for (let node: Element | null = target; node && node !== root; node = node.parentElement) {
    const horizontal = axis !== 'vertical' && node.scrollWidth > node.clientWidth
    const vertical = axis !== 'horizontal' && node.scrollHeight > node.clientHeight
    if (horizontal || vertical) {
      const style = globalThis.getComputedStyle(node)
      const scrollable = /^(?:auto|scroll|overlay)$/
      if (
        (horizontal && scrollable.test(style.overflowX || style.overflow)) ||
        (vertical && scrollable.test(style.overflowY || style.overflow))
      ) {
        return true
      }
    }
  }
  return false
}

/** 可拖动子控件或原生滚动容器自行处理，不把事件重复交给外层。 */
const canStartGesture = (core: ScrollViewCore, event: Event, kind: 'touch' | 'pen'): boolean => {
  if (isInputClaimed(event) || isInputIgnored(core, kind)) {
    return false
  }
  if (
    !core.canScrollHorizontal() &&
    !core.canScrollVertical() &&
    core.props.zoomMode !== 'enabled'
  ) {
    return false
  }
  if (
    event.target instanceof Element &&
    event.target.closest('.fui-scrollview__scrollbar,input[type="range"],[role="slider"]')
  ) {
    return false
  }
  // 触摸的首帧位移才会给出主轴。触摸适配层会按原生区实际可滚动的轴决定归属。
  return kind === 'touch' || !hasNativeScroller(event.target, core.viewportEl.value)
}

/** Pointer / Touch 的屏幕坐标转换为视口内 CSS 坐标（外层可能应用了缩放）。 */
const viewportPoint = (viewport: HTMLElement, client: ClientPoint): ClientPoint => {
  const rect = viewport.getBoundingClientRect()
  return {
    x: (client.x - rect.left) * ((rect.width && viewport.clientWidth / rect.width) || 1),
    y: (client.y - rect.top) * ((rect.height && viewport.clientHeight / rect.height) || 1),
  }
}

const createScrollChain = <Handle>() => {
  const registry = new WeakMap<HTMLElement, Handle>()
  const register = (root: HTMLElement, handle: Handle): void => {
    registry.set(root, handle)
  }
  const unregister = (root: HTMLElement): void => {
    registry.delete(root)
  }
  const parent = (root: HTMLElement | null): Handle | undefined => {
    let ancestor = root?.parentElement
    while (ancestor) {
      const handle = registry.get(ancestor)
      if (handle) {
        return handle
      }
      ancestor = ancestor.parentElement
    }
    return undefined
  }
  return { register, unregister, parent }
}

const {
  parent: findParentScroller,
  register: registerScrollChain,
  unregister: unregisterScrollChain,
} = createScrollChain<ScrollChainHandle>()

export type { ClientPoint, ScrollChainHandle }
export {
  canStartGesture,
  claimInput,
  createScrollChain,
  findParentScroller,
  hasNativeScroller,
  isInputClaimed,
  isInputIgnored,
  registerScrollChain,
  unregisterScrollChain,
  viewportPoint,
}
