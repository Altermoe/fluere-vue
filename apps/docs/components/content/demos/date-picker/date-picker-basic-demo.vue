<script setup lang="ts">
import { FluereButton, FluereDatePicker } from '@fluere-vue/ui'
import { ref } from 'vue'

const { t, locale } = useDocsI18n()
const date = ref<string | null>('2024-02-29')
</script>

<template>
  <div class="flex max-w-sm flex-col gap-fluent-m">
    <FluereDatePicker
      v-model="date"
      :locale="locale"
      :header="t('demos.date-picker.basic.header')"
    />
    <div class="flex flex-wrap items-center gap-fluent-m">
      <FluereButton
        size="small"
        :disabled="date === null"
        @click="date = null"
      >
        {{ t('demos.date-picker.basic.clear') }}
      </FluereButton>
      <span
        role="status"
        class="text-sm text-colorNeutralForeground3"
      >
        {{
          date === null
            ? t('demos.date-picker.basic.empty')
            : t('demos.date-picker.basic.selected', { value: date })
        }}
      </span>
    </div>
  </div>
</template>
