<script setup lang="ts">
import { FluereScrollView } from '@fluere-vue/ui'

const { t, locale } = useDocsI18n()
</script>

<template>
  <div class="h-80">
    <FluereScrollView
      :locale="locale"
      class="h-full"
      content-orientation="both"
      zoom-mode="enabled"
    >
      <div
        class="w-[800px] h-[600px] rounded-fluent-lg p-fluent-xxl text-lg font-semibold bg-colorNeutralBackground2"
      >
        <div class="max-w-56">{{ t('demos.scroll-view.zoom.label') }}</div>
      </div>
    </FluereScrollView>
  </div>
</template>
