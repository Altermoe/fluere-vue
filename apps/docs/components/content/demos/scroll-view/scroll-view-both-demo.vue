<script setup lang="ts">
import { FluereScrollView, FluereToggleButton } from '@fluere-vue/ui'

const { locale } = useDocsI18n()
const CELL_COUNT = 16
</script>

<template>
  <FluereScrollView
    class="h-36 max-w-sm"
    :locale="locale"
    content-orientation="both"
    xy-focus-keyboard-navigation
  >
    <div class="grid w-[32rem] grid-cols-4 gap-fluent-m p-fluent-l">
      <FluereToggleButton
        v-for="index in CELL_COUNT"
        :key="index"
      >
        {{ index }}
      </FluereToggleButton>
    </div>
  </FluereScrollView>
</template>
