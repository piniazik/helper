import { onScopeDispose, readonly, shallowRef } from 'vue'
import { toWav } from '../lib/wav'

const PAUSE_MS = 3000
const NO_SPEECH_MS = 10_000
const MAX_MS = 90_000
const NO_SOUND_MS = 5000

const WORKLET = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = new Float32Array(2048); this.at = 0 }
  process([input]) {
    const samples = input[0]
    if (samples) for (const s of samples) {
      this.buffer[this.at++] = s
      if (this.at === 2048) { this.port.postMessage(this.buffer); this.buffer = new Float32Array(2048); this.at = 0 }
    }
    return true
  }
})`

interface Recording { context: AudioContext, stream?: MediaStream, chunks: Float32Array[], heard: boolean, done: boolean }

/**
 * Records the microphone and has Whisper write it down. Every recording gets its
 * own microphone stream and audio context, and both are closed afterwards, so one
 * recording can't break the next.
 */
export function useRecorder(transcribe: (wav: Blob, lang: string) => Promise<string>, onDone: (text: string) => void, onFail: () => void) {
  const supported = Boolean(navigator.mediaDevices?.getUserMedia) && 'AudioWorkletNode' in window
  const phase = shallowRef<'idle' | 'starting' | 'listening' | 'thinking'>('idle')
  const level = shallowRef(0)
  const error = shallowRef('')
  let current: Recording | undefined
  let language = 'ru'
  let timers: ReturnType<typeof setTimeout>[] = []

  function release(r: Recording) {
    r.done = true
    timers.forEach(clearTimeout)
    timers = []
    r.stream?.getTracks().forEach(t => t.stop())
    if (r.context.state !== 'closed') void r.context.close().catch(() => {})
    if (current === r) current = undefined
    level.value = 0
  }

  function fail(r: Recording, message: string, give = true) {
    if (r.done) return
    release(r)
    phase.value = 'idle'
    error.value = message
    if (give) onFail()
  }

  async function start(lang: string) {
    if (phase.value !== 'idle') return
    phase.value = 'starting'
    error.value = ''
    language = lang.slice(0, 2)
    // Must be created straight from the tap, or iOS keeps it silent.
    const r: Recording = { context: new AudioContext(), chunks: [], heard: false, done: false }
    current = r
    void r.context.resume().catch(() => {})
    try {
      // Browser noise filters blur speech: in tests Whisper then took "15" for "13".
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } })
      if (r.done) return stream.getTracks().forEach(t => t.stop())
      r.stream = stream
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
      await r.context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
      if (r.done) return
      const tap = new AudioWorkletNode(r.context, 'tap', { numberOfOutputs: 1 })
      tap.port.onmessage = e => hear(r, e.data as Float32Array)
      r.context.createMediaStreamSource(stream).connect(tap)
      // The tap stays silent, but only a connected node is kept running.
      tap.connect(r.context.destination)
      stream.getAudioTracks()[0]!.onended = () => { if (!r.done) void finish(r) }
      await r.context.resume()
    }
    catch (e) {
      const name = (e as DOMException).name
      return fail(r, name === 'NotAllowedError'
        ? 'Microphone access is off. Allow it for this site in your browser settings.'
        : name === 'NotFoundError' ? 'No microphone was found.' : `The microphone did not start. (${name})`)
    }
    if (r.done) return
    timers.push(
      setTimeout(() => { if (!r.chunks.length) fail(r, 'The microphone gave no sound. Tap the button to try again.', false) }, NO_SOUND_MS),
      setTimeout(() => void finish(r), MAX_MS),
    )
  }

  let floor = 1
  let speechAt = 0
  let startedAt = 0
  function hear(r: Recording, samples: Float32Array) {
    if (r.done) return
    const now = performance.now()
    if (!r.chunks.length) {
      phase.value = 'listening'
      floor = 1
      startedAt = speechAt = now
    }
    r.chunks.push(samples)
    const loudness = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length)
    level.value = Math.min(1, loudness * 9)
    // The quietest moment so far, drifting up slowly, is the room's own noise.
    floor = Math.min(floor * 1.002, Math.max(loudness, .0005))
    if (loudness > Math.max(.006, floor * 3)) {
      speechAt = now
      r.heard = true
    }
    if (r.heard && now - speechAt > PAUSE_MS) void finish(r)
    else if (!r.heard && now - startedAt > NO_SPEECH_MS) void finish(r)
  }

  async function finish(r: Recording) {
    if (r.done) return
    const { chunks, context: { sampleRate } } = r
    release(r)
    const seconds = chunks.reduce((n, c) => n + c.length, 0) / sampleRate
    if (seconds < .4) {
      phase.value = 'idle'
      error.value = 'Nothing was heard. Tap the button and try again.'
      return
    }
    phase.value = 'thinking'
    try {
      const text = await transcribe(await toWav(chunks, sampleRate), language)
      phase.value = 'idle'
      if (text) onDone(text)
      else error.value = 'Nothing was heard. Tap the button and try again.'
    }
    catch (e) {
      phase.value = 'idle'
      error.value = (e as Error).message
      onFail()
    }
  }

  function stop() {
    if (!current) return
    if (phase.value === 'starting') {
      release(current)
      phase.value = 'idle'
    }
    else void finish(current)
  }

  onScopeDispose(() => { if (current) release(current) })

  return { supported, phase: readonly(phase), level: readonly(level), error, start, stop }
}
