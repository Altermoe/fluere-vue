<script setup lang="ts">
import { FluereDatePicker } from '@fluere-vue/ui'

const { t, locale } = useDocsI18n()
</script>

<template>
  <div class="flex max-w-sm flex-col gap-fluent-l">
    <FluereDatePicker
      :locale="locale"
      :header="t('demos.date-picker.states.header')"
      :description="t('demos.date-picker.states.description')"
      :min-year="2023"
      :max-year="2027"
    />
    <FluereDatePicker
      :locale="locale"
      :header="t('demos.date-picker.states.annual')"
      default-value="2024-12-25"
      :year-visible="false"
    />
    <FluereDatePicker
      :locale="locale"
      :header="t('demos.date-picker.states.disabled')"
      default-value="2024-03-01"
      disabled
    />
  </div>
</template>
