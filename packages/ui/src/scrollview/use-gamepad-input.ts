/**
 * WinUI 3 ScrollView.cpp#HandleKeyDownForXYNavigation 的 Web 输入适配。
 * 标准 Gamepad 映射：方向十字键 / 左摇杆找焦点，肩键横向翻页，扳机纵向翻页。
 * Web 不提供手柄按键事件，只有在本层持有焦点且检测到设备时才逐帧读取。
 */
import { hasRequestAnimationFrame, isClient } from '@fluere-vue/utils'
import { watch } from 'vue'
import type { ScrollViewCore } from './core'

type DirectionKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'
// Gamepad 标准映射中 12–15 为方向键，4–7 为肩键与扳机。
const BUTTON_CODES = [12, 13, 14, 15, 4, 5, 6, 7]
const BUTTON_DIRECTIONS: DirectionKey[] = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const PAGE_DIRECTIONS: DirectionKey[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']

// Web 端防摇杆漂移与长按连发的阈值，由于 Gamepad API 没有系统级按键重复，需自行计时。
const DEAD_ZONE = 0.5
const REPEAT_DELAY = 400
const REPEAT_INTERVAL = 100

const readPad = (): Gamepad | undefined => {
  try {
    return (
      globalThis.navigator
        .getGamepads()
        .find((pad) => pad?.connected && pad.mapping === 'standard') ?? undefined
    )
  } catch {
    // Permissions Policy 可能禁止 iframe 读取手柄。保留键盘与其他输入方式。
    return undefined
  }
}

const direction = (pad: Gamepad): number => {
  for (const index of BUTTON_CODES) {
    if (pad.buttons[index]?.pressed) {
      return index
    }
  }
  const [x = 0, y = 0] = pad.axes
  if (Math.max(Math.abs(x), Math.abs(y)) < DEAD_ZONE) {
    return -1
  }
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 15 : 14) : y > 0 ? 13 : 12
}

const useGamepadInput = (
  rootEl: ScrollViewCore['rootEl'],
  ignored: () => boolean,
  navigate: (key: DirectionKey, page: boolean) => void,
): void => {
  if (
    !isClient ||
    !hasRequestAnimationFrame() ||
    typeof globalThis.navigator?.getGamepads !== 'function'
  ) {
    return
  }
  watch(
    [rootEl, ignored],
    ([root, disabled], _, onCleanup) => {
      if (!root || disabled) {
        return
      }
      const doc = root.ownerDocument
      const ownsFocus = () =>
        doc.hasFocus() && doc.activeElement?.closest('.fui-scrollview') === root
      let frame: number | undefined = undefined
      let previous = -1
      let repeatAt = 0

      const poll = (now: number) => {
        const pad = ownsFocus() ? readPad() : undefined
        if (!pad) {
          frame = undefined
          previous = -1
          return
        }
        frame = globalThis.requestAnimationFrame(poll)
        const index = direction(pad)
        if (index !== -1 && (index !== previous || now >= repeatAt)) {
          const key = BUTTON_DIRECTIONS[index - 12] ?? PAGE_DIRECTIONS[index - 4]
          if (key) {
            navigate(key, index < 12)
          }
          repeatAt = now + (index === previous ? REPEAT_INTERVAL : REPEAT_DELAY)
        }
        previous = index
      }
      const wake = () => {
        if (frame === undefined && ownsFocus() && readPad()) {
          frame = globalThis.requestAnimationFrame(poll)
        }
      }
      root.addEventListener('focusin', wake)
      doc.defaultView?.addEventListener('gamepadconnected', wake)
      doc.defaultView?.addEventListener('focus', wake)
      wake()
      onCleanup(() => {
        root.removeEventListener('focusin', wake)
        doc.defaultView?.removeEventListener('gamepadconnected', wake)
        doc.defaultView?.removeEventListener('focus', wake)
        if (frame !== undefined) {
          globalThis.cancelAnimationFrame(frame)
        }
      })
    },
    { immediate: true, flush: 'post' },
  )
}

export { useGamepadInput, type DirectionKey }
