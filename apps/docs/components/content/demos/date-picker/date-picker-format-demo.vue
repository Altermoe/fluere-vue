<script setup lang="ts">
import { FluereDatePicker } from '@fluere-vue/ui'
import { ref } from 'vue'

const { t, locale } = useDocsI18n()
const date = ref('2024-01-31')
</script>

<template>
  <div class="flex max-w-sm flex-col gap-fluent-m">
    <FluereDatePicker
      v-model="date"
      :locale="locale"
      :header="t('demos.date-picker.format.header')"
      year-format="year.full"
      month-format="month.integer(2)"
      day-format="{day.integer(2)} {dayofweek.abbreviated}"
    />
    <span
      role="status"
      class="text-sm text-colorNeutralForeground3"
    >
      {{ t('demos.date-picker.format.value', { value: date }) }}
    </span>
  </div>
</template>
