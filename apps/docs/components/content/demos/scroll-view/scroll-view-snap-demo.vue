<script setup lang="ts">
import { FluereButton, FluereScrollView } from '@fluere-vue/ui'
import { ref } from 'vue'

const { t, locale } = useDocsI18n()
const sv = ref<InstanceType<typeof FluereScrollView>>()

const ROW_HEIGHT = 96
const ROW_COUNT = 6
const VISIBLE_ROWS = 2
const TARGET = 128
const points = [
  { offset: 0, interval: ROW_HEIGHT, start: 0, end: (ROW_COUNT - VISIBLE_ROWS) * ROW_HEIGHT },
]
</script>

<template>
  <div class="flex flex-col gap-fluent-m">
    <FluereScrollView
      ref="sv"
      :locale="locale"
      :style="{ height: `${VISIBLE_ROWS * ROW_HEIGHT}px` }"
      :vertical-snap-points="points"
    >
      <div
        v-for="index in ROW_COUNT"
        :key="index"
        class="box-border flex items-center justify-center rounded-fluent-lg border border-colorNeutralStroke2 bg-colorNeutralBackground2 text-colorNeutralForeground2"
        :style="{ height: `${ROW_HEIGHT}px` }"
      >
        {{ t('demos.scroll-view.snap.row', { index, offset: (index - 1) * ROW_HEIGHT }) }}
      </div>
    </FluereScrollView>
    <div class="flex flex-wrap items-center gap-fluent-s">
      <FluereButton
        size="small"
        @click="sv?.scrollTo(0, TARGET)"
      >
        {{ t('demos.scroll-view.snap.snap', { target: TARGET }) }}
      </FluereButton>
      <FluereButton
        size="small"
        @click="sv?.scrollTo(0, TARGET, { snapPointsMode: 'ignore' })"
      >
        {{ t('demos.scroll-view.snap.ignore', { target: TARGET }) }}
      </FluereButton>
      <FluereButton
        size="small"
        @click="sv?.scrollTo(0, 0)"
      >
        {{ t('demos.scroll-view.api.buttonTop') }}
      </FluereButton>
      <span class="text-sm text-colorNeutralForeground3">
        {{ t('demos.scroll-view.snap.offset', { offset: Math.round(sv?.verticalOffset ?? 0) }) }}
      </span>
    </div>
  </div>
</template>
