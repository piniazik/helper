<script setup lang="ts">
import { onMounted, shallowRef, useTemplateRef } from 'vue'
import BarButton from './BarButton.vue'

defineProps<{ error: string }>()
const emit = defineEmits<{ submit: [text: string], cancel: [] }>()
const text = shallowRef('')
const field = useTemplateRef<HTMLTextAreaElement>('field')
onMounted(() => field.value?.focus())
</script>

<template>
  <section class="typing">
    <button class="back" type="button" @click="emit('cancel')">Back</button>
    <label class="label" for="note">What and when?</label>
    <textarea id="note" ref="field" v-model="text" class="field" rows="4" placeholder="Dentist on Friday at 3" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <BarButton class="next" :disabled="!text.trim()" @click="emit('submit', text)">Check the note</BarButton>
  </section>
</template>

<style scoped>
.typing { flex: 1; display: flex; flex-direction: column; gap: 1rem; }
.back { align-self: start; min-height: 2.75rem; padding: 0; background: none; text-decoration: underline; text-underline-offset: .25em; }
.label { font-size: 2.2rem; letter-spacing: -.03em; }
.field { width: 100%; padding: 1rem 1.2rem; border: 2px solid var(--ink); border-radius: 1.5rem; background: #fff; font-size: 1.15rem; line-height: 1.45; resize: vertical; }
.error { margin: 0; }
.next { margin-top: auto; }
</style>
