<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import type { Note } from '../lib/notes'
import BarButton from './BarButton.vue'
import NoteCard from './NoteCard.vue'

const notes = defineModel<Note[]>({ required: true })
defineProps<{ retryLabel: string }>()
const emit = defineEmits<{ add: [], restart: [], retry: [] }>()
const opened = shallowRef(false)
const ready = computed(() => notes.value.length > 0 && notes.value.every(n => n.title.trim() && n.date))

const replace = (note: Note) => { notes.value = notes.value.map(n => n.id === note.id ? note : n) }
function remove(id: string) {
  notes.value = notes.value.filter(n => n.id !== id)
  if (!notes.value.length) emit('restart')
}
function add() {
  opened.value = true
  emit('add')
}
</script>

<template>
  <section class="review">
    <h1 class="title">{{ notes.length > 1 ? `${notes.length} notes, right?` : 'Did I get it right?' }}</h1>
    <TransitionGroup name="card" tag="ul" class="list" appear>
      <li v-for="note in notes" :key="note.id">
        <NoteCard :note="note" @change="replace" @remove="remove(note.id)" />
      </li>
    </TransitionGroup>
    <button v-if="retryLabel && !opened" class="retry" type="button" @click="emit('retry')">{{ retryLabel }}</button>
    <div class="actions">
      <p v-if="opened" class="after" role="status">Confirm it in Calendar to save it. Nothing opened? Tap the button again.</p>
      <BarButton :disabled="!ready" @click="add">Add to calendar</BarButton>
      <button class="again" type="button" @click="emit('restart')">{{ opened ? 'New note' : 'Start over' }}</button>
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
