import { onScopeDispose, readonly, shallowRef } from 'vue'

interface Recognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionClass = new () => Recognition

const SILENCE_MS = 2500
const WAIT_FOR_SPEECH_MS = 9000

const MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone access is off. Allow it for this site in your browser settings.',
  'service-not-allowed': 'Dictation is off. On iPhone, turn on Settings > General > Keyboard > Enable Dictation.',
  'audio-capture': 'No microphone was found.',
  'network': 'Speech recognition needs an internet connection.',
  'language-not-supported': 'This browser can\'t recognise that language.',
}

export function useDictation(onDone: (text: string) => void) {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass, webkitSpeechRecognition?: RecognitionClass }
  const Engine = w.SpeechRecognition ?? w.webkitSpeechRecognition

  const listening = shallowRef(false)
  const transcript = shallowRef('')
  const error = shallowRef('')
  let current: Recognition | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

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
    engine.continuous = true
    engine.interimResults = true
    engine.onresult = (e) => {
      transcript.value = Array.from(e.results, r => r[0]?.transcript.trim() ?? '').filter(Boolean).join(' ')
      stopAfter(SILENCE_MS)
    }
    engine.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') error.value = MESSAGES[e.error] ?? 'Dictation stopped unexpectedly. Try again.'
    }
    engine.onend = () => {
      if (current !== engine) return
      clearTimeout(timer)
      current = undefined
      listening.value = false
      if (transcript.value) onDone(transcript.value)
      else error.value ||= 'Nothing was heard. Tap the button and try again.'
    }
    try {
      engine.start()
      listening.value = true
      stopAfter(WAIT_FOR_SPEECH_MS)
    }
    catch {
      current = undefined
      error.value = 'Dictation could not start. Try again.'
    }
  }

  function stop() {
    clearTimeout(timer)
    current?.stop()
  }

  onScopeDispose(() => {
    clearTimeout(timer)
    const engine = current
    current = undefined
    engine?.abort()
  })

  return { supported: Boolean(Engine), listening: readonly(listening), transcript: readonly(transcript), error, start, stop }
}
