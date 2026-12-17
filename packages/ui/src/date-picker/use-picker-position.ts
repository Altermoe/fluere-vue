import { hasRequestAnimationFrame } from '@fluere-vue/utils'
import { shallowRef, watch, type CSSProperties, type Ref } from 'vue'

/**
 * DateTimePickerFlyoutHelper.cpp#CalculatePlacementPosition 让高亮行中心覆盖触发器中心。
 * 传到 body 后用视口坐标，CSS 负责边缘避让。文档站的 ScrollView 用 transform 平移，
 * 不一定触发原生 scroll 或 resize，所以只在面板存在时逐帧跟踪锚点，位置不变不触发渲染。
 */
export function usePickerPosition(
  trigger: Ref<HTMLElement | null>,
  panel: Ref<HTMLElement | null>,
) {
  const position = shallowRef<CSSProperties>({})
  watch(
    panel,
    (element, _, cleanup) => {
      const target = trigger.value
      if (!element || !target) {
        return
      }
      let frame: number | undefined = undefined
      let last: DOMRect | undefined = undefined
      const measure = (): void => {
        const rect = target.getBoundingClientRect()
        if (
          !last ||
          last.x !== rect.x ||
          last.y !== rect.y ||
          last.width !== rect.width ||
          last.height !== rect.height
        ) {
          position.value = {
            '--fui-date-picker-x': `${rect.left + rect.width / 2}px`,
            '--fui-date-picker-y': `${rect.top + rect.height / 2}px`,
            '--fui-date-picker-width': `${rect.width}px`,
          }
          last = rect
        }
        if (hasRequestAnimationFrame()) {
          frame = requestAnimationFrame(measure)
        }
      }
      measure()
      cleanup(() => {
        if (frame !== undefined) {
          cancelAnimationFrame(frame)
        }
      })
    },
    { flush: 'post' },
  )
  return position
}
