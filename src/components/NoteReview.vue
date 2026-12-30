<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import type { SyncState } from '../composables/useCalendarSync'
import type { Note } from '../lib/notes'
import BarButton from './BarButton.vue'
import NoteCard from './NoteCard.vue'

const props = defineProps<{ notes: Note[], connected: boolean, states: Readonly<Record<string, SyncState>>, error: string, retryLabel: string }>()
const emit = defineEmits<{ change: [note: Note], remove: [id: string], add: [], restart: [], retry: [] }>()
const opened = shallowRef(false)
const complete = computed(() => props.notes.every(n => n.title.trim() && n.date))
const saving = computed(() => props.notes.some(n => props.states[n.id] === 'saving'))
const saved = computed(() => props.connected && props.notes.every(n => props.states[n.id] === 'saved'))

const title = computed(() => {
  if (saved.value) return 'It\'s in your calendar'
  if (saving.value) return 'Saving…'
  return props.notes.length > 1 ? `${props.notes.length} notes, right?` : 'Did I get it right?'
})

function add() {
  opened.value = !props.connected
  emit('add')
}
</script>

<template>
  <section class="review">
    <h1 class="title" role="status">{{ title }}</h1>
    <TransitionGroup name="card" tag="ul" class="list" appear>
      <li v-for="note in notes" :key="note.id">
        <NoteCard :note="note" :state="states[note.id]" @change="emit('change', $event)" @remove="emit('remove', note.id)" />
      </li>
    </TransitionGroup>
    <button v-if="retryLabel && !opened" class="retry" type="button" @click="emit('retry')">{{ retryLabel }}</button>
    <div class="actions">
      <p v-if="opened" class="after" role="status">Confirm it in Calendar to save it. Nothing opened? Tap the button again.</p>
      <p v-if="error" class="after" role="alert">{{ error }}</p>
      <BarButton v-if="saved" @click="emit('restart')">New note</BarButton>
      <BarButton v-else :disabled="!complete || saving" @click="add">{{ connected ? 'Save to calendar' : 'Add to calendar' }}</BarButton>
      <button v-if="!saved" class="again" type="button" @click="emit('restart')">{{ opened ? 'New note' : 'Start over' }}</button>
    </div>
  </section>
</template>

<style scoped>
.review { flex: 1; display: flex; flex-direction: column; gap: 1.5rem; }
.title { margin: 0; font-size: 2.4rem; font-weight: 450; line-height: 1.1; letter-spacing: -.035em; }
.list { display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; margin: 0; padding: 0; list-style: none; }
.retry { min-height: 2.9rem; padding: 0 1.2rem; border: 1.5px solid var(--ink); border-radius: 2rem; background: none; }
.actions { display: grid; gap: .5rem; margin-top: auto; }
.after { margin: 0 0 .5rem; text-align: center; line-height: 1.4; }
.again { min-height: 2.9rem; background: none; text-decoration: underline; text-underline-offset: .25em; }
.card-enter-active { transition: transform .5s var(--spring), opacity .2s; }
.card-leave-active { transition: opacity .15s; }
.card-enter-from { transform: scale(.85) rotate(-3deg); opacity: 0; }
.card-leave-to { opacity: 0; }
</style>
