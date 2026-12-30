<script setup lang="ts">
const model = defineModel<string>({ required: true })
const languages = [{ code: 'en-US', label: 'English' }, { code: 'ru-RU', label: 'Русский' }]
</script>

<template>
  <div class="switch" role="group" aria-label="Dictation language">
    <button v-for="l in languages" :key="l.code" type="button" class="option" :aria-pressed="model === l.code" @click="model = l.code">{{ l.label }}</button>
  </div>
</template>

<style scoped>
.switch { display: flex; border: 1.5px solid var(--ink); border-radius: 2rem; padding: 3px; }
.option { min-height: 2.4rem; padding: 0 1rem; border-radius: 2rem; background: none; font-size: .9rem; transition: background .2s, color .2s; }
.option[aria-pressed='true'] { background: var(--ink); color: #fff; }
</style>
