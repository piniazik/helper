import { computed, type Ref } from 'vue'
import { isIos } from '../lib/device'
import { useDictation } from './useDictation'
import { useRecorder } from './useRecorder'

interface Options {
  connected: Readonly<Ref<boolean>>
  transcribe: (wav: Blob, lang: string) => Promise<string>
  onDone: (text: string) => void
  /** Voice can't be used right now, so typing should be offered. */
  onFail: () => void
}

/** Whisper once the calendar is connected; before that, whatever the browser has built in. */
export function useVoice({ connected, transcribe, onDone, onFail }: Options) {
  const recorder = useRecorder(transcribe, onDone, onFail)
  const browser = useDictation(onDone, () => { if (isIos) onFail() })
  const own = computed(() => connected.value && recorder.supported)

  return {
    supported: computed(() => own.value || browser.supported),
    listening: computed(() => browser.listening.value || recorder.phase.value !== 'idle'),
    ready: computed(() => own.value ? recorder.phase.value === 'listening' : browser.ready.value),
    thinking: computed(() => recorder.phase.value === 'thinking'),
    level: recorder.level,
    transcript: browser.transcript,
    error: computed({
      get: () => own.value ? recorder.error.value : browser.error.value,
      set: (value) => { recorder.error.value = browser.error.value = value },
    }),
    start: (lang: string) => void (own.value ? recorder.start(lang) : browser.start(lang)),
    stop: () => own.value ? recorder.stop() : browser.stop(),
  }
}
