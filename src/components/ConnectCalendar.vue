<script setup lang="ts">
import { shallowRef } from 'vue'
import BarButton from './BarButton.vue'

defineProps<{ error: string, busy: boolean }>()
const emit = defineEmits<{ connect: [link: string], cancel: [] }>()
const link = shallowRef('')
</script>

<template>
  <form class="connect" @submit.prevent="emit('connect', link)">
    <button class="back" type="button" @click="emit('cancel')">Back</button>
    <h1 class="title">Connect your calendar</h1>
    <p class="text">Paste your private link, the one with <b>#key=</b> in it. You do this once in each browser. To get a new link, run new-key.cmd on your PC.</p>
    <label class="label">Private link
      <input v-model="link" class="field" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…/#key=…">
    </label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <BarButton class="next" type="submit" :disabled="!link.trim() || busy">{{ busy ? 'Connecting…' : 'Connect' }}</BarButton>
  </form>
</template>

<style scoped>
.connect { flex: 1; display: flex; flex-direction: column; gap: 1.1rem; }
.back { align-self: start; min-height: 2.75rem; padding: 0; background: none; text-decoration: underline; text-underline-offset: .25em; }
.title { margin: 0; font-size: 2.4rem; font-weight: 450; line-height: 1.1; letter-spacing: -.035em; }
.text { margin: 0; line-height: 1.5; }
.label { display: grid; gap: .4rem; }
.field { width: 100%; padding: 1rem 1.2rem; border: 2px solid var(--ink); border-radius: 1.5rem; background: #fff; font-size: 1.05rem; }
.error { margin: 0; padding: .9rem 1.2rem; border-radius: 1.25rem; background: var(--ink); color: var(--yellow); line-height: 1.45; }
.next { margin-top: auto; }
</style>
