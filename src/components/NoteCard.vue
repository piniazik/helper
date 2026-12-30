<script setup lang="ts">
import type { SyncState } from '../composables/useCalendarSync'
import type { Note } from '../lib/notes'

const props = defineProps<{ note: Note, state?: SyncState }>()
const emit = defineEmits<{ change: [note: Note], remove: [] }>()
const set = (key: 'title' | 'date' | 'time', e: Event) =>
  emit('change', { ...props.note, [key]: (e.target as HTMLInputElement).value, hint: key === 'title' ? props.note.hint : '' })

const labels: Record<SyncState, string> = { saving: 'Saving…', saved: 'Saved', failed: 'Not saved yet', changed: 'Changed, not saved yet' }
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
    <p v-if="state" class="state">
      <svg v-if="state === 'saved'" class="check" viewBox="0 0 20 16" aria-hidden="true"><path pathLength="1" d="m2 8 6 6L18 2" /></svg>{{ labels[state] }}
    </p>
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
.when { display: grid; gap: 1rem; margin-top: 1.1rem; }
@media (min-width: 30rem) { .when { grid-template-columns: 1fr 1fr; } }
.part { display: grid; gap: .35rem; min-width: 0; font-size: .85rem; color: #cfc8c3; }
/* iPhones size and align date fields their own way. Equal padding instead of a
   fixed height keeps the text in the middle there too. */
.input { appearance: none; display: block; width: 100%; max-width: 100%; min-width: 0; min-height: 3rem; margin: 0; padding: .75rem .8rem; line-height: 1.5rem; text-align: center; border: 0; border-radius: 1rem; background: var(--yellow); color: var(--ink); font-size: 1rem; }
.input::-webkit-date-and-time-value { margin: 0; min-height: 1.5rem; line-height: 1.5rem; text-align: center; }
.input::-webkit-datetime-edit { padding: 0; }
.state { display: flex; align-items: center; gap: .5rem; margin: 1rem 0 0; font-size: .92rem; }
.check { width: 1.1rem; fill: none; stroke: var(--yellow); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; animation: draw .45s .05s both var(--glide); }
@keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.hint { margin: .9rem 0 0; font-size: .92rem; line-height: 1.4; color: var(--yellow); }
</style>
