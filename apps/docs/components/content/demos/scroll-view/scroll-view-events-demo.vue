<script setup lang="ts">
import { FluereButton, FluereScrollView } from '@fluere-vue/ui'
import type { ScrollingScrollAnimationStartingEventArgs } from '@fluere-vue/ui'
import { ref } from 'vue'

const { t, locale } = useDocsI18n()
const sv = ref<InstanceType<typeof FluereScrollView>>()
const ROW_COUNT = 12
const EVENT_LOG_MAX = 5
const SCROLL_STEP = 120
const ANIMATION_DURATION = 480

// 每帧触发的同名事件只显示一次，保留动画的开始和结束记录。
const eventLog = ref<string[]>([])
const logEvent = (tag: string): void => {
  if (eventLog.value[0] !== tag) {
    eventLog.value = [tag, ...eventLog.value].slice(0, EVENT_LOG_MAX)
  }
}
const customizeScroll = (args: ScrollingScrollAnimationStartingEventArgs): void => {
  args.duration = ANIMATION_DURATION
  logEvent(`scroll-animation-starting #${args.correlationId} · ${args.duration} ms`)
}
</script>

<template>
  <div class="flex flex-col gap-fluent-m">
    <FluereScrollView
      ref="sv"
      class="h-40"
      :locale="locale"
      @scroll-animation-starting="customizeScroll"
      @view-changed="logEvent('view-changed')"
      @state-changed="logEvent(`state → ${$event}`)"
      @scroll-completed="logEvent(`scroll-completed #${$event.correlationId}`)"
    >
      <div class="space-y-fluent-s p-fluent-m">
        <div
          v-for="index in ROW_COUNT"
          :key="index"
          class="flex h-8 items-center rounded-fluent-md bg-colorNeutralBackground2 px-fluent-m text-xs text-colorNeutralForeground3"
        >
          {{ t('demos.scroll-view.vertical.label', { index }) }}
        </div>
      </div>
    </FluereScrollView>
    <div class="flex flex-wrap gap-fluent-s">
      <FluereButton
        size="small"
        @click="sv?.scrollBy(0, SCROLL_STEP)"
      >
        {{ t('demos.scroll-view.api.buttonScrollDown') }}
      </FluereButton>
      <FluereButton
        size="small"
        @click="sv?.scrollTo(0, 0)"
      >
        {{ t('demos.scroll-view.api.buttonTop') }}
      </FluereButton>
    </div>
    <ul class="min-h-24 space-y-fluent-xs">
      <li
        v-for="(line, index) in eventLog"
        :key="index"
        class="text-xs font-mono text-colorNeutralForeground3"
      >
        {{ line }}
      </li>
    </ul>
  </div>
</template>
