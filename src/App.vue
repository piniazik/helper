<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import BarButton from './components/BarButton.vue'
import ConnectCalendar from './components/ConnectCalendar.vue'
import LanguageSwitch from './components/LanguageSwitch.vue'
import MascotScene from './components/MascotScene.vue'
import NoteReview from './components/NoteReview.vue'
import NoteTyping from './components/NoteTyping.vue'
import VoiceButton from './components/VoiceButton.vue'
import VoiceWave from './components/VoiceWave.vue'
import { useCalendarSync } from './composables/useCalendarSync'
import { useVoice } from './composables/useVoice'
import { needsTime, parseNotes, parseTimeAnswer, type Note } from './lib/notes'

const LANG_KEY = 'helper-language'
const lang = shallowRef(localStorage.getItem(LANG_KEY) ?? 'ru-RU')
watch(lang, value => localStorage.setItem(LANG_KEY, value))

const screen = shallowRef<'home' | 'typing' | 'review' | 'connect'>('home')
const notes = ref<Note[]>([])
const dictated = shallowRef(false)
/** What the last recording added, in case it was in the wrong language. */
const latest = shallowRef<string[]>([])

const prompts = computed(() => lang.value === 'ru-RU'
  ? { idle: 'Нажмите и скажите: «Врач в пятницу в 3»', live: 'Слушаю по-русски. Скажите, что и когда.', think: 'Записываю…', wait: 'Секунду, включаю микрофон…' }
  : { idle: 'Tap and say "Dentist on Friday at 3"', live: 'Listening in English. Say what and when.', think: 'Writing it down…', wait: 'One second, starting the microphone…' })

const { connected, connecting, connect, states, error: syncError, waiting, saveAll, remove, markChanged, reuseIds, transcribe } = useCalendarSync()
const { supported, listening, ready, thinking, level, transcript, error, start, stop } = useVoice({ connected, transcribe, onDone: review, onFail: showTyping })

const status = computed(() => {
  if (thinking.value) return prompts.value.think
  if (askedFor.value && ready.value) return lang.value === 'ru-RU' ? 'Во сколько?' : 'What time?'
  if (listening.value) return transcript.value || (ready.value ? prompts.value.live : prompts.value.wait)
  return error.value || prompts.value.idle
})

const saveClear = () => { if (connected.value) void saveAll(notes.value.filter(n => n.title && !n.hint && !needsTime(n) && states.value[n.id] !== 'saved')) }
function openConnect() {
  syncError.value = ''
  screen.value = 'connect'
}
function closeConnect() {
  syncError.value = ''
  screen.value = notes.value.length ? 'review' : 'home'
}
async function submitLink(link: string) {
  if (!await connect(link)) return
  closeConnect()
}
// Also covers the private link being opened in a tab that already shows a note.
watch(connected, (now) => { if (now) saveClear() })
function goHome() {
  notes.value = []
  latest.value = []
  error.value = ''
  screen.value = 'home'
}

/** The note whose time was asked for; the next recording answers that. */
const askedFor = shallowRef('')

/** New notes join the ones already on the screen. */
function review(text: string) {
  const asked = notes.value.find(n => n.id === askedFor.value)
  askedFor.value = ''
  if (asked) {
    const time = parseTimeAnswer(text)
    screen.value = 'review'
    if (!time) {
      error.value = lang.value === 'ru-RU' ? `Не понял время: «${text}». Скажите, например, «в три часа дня».` : `No time in "${text}". Say something like "at 3 pm".`
      return
    }
    changeNote({ ...asked, time, hint: '' })
    saveClear()
    return
  }
  const found = reuseIds(parseNotes(text))
  latest.value = found.map(n => n.id)
  if (found.length) {
    notes.value = [...notes.value.filter(n => !latest.value.includes(n.id)), ...found]
    screen.value = 'review'
    // Clear notes go straight to the calendar. Ones with a doubt wait for a tap.
    saveClear()
  }
  else error.value = 'No note found in that. Try "Dentist on Friday at 3".'
}
function toggle() {
  if (thinking.value) return
  if (listening.value) stop()
  else if (!supported) {
    error.value = 'Voice doesn\'t work in this browser. Open the page in Safari.'
    showTyping()
  }
  else {
    dictated.value = true
    start(lang.value)
  }
}
/** Speech engines hear one language at a time, so a wrong pick needs a second take. */
async function retryInOtherLanguage() {
  // Start listening first: iOS only allows it straight from the tap.
  const wrong = latest.value
  lang.value = lang.value === 'ru-RU' ? 'en-US' : 'ru-RU'
  start(lang.value)
  screen.value = 'home'
  notes.value = notes.value.filter(n => !wrong.includes(n.id))
  if (connected.value) await Promise.all(wrong.map(remove))
}
async function removeNote(id: string) {
  if (connected.value && !await remove(id)) return
  notes.value = notes.value.filter(n => n.id !== id)
  if (!notes.value.length) screen.value = 'home'
}
function changeNote(note: Note) {
  error.value = ''
  notes.value = notes.value.map(n => n.id === note.id ? note : n)
  markChanged(note.id)
}
function sayMore(timeFor = '') {
  dictated.value = true
  askedFor.value = timeFor
  error.value = ''
  start(lang.value)
  screen.value = 'home'
}
function add() {
  if (connected.value) void saveAll(notes.value.filter(n => states.value[n.id] !== 'saved'))
  else openConnect()
}
function showTyping() {
  askedFor.value = ''
  dictated.value = false
  screen.value = 'typing'
}
function openTyping() {
  error.value = ''
  showTyping()
}
</script>

<template>
  <main class="page">
    <template v-if="screen === 'home'">
      <header class="top" :inert="listening">
        <h1 class="headline">
          Say it once,
          <span class="line">find it <span class="pill" aria-hidden="true"><i v-for="n in 13" :key="n" class="tick" /><b class="dot" /></span></span>
          in your calendar
        </h1>
        <LanguageSwitch v-model="lang" />
        <p v-if="connected" class="link on">Calendar connected</p>
        <button v-else class="link" type="button" @click="openConnect">Calendar not connected. <u>Connect</u></button>
      </header>

      <section class="stage">
        <VoiceWave :active="listening" :pulse="transcript" :level="level" />
        <MascotScene class="mascot" :listening="listening" />
        <VoiceButton class="mic" :listening="listening" :busy="thinking" @press="toggle" />
      </section>

      <p class="status" :class="{ live: listening }" role="status">
        {{ status }}
      </p>
      <button v-if="notes.length && !listening" class="back" type="button" @click="error = ''; screen = 'review'">Back to {{ notes.length === 1 ? 'your note' : `your ${notes.length} notes` }}</button>
      <p v-if="waiting && !listening" class="waiting">{{ waiting === 1 ? '1 note is' : `${waiting} notes are` }} waiting to be sent to your calendar.</p>
      <BarButton class="bar" :class="{ away: listening }" :inert="listening" @click="openTyping">Type it instead</BarButton>
    </template>

    <ConnectCalendar v-else-if="screen === 'connect'" :error="syncError" :busy="connecting" @connect="submitLink" @cancel="closeConnect" />
    <NoteTyping v-else-if="screen === 'typing'" :error="error" @submit="review" @cancel="error = ''; closeConnect()" />
    <NoteReview
      v-else :notes="notes" :connected="connected" :states="states" :error="error || syncError" :russian="lang === 'ru-RU'"
      :retry-label="dictated && latest.length ? (lang === 'ru-RU' ? 'Wrong language? Say it in English' : 'Не тот язык? Сказать по-русски') : ''"
      @retry="retryInOtherLanguage" @change="changeNote" @remove="removeNote" @add="add" @restart="goHome" @more="sayMore()" @ask-time="sayMore" />
  </main>
</template>

<style scoped>
.page { position: relative; display: flex; flex-direction: column; min-height: 100dvh; max-width: 30rem; margin: 0 auto; padding: max(2rem, env(safe-area-inset-top)) 1.25rem max(1.25rem, env(safe-area-inset-bottom)); }
.top { display: grid; gap: .8rem; justify-items: start; }
.headline { margin: 0; font-size: clamp(2rem, 10vw, 2.75rem); font-weight: 450; line-height: 1.15; letter-spacing: -.035em; }
.line { display: flex; align-items: center; gap: .3em; }
.pill { display: inline-flex; align-items: center; gap: .09em; height: .92em; padding: .08em .08em .08em .4em; border-radius: 1em; background: var(--ink); }
.tick { width: .045em; height: .46em; border-radius: 1em; background: #6b6561; }
.dot { width: .76em; height: .76em; margin-left: .2em; border-radius: 50%; background: var(--mic); }
.stage { position: relative; flex: 1; display: grid; place-items: center; min-height: 27rem; }
.mascot { position: absolute; left: 50%; top: 50%; width: 19rem; translate: -50% -92%; }
.mic { position: relative; z-index: 3; }
.status { position: relative; z-index: 3; min-height: 3.2em; margin: 0 0 1rem; text-align: center; text-wrap: balance; font-size: 1.05rem; line-height: 1.45; transition: color .3s .15s; overflow-wrap: anywhere; }
.link { display: flex; align-items: center; gap: .5rem; margin: 0; padding: 0; min-height: 1.6rem; background: none; font-size: .95rem; text-align: left; white-space: pre-wrap; }
.link::before { content: ''; flex: none; width: .65rem; height: .65rem; border: 2px solid var(--ink); border-radius: 50%; }
.on::before { background: var(--ink); }
.back { min-height: 2.75rem; margin: 0 0 .5rem; background: none; text-decoration: underline; text-underline-offset: .25em; }
.waiting { margin: 0 0 1rem; text-align: center; font-size: .92rem; }
.live { color: var(--yellow); }
.bar { transition: translate .45s var(--glide); }
.away { translate: 0 200%; }
</style>
