const RATE = 16_000

/** 16 kHz mono WAV, evened out in volume: what Whisper was trained on. */
export async function toWav(chunks: Float32Array[], sampleRate: number): Promise<Blob> {
  const length = chunks.reduce((n, c) => n + c.length, 0)
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(length * RATE / sampleRate)), RATE)
  const buffer = offline.createBuffer(1, length, sampleRate)
  let at = 0
  for (const chunk of chunks) {
    buffer.copyToChannel(chunk as Float32Array<ArrayBuffer>, 0, at)
    at += chunk.length
  }
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.connect(offline.destination)
  source.start()
  const samples = (await offline.startRendering()).getChannelData(0)
  return encodeWav(samples)
}

export function encodeWav(samples: Float32Array): Blob {
  let peak = 0
  for (const s of samples) peak = Math.max(peak, Math.abs(s))
  const gain = peak > 0 ? Math.min(8, .9 / peak) : 1
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)) }
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s * gain)) * 0x7FFF, true))
  return new Blob([view.buffer], { type: 'audio/wav' })
}
