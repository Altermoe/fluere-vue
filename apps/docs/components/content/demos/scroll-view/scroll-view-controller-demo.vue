<script setup lang="ts">
import { FluereScrollView, FluereSlider } from '@fluere-vue/ui'

const { t, locale } = useDocsI18n()
const ROW_COUNT = 12
</script>

<template>
  <FluereScrollView
    class="h-48"
    :locale="locale"
  >
    <div class="space-y-fluent-s pr-fluent-xxxl">
      <div
        v-for="index in ROW_COUNT"
        :key="index"
        class="rounded-fluent-lg bg-colorNeutralBackground2 px-fluent-l py-fluent-m text-colorNeutralForeground2"
      >
        {{ t('demos.scroll-view.vertical.label', { index }) }}
      </div>
    </div>
    <template #verticalScrollController="{ offset, maxOffset, viewport, enabled, scrollTo }">
      <FluereSlider
        class="absolute top-0 right-0"
        orientation="vertical"
        inverted
        :vertical-length="viewport"
        :label="t('demos.scroll-view.controller.label')"
        :model-value="offset"
        :max="maxOffset"
        :disabled="!enabled"
        @keydown.stop
        @update:model-value="scrollTo($event, { animationMode: 'disabled' })"
      />
    </template>
  </FluereScrollView>
</template>
