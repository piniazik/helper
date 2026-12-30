import { onScopeDispose, readonly, shallowRef } from 'vue'
import { isIos } from '../lib/device'

interface Recognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onstart: (() => void) | null
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionClass = new () => Recognition

const SILENCE_MS = 2500
const WAIT_FOR_SPEECH_MS = isIos ? 20_000 : 9000
const HANG_MS = 1500
const CUE_MS = 3500

const MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone access is off. Allow it for this site in your browser settings.',
  'service-not-allowed': 'Dictation is off. On iPhone, turn on Settings > General > Keyboard > Enable Dictation.',
  'audio-capture': 'No microphone was found.',
  'network': 'Speech recognition needs an internet connection.',
  'language-not-supported': 'This browser can\'t recognise that language.',
}

const DEAF = 'The browser stopped hearing you. This is an iOS 27 bug. Close the browser completely, open it again, and voice will work.'

/**
 * iOS 27 bug (webkit.org/b/321436): after one dictation, later ones hear nothing
 * until Safari is force-closed. Dictation survives only if, every time,
 *   1. the phone speaks a short phrase first, and listening starts when it ends;
 *   2. the session is never cut with stop() or abort(), but ends by itself.
 * So on iOS we take the text and leave the old session to end on its own.
 */
function speakCue(lang: string) {
  return new Promise<void>((resolve) => {
    if (!('speechSynthesis' in window)) return resolve()
    const cue = new SpeechSynthesisUtterance(lang.startsWith('ru') ? 'Слушаю' : 'Listening')
    cue.lang = lang
    cue.onend = cue.onerror = () => resolve()
    setTimeout(resolve, CUE_MS)
    speechSynthesis.speak(cue)
  })
}

export function useDictation(onDone: (text: string) => void, onFail: () => void) {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass, webkitSpeechRecognition?: RecognitionClass }
  const Engine = w.SpeechRecognition ?? w.webkitSpeechRecognition

  const listening = shallowRef(false)
  const ready = shallowRef(false)
  const transcript = shallowRef('')
  const error = shallowRef('')
  /** Each tap gets a number, so leftovers of an earlier dictation are ignored. */
  let session = 0
  let engine: Recognition | undefined
  let ended: Promise<void> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function after(ms: number, run: () => void) {
    clearTimeout(timer)
    timer = setTimeout(run, ms)
  }

  function finish(id: number, failed: boolean) {
    if (id !== session || !listening.value) return
    clearTimeout(timer)
    listening.value = false
    if (transcript.value) onDone(transcript.value)
    else if (failed) onFail()
  }

  async function start(lang: string) {
    if (!Engine || listening.value) return
    const id = ++session
    listening.value = true
    ready.value = false
    transcript.value = ''
    error.value = ''
    if (isIos) {
      // No await unless needed: iOS lets a page speak only straight from a tap.
      if (ended) await ended
      if (id !== session || !listening.value) return
      await speakCue(lang)
      if (id !== session || !listening.value) return
    }
    listen(id, lang, new Engine())
  }

  function listen(id: number, lang: string, current: Recognition) {
    engine = current
    let release = () => {}
    let failed = false
    ended = new Promise((resolve) => { release = resolve })
    current.lang = lang
    current.continuous = !isIos
    current.interimResults = true
    current.onstart = () => { if (id === session) ready.value = true }
    current.onresult = (e) => {
      if (id !== session || !listening.value) return
      ready.value = true
      transcript.value = Array.from(e.results, r => r[0]?.transcript.trim() ?? '').filter(Boolean).join(' ')
      after(SILENCE_MS, stop)
    }
    current.onerror = (e) => {
      if (id !== session || !listening.value || e.error === 'no-speech') return
      failed = true
      if (e.error === 'aborted') error.value = isIos ? DEAF : ''
      else error.value = `${MESSAGES[e.error] ?? 'Dictation stopped unexpectedly.'} (${e.error})`
    }
    const close = () => {
      if (engine === current) {
        engine = undefined
        ended = undefined
      }
      release()
    }
    current.onend = () => {
      close()
      if (id === session && listening.value && !transcript.value) error.value ||= 'Nothing was heard. Tap the button and try again.'
      finish(id, failed)
    }
    try {
      current.start()
      after(WAIT_FOR_SPEECH_MS, () => {
        if (!isIos) return stop()
        // Silent for this long means it is already deaf, so cutting it costs nothing.
        error.value = ready.value ? DEAF : 'The microphone did not start. (no response)'
        close()
        finish(id, true)
        current.abort()
      })
    }
    catch {
      error.value = 'Dictation could not start.'
      close()
      finish(id, true)
    }
  }

  /** The button, or a pause after speech. */
  function stop() {
    if (isIos) return finish(session, false)
    const id = session
    const current = engine
    after(HANG_MS, () => {
      error.value ||= transcript.value ? '' : 'Nothing was heard. Tap the button and try again.'
      finish(id, true)
      current?.abort()
    })
    current?.stop()
  }

  onScopeDispose(() => {
    session++
    clearTimeout(timer)
    if (!isIos) engine?.abort()
  })

  return { supported: Boolean(Engine), listening: readonly(listening), ready: readonly(ready), transcript: readonly(transcript), error, start, stop }
}
