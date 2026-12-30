<script setup lang="ts">
import { onMounted, shallowRef, useTemplateRef } from 'vue'
import { isIos } from '../lib/device'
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
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <label class="label" for="note">What and when?</label>
    <textarea id="note" ref="field" v-model="text" class="field" rows="4" placeholder="Врач в пятницу в 3" />
    <p v-if="isIos" class="hint">You can speak here too: tap the field, then the microphone at the bottom of the iPhone keyboard.</p>
    <BarButton class="next" :disabled="!text.trim()" @click="emit('submit', text)">Check the note</BarButton>
  </section>
</template>

<style scoped>
.typing { flex: 1; display: flex; flex-direction: column; gap: 1rem; }
.back { align-self: start; min-height: 2.75rem; padding: 0; background: none; text-decoration: underline; text-underline-offset: .25em; }
.label { font-size: 2.2rem; letter-spacing: -.03em; }
.field { width: 100%; padding: 1rem 1.2rem; border: 2px solid var(--ink); border-radius: 1.5rem; background: #fff; font-size: 1.15rem; line-height: 1.45; resize: vertical; }
.error, .hint { margin: 0; line-height: 1.45; }
.error { padding: .9rem 1.2rem; border-radius: 1.25rem; background: var(--ink); color: var(--yellow); }
.next { margin-top: auto; }
</style>
