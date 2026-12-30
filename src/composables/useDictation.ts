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
const WAIT_FOR_SPEECH_MS = 9000
/** iPhones sometimes never report the end, so don't wait for it forever. */
const HANG_MS = 1500

const MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone access is off. Allow it for this site in your browser settings.',
  'service-not-allowed': 'Dictation is off. On iPhone, turn on Settings > General > Keyboard > Enable Dictation.',
  'audio-capture': 'No microphone was found.',
  'network': 'Speech recognition needs an internet connection.',
  'language-not-supported': 'This browser can\'t recognise that language.',
}

export function useDictation(onDone: (text: string) => void, onFail: () => void) {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass, webkitSpeechRecognition?: RecognitionClass }
  const Engine = w.SpeechRecognition ?? w.webkitSpeechRecognition

  const listening = shallowRef(false)
  const ready = shallowRef(false)
  const transcript = shallowRef('')
  const error = shallowRef('')
  let current: Recognition | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let hang: ReturnType<typeof setTimeout> | undefined

  function stopAfter(ms: number) {
    clearTimeout(timer)
    timer = setTimeout(stop, ms)
  }

  function start(lang: string) {
    if (!Engine || current) return
    const engine = new Engine()
    current = engine
    transcript.value = ''
    error.value = ''
    engine.lang = lang
    // Continuous mode is unreliable on iPhone; there it ends by itself after a pause.
    engine.continuous = !isIos
    engine.interimResults = true
    ready.value = false
    engine.onstart = () => { ready.value = true }
    engine.onresult = (e) => {
      ready.value = true
      transcript.value = Array.from(e.results, r => r[0]?.transcript.trim() ?? '').filter(Boolean).join(' ')
      stopAfter(SILENCE_MS)
    }
    engine.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') error.value = `${MESSAGES[e.error] ?? 'Dictation stopped unexpectedly.'} (${e.error})`
      stop()
    }
    engine.onend = () => finish(engine)
    try {
      engine.start()
      listening.value = true
      stopAfter(WAIT_FOR_SPEECH_MS)
    }
    catch {
      error.value = 'Dictation could not start.'
      finish(engine)
    }
  }

  function finish(engine: Recognition) {
    if (current !== engine) return
    clearTimeout(timer)
    clearTimeout(hang)
    current = undefined
    listening.value = false
    if (transcript.value) return onDone(transcript.value)
    error.value ||= ready.value ? 'Nothing was heard.' : 'The microphone did not start. (no response)'
    onFail()
  }

  function stop() {
    const engine = current
    if (!engine) return
    clearTimeout(timer)
    clearTimeout(hang)
    hang = setTimeout(() => {
      finish(engine)
      engine.abort()
    }, HANG_MS)
    engine.stop()
  }

  onScopeDispose(() => {
    clearTimeout(timer)
    clearTimeout(hang)
    const engine = current
    current = undefined
    engine?.abort()
  })

  return { supported: Boolean(Engine), listening: readonly(listening), ready: readonly(ready), transcript: readonly(transcript), error, start, stop }
}
