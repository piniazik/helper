<script setup lang="ts">
import type { Note } from '../lib/notes'

const props = defineProps<{ note: Note }>()
const emit = defineEmits<{ change: [note: Note], remove: [] }>()
const set = (key: 'title' | 'date' | 'time', e: Event) =>
  emit('change', { ...props.note, [key]: (e.target as HTMLInputElement).value, hint: key === 'title' ? props.note.hint : '' })
</script>

<template>
  <article class="card">
    <div class="row">
      <input class="name" :value="note.title" aria-label="Title" placeholder="What is it?" @input="set('title', $event)">
      <button class="remove" type="button" :aria-label="`Remove ${note.title}`" @click="emit('remove')">
        <svg class="cross" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg>
      </button>
    </div>
    <div class="when">
      <label class="part">Day<input class="input" type="date" :value="note.date" @input="set('date', $event)"></label>
      <label class="part">{{ note.time ? 'Time' : 'Time (all day)' }}<input class="input" type="time" :value="note.time" @input="set('time', $event)"></label>
    </div>
    <p v-if="note.hint" class="hint">{{ note.hint }}</p>
  </article>
</template>

<style scoped>
.card { padding: 1.1rem 1.2rem 1.2rem; border-radius: 1.75rem; background: var(--ink); color: #fff; }
.row { display: flex; align-items: center; gap: .5rem; }
.name { flex: 1; min-width: 0; padding: .3rem 0; border: 0; border-bottom: 1.5px solid #4a4542; border-radius: 0; background: none; font-size: 1.35rem; }
.name::placeholder { color: #a39c97; }
.remove { display: grid; place-items: center; flex: none; width: 2.75rem; height: 2.75rem; margin-right: -.6rem; background: none; }
.cross { width: 1rem; stroke: #fff; stroke-width: 1.8; stroke-linecap: round; }
.when { display: grid; grid-template-columns: 1fr 1fr; gap: .7rem; margin-top: 1rem; }
.part { display: grid; gap: .35rem; min-width: 0; font-size: .85rem; color: #cfc8c3; }
.input { width: 100%; min-width: 0; height: 2.9rem; padding: 0 .8rem; border: 0; border-radius: 1rem; background: var(--yellow); color: var(--ink); font-size: 1rem; }
.hint { margin: .9rem 0 0; font-size: .92rem; line-height: 1.4; color: var(--yellow); }
</style>
