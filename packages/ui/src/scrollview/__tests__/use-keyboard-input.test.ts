import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { ResolvedScrollViewProps } from '../types'
import { useKeyboardInput } from '../use-keyboard-input'
import { installRafClock, makeCore, makeEngine, scoped } from './helpers'
import type { TestCore } from './helpers'

const ignoreSnap = { snapPointsMode: 'ignore' }

const size = (core: TestCore): void => {
  core.extentWidth.value = 800
  core.extentHeight.value = 1000
  core.viewportWidth.value = 400
  core.viewportHeight.value = 300
}

const keyEvent = (key: string, partial: KeyboardEventInit = {}): KeyboardEvent =>
  new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...partial })

const makeKeyboard = (props: Partial<ResolvedScrollViewProps> = {}) => {
  const core = makeCore({ props })
  size(core)
  core.offsetX.value = 100
  core.offsetY.value = 350
  const api = { scrollBy: vi.fn(), scrollTo: vi.fn() }
  const root = document.createElement('div')
  root.className = 'fui-scrollview'
  root.tabIndex = 0
  root.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300)
  core.setElement('rootEl', root)
  core.setElement('viewportEl', root)
  core.setElement('contentEl', root)
  const { value, dispose } = scoped(() => useKeyboardInput(core, api as never))
  root.addEventListener('keydown', value.onKeyDown)
  onTestFinished(() => {
    dispose()
    root.remove()
  })
  const key = (name: string, partial?: KeyboardEventInit): boolean =>
    !root.dispatchEvent(keyEvent(name, partial))
  const button = (left: number, top: number): HTMLButtonElement => {
    const element = document.createElement('button')
    element.getBoundingClientRect = () => new DOMRect(left, top, 20, 20)
    root.append(element)
    return element
  }
  return { core, api, root, button, key, dispose }
}

describe('useKeyboardInput', () => {
  it('方向键滚动 15% 视口，Page 和空格翻整页，Shift + 空格反向', () => {
    const { api, key } = makeKeyboard()
    for (const name of [
      'ArrowDown',
      'ArrowUp',
      'ArrowRight',
      'ArrowLeft',
      'PageDown',
      'PageUp',
      ' ',
    ]) {
      expect(key(name)).toBe(true)
    }
    expect(key(' ', { shiftKey: true })).toBe(true)
    expect(api.scrollBy.mock.calls).toEqual([
      [0, 45, ignoreSnap],
      [0, -45, ignoreSnap],
      [60, 0, ignoreSnap],
      [-60, 0, ignoreSnap],
      [0, 300, ignoreSnap],
      [0, -300, ignoreSnap],
      [0, 300, ignoreSnap],
      [0, -300, ignoreSnap],
    ])
  })

  it('Home / End 只移动纵轴，已达边界时不落到横轴', () => {
    const { core, api, key } = makeKeyboard()
    expect(key('Home')).toBe(true)
    expect(key('End')).toBe(true)
    expect(api.scrollTo.mock.calls).toEqual([
      [100, 0, ignoreSnap],
      [100, 700, ignoreSnap],
    ])
    core.offsetY.value = 700
    expect(key('End')).toBe(false)
    expect(key('PageDown')).toBe(false)
    expect(key('ArrowDown')).toBe(false)
  })

  it('纵轴禁用时 Home / End 改用横轴，RTL 的横向键按物理方向移动', () => {
    const { core, api, key } = makeKeyboard({ verticalScrollMode: 'disabled' })
    expect(key('ArrowDown')).toBe(false)
    expect(key('Home')).toBe(true)
    expect(key('End')).toBe(true)
    core.isRtl = () => true
    expect(key('Home')).toBe(true)
    expect(key('End')).toBe(true)
    expect(key('ArrowRight')).toBe(true)
    expect(key('ArrowLeft')).toBe(true)
    expect(api.scrollTo.mock.calls).toEqual([
      [0, 350, ignoreSnap],
      [400, 350, ignoreSnap],
      [400, 350, ignoreSnap],
      [0, 350, ignoreSnap],
    ])
    expect(api.scrollBy.mock.calls).toEqual([
      [-60, 0, ignoreSnap],
      [60, 0, ignoreSnap],
    ])
  })

  it('放行禁用轴、无滚动范围、忽略输入、组合键和已处理的按键', () => {
    const { core, api, root, key } = makeKeyboard({ horizontalScrollMode: 'disabled' })
    expect(key('ArrowRight')).toBe(false)
    expect(key('Enter')).toBe(false)
    expect(key('ArrowDown', { ctrlKey: true })).toBe(false)
    expect(key('ArrowDown', { isComposing: true })).toBe(false)
    const handled = keyEvent('ArrowDown')
    handled.preventDefault()
    root.dispatchEvent(handled)
    core.extentHeight.value = 300
    expect(key('PageDown')).toBe(false)
    expect(api.scrollBy).not.toHaveBeenCalled()
    expect(makeKeyboard({ ignoredInputKinds: 'keyboard' }).key('ArrowDown')).toBe(false)
    expect(makeKeyboard({ ignoredInputKinds: ['all'] }).key('ArrowDown')).toBe(false)
  })

  it('文本编辑、选择控件、按钮及其后代保留原生按键语义', () => {
    const { api, root } = makeKeyboard()
    root.innerHTML =
      '<input><select></select><div contenteditable><span></span></div><button><i></i></button>'
    for (const element of root.querySelectorAll('input,select,span')) {
      expect(element.dispatchEvent(keyEvent('ArrowDown'))).toBe(true)
    }
    expect(root.querySelector('i')?.dispatchEvent(keyEvent(' '))).toBe(true)
    expect(api.scrollBy).not.toHaveBeenCalled()
  })

  it('嵌套滚动只消费一次，内层触底后由外层接手', () => {
    const inner = makeKeyboard()
    const outer = makeKeyboard()
    outer.root.append(inner.root)
    inner.core.offsetY.value = 699
    expect(inner.key('ArrowDown')).toBe(true)
    inner.key('ArrowDown', { cancelable: false })
    expect(inner.api.scrollBy).toHaveBeenCalledWith(0, 1, ignoreSnap)
    expect(outer.api.scrollBy).not.toHaveBeenCalled()
    inner.core.offsetY.value = 700
    expect(inner.key('ArrowDown')).toBe(true)
    expect(outer.api.scrollBy).toHaveBeenCalledExactlyOnceWith(0, 45, ignoreSnap)
  })

  it('连按方向键时以未完成动画的目标为起点累加', () => {
    const clock = installRafClock()
    const { core, api, animation, dispose } = makeEngine()
    size(core)
    const keyboard = useKeyboardInput(core, api, animation)
    keyboard.onKeyDown(keyEvent('ArrowDown'))
    keyboard.onKeyDown(keyEvent('ArrowDown'))
    expect(animation.getScrollTarget()).toEqual({ x: 0, y: 90 })
    clock.run(2000)
    expect(core.offsetY.value).toBe(90)
    keyboard.onKeyDown(keyEvent('Home'))
    keyboard.onKeyDown(keyEvent('End'))
    expect(animation.getScrollTarget().y).toBe(700)
    clock.run(2000)
    keyboard.onKeyDown(keyEvent('Home'))
    keyboard.onKeyDown(keyEvent('End'))
    expect(animation.getScrollTarget().y).toBe(700)
    dispose()
    clock.dispose()
  })

  it('End 滚动中按反向键从当前位置折返，尚未进入首帧时停在原位', () => {
    const clock = installRafClock()
    onTestFinished(clock.dispose)
    const { core, api, animation, dispose } = makeEngine()
    onTestFinished(dispose)
    size(core)
    core.extentHeight.value = 5300
    const keyboard = useKeyboardInput(core, api, animation)
    keyboard.onKeyDown(keyEvent('End'))
    keyboard.onKeyDown(keyEvent('ArrowUp'))
    expect(animation.getScrollTarget().y).toBe(0)
    keyboard.onKeyDown(keyEvent('End'))
    clock.run(64)
    const current = core.offsetY.value
    expect(current).toBeGreaterThan(45)
    expect(current).toBeLessThan(5000)
    keyboard.onKeyDown(keyEvent('ArrowUp'))
    expect(animation.getScrollTarget().y).toBeCloseTo(current - 45)
  })

  it('短步长方向键能离开当前吸附点，不影响未吸附的另一轴', () => {
    const { core, key, api } = makeKeyboard({
      horizontalSnapPoints: [0, 400],
      verticalSnapPoints: [0, 350, 700],
    })
    expect(key('ArrowDown')).toBe(true)
    expect(key('ArrowUp')).toBe(true)
    expect(api.scrollBy.mock.calls).toEqual([
      [0, 350, ignoreSnap],
      [0, -350, ignoreSnap],
    ])
    // BringIntoView 忽略吸附，下一次方向键也不能被更近的反向点拉回去。
    core.offsetY.value = 8
    expect(key('ArrowDown')).toBe(true)
    expect(api.scrollBy).toHaveBeenLastCalledWith(0, 342, ignoreSnap)
    core.offsetY.value = 700
    expect(key('ArrowDown')).toBe(false)
  })

  it('可选 XY 导航优先同列可用按钮，远于相邻一屏时保持焦点并滚动半屏', () => {
    const { root, button, api } = makeKeyboard({ xyFocusKeyboardNavigation: true })
    document.body.append(root)
    const start = button(10, 10)
    button(10, 40).disabled = true
    button(10, 50).hidden = true
    button(10, 60).setAttribute('aria-disabled', 'true')
    button(250, 80)
    const next = button(10, 120)
    button(10, 610)
    start.focus()
    expect(start.dispatchEvent(keyEvent('ArrowDown'))).toBe(false)
    expect(document.activeElement).toBe(next)
    expect(api.scrollBy).not.toHaveBeenCalled()
    expect(next.dispatchEvent(keyEvent('ArrowDown'))).toBe(false)
    expect(document.activeElement).toBe(next)
    expect(api.scrollBy).toHaveBeenCalledExactlyOnceWith(0, 150, ignoreSnap)
  })
})

const installGamepad = () => {
  const clock = installRafClock()
  const pad = {
    connected: true,
    mapping: 'standard',
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
    axes: [0, 0],
  }
  const getGamepads = vi.fn(() => [pad])
  vi.stubGlobal('navigator', { getGamepads })
  onTestFinished(clock.dispose)
  return { clock, pad, getGamepads }
}

describe('标准手柄', () => {
  it('仅当前焦点所在的滚动区轮询，按键长按延迟连发，失焦或销毁后停止', () => {
    const { clock, pad, getGamepads } = installGamepad()
    const { root, api, dispose } = makeKeyboard({ ignoredInputKinds: 'keyboard' })
    document.body.append(root)
    pad.buttons[13]!.pressed = true
    clock.step()
    expect(getGamepads).not.toHaveBeenCalled()
    root.focus()
    clock.run(160)
    expect(api.scrollBy).toHaveBeenCalledExactlyOnceWith(0, 150, ignoreSnap)
    clock.run(280)
    expect(api.scrollBy).toHaveBeenCalledTimes(2)
    root.blur()
    getGamepads.mockClear()
    clock.run(400)
    expect(getGamepads).not.toHaveBeenCalled()
    root.focus()
    dispose()
    getGamepads.mockClear()
    clock.run(400)
    expect(getGamepads).not.toHaveBeenCalled()
  })

  it('摇杆按方向移焦，扳机翻页选择下一屏最远的完整可见项', () => {
    const { clock, pad } = installGamepad()
    const { root, button, api } = makeKeyboard()
    document.body.append(root)
    const start = button(10, 10)
    const next = button(10, 50)
    button(10, 330)
    const last = button(10, 560)
    button(10, 590)
    start.focus()
    pad.axes[1] = 0.7
    clock.step()
    expect(document.activeElement).toBe(next)
    pad.axes[1] = 0
    pad.buttons[7]!.pressed = true
    clock.step()
    expect(api.scrollBy).toHaveBeenCalledExactlyOnceWith(0, 300, ignoreSnap)
    expect(document.activeElement).toBe(last)
  })

  it('无设备时不轮询，连接后只有嵌套的内层持焦滚动区处理手柄输入', () => {
    const { clock, pad, getGamepads } = installGamepad()
    const outer = makeKeyboard()
    const inner = makeKeyboard()
    outer.root.append(inner.root)
    document.body.append(outer.root)
    pad.connected = false
    inner.root.focus()
    getGamepads.mockClear()
    clock.run(400)
    expect(getGamepads).not.toHaveBeenCalled()
    pad.connected = true
    pad.buttons[5]!.pressed = true
    document.defaultView?.dispatchEvent(new Event('gamepadconnected'))
    clock.step()
    expect(inner.api.scrollBy).toHaveBeenCalledExactlyOnceWith(300, 0, ignoreSnap)
    expect(outer.api.scrollBy).not.toHaveBeenCalled()
  })

  it('忽略 gamepad 时不访问设备，仍响应键盘', () => {
    const { clock, getGamepads } = installGamepad()
    const { root, key } = makeKeyboard({ ignoredInputKinds: ['gamepad'] })
    document.body.append(root)
    root.focus()
    clock.run(400)
    expect(getGamepads).not.toHaveBeenCalled()
    expect(key('ArrowDown')).toBe(true)
  })
})
