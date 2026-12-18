/**
 * 对照 winui3/release/2.7.1-experimental (b237d09)，
 * src/dxaml/phone/lib/LoopingSelector_Partial.cpp 中的 Balance、Normalize、
 * OnViewChanging / OnViewChanged 与 SetScrollPosition。
 *
 * 虚拟滚轮用「行」表示连续坐标。例如 12.25 表示十二月和下一年一月之间的
 * 四分之一行，回绕只影响文本，落位后再归一。与 ScrollView 共用逐轴惯性、
 * 帧时钟和离散动画曲线，固定等距吸附只需取整，无需展开整张年份表。
 */
import { useReducedMotion } from '@fluere-vue/hooks'
import { hasRequestAnimationFrame } from '@fluere-vue/utils'
import { computed, onScopeDispose, ref, watch } from 'vue'
import {
  DEFAULT_INERTIA_DECAY,
  INERTIA_SPEED_THRESHOLD,
  MS_PER_SECOND,
  SCROLL_CHASE_EPSILON,
} from '../scrollview/constants'
import { frameElapsedMs, frameStepSeconds } from '../scrollview/frame-timing'
import { decelerateEase, scrollDuration } from '../scrollview/use-animation'
import { axisMotion } from '../scrollview/use-inertia'
import { normalizePart } from './date'

interface WheelOptions {
  initial: number
  bounds: () => [number, number]
  loop: boolean
  height: () => number
  select: (value: number, final: boolean) => void
}

// 浏览器没有 wheelend。连续像素增量停顿后再对齐，避免触控板的小位移丢失。
const WHEEL_IDLE_MS = 120
// Web 端短列没有系统的 InteractionTracker，限制一次甩动的续滑距离及收尾时间。
const MAX_FLICK_ROWS = 10
const FLICK_TIME_SCALE = 2.5
const FLICK_RATE = -Math.log1p(-DEFAULT_INERTIA_DECAY) * FLICK_TIME_SCALE

export function useWheelMotion(options: WheelOptions) {
  const reduced = useReducedMotion()
  const position = ref(options.initial)
  const goal = ref<number>()
  const moving = ref(false)
  let frame: number | undefined = undefined
  let timer: ReturnType<typeof setTimeout> | undefined = undefined

  const normalize = (value: number) => normalizePart(value, options.bounds(), options.loop)
  const clamp = (value: number) => (options.loop ? value : normalize(value))
  const center = computed(() => Math.round(position.value))
  const selected = computed(() => normalize(goal.value ?? center.value))
  const canAnimate = () => !reduced.value && hasRequestAnimationFrame()

  const stop = (): void => {
    if (frame !== undefined) {
      globalThis.cancelAnimationFrame(frame)
      frame = undefined
    }
    clearTimeout(timer)
    timer = undefined
    goal.value = undefined
  }
  const reset = (value: number): void => {
    stop()
    position.value = value
    moving.value = false
  }
  // 确认或换列时，离散操作使用已请求的目标，正在甩动时取眼下经过中心的项。
  const settle = (): void => {
    if (moving.value) {
      const value = selected.value
      reset(value)
      options.select(value, true)
    }
  }
  const start = (advance: (now: number) => boolean): void => {
    const tick = (now: number): void => {
      if (advance(now)) {
        settle()
      } else {
        frame = globalThis.requestAnimationFrame(tick)
      }
    }
    frame = globalThis.requestAnimationFrame(tick)
  }

  const goTo = (value: number, animate = true): void => {
    stop()
    const from = position.value
    const target = clamp(Math.round(value))
    goal.value = target
    moving.value = true
    if (!animate || !canAnimate() || from === target) {
      settle()
      return
    }
    // 按键/点按立即预览目标日期，连按时始终以这次操作前的日期计算合法日。
    options.select(normalize(target), false)
    const duration = scrollDuration(0, (target - from) * options.height())
    const time = globalThis.performance.now()
    start((now) => {
      const progress = Math.min(1, frameElapsedMs(now, time) / duration)
      position.value = from + (target - from) * decelerateEase(progress)
      return progress >= 1
    })
  }
  const step = (delta: number): void => goTo((goal.value ?? center.value) + delta)

  const interrupt = (): void => {
    stop()
    moving.value = true
  }
  const pan = (rows: number): void => {
    interrupt()
    position.value = clamp(position.value + rows)
  }
  const track = (pixels: number): void => {
    pan(pixels / options.height())
    timer = setTimeout(() => goTo(center.value), WHEEL_IDLE_MS)
  }
  const release = (pixelsPerMs: number): void => {
    const height = options.height()
    const speed = pixelsPerMs * MS_PER_SECOND
    if (Math.abs(speed) < INERTIA_SPEED_THRESHOLD || !canAnimate()) {
      goTo(center.value)
      return
    }
    interrupt()
    const distance = Math.max(
      -MAX_FLICK_ROWS,
      Math.min(MAX_FLICK_ROWS, speed / height / FLICK_RATE),
    )
    const advance = axisMotion(position, {
      velocity: (distance * FLICK_RATE) / FLICK_TIME_SCALE,
      decay: DEFAULT_INERTIA_DECAY,
      clamp,
      snap: Math.round,
      impulse: false,
      epsilon: SCROLL_CHASE_EPSILON / height,
    })
    let previous = globalThis.performance.now()
    start((now) => {
      const seconds = frameStepSeconds(now, previous)
      previous = now
      return advance(seconds * FLICK_TIME_SCALE)
    })
  }

  watch(reduced, (value) => {
    if (value && frame !== undefined) {
      settle()
    }
  })
  onScopeDispose(stop)
  return {
    position,
    center,
    selected,
    moving,
    normalize,
    reset,
    settle,
    step,
    goTo,
    interrupt,
    pan,
    track,
    release,
  }
}
