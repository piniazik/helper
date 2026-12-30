export interface Ai { run(model: string, input: Record<string, unknown>): Promise<unknown> }

export const MODEL = '@cf/openai/whisper-large-v3-turbo'
export const MAX_AUDIO = 4 * 1024 * 1024

/**
 * Words that notes often contain, which Whisper then spells better. Never put a day
 * or an hour here: in tests it wrote "15:30" from such an example instead of what was said.
 */
const PROMPTS: Record<string, string> = {
  ru: 'Личные дела: приём у врача, стоматолог, забрать документ из посольства, позвонить маме, оплатить счёт, встреча, стрижка, маникюр, посылка, собрание.',
  en: 'Personal errands: dentist, doctor\'s appointment, pick up a document, call mom, pay the bill, meeting, haircut, parcel.',
}

/** Lines Whisper is known to invent when it hears only silence or noise. */
const INVENTED = /субтитры|dimatorzok|продолжение следует|редактор [а-я]\.|корректор [а-я]\.|спасибо за (?:просмотр|внимание)|подписывайтесь|thanks? (?:you )?for watching|subtitles by|please subscribe/iu

function toBase64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export async function transcribe(ai: Ai, audio: ArrayBuffer, lang: string): Promise<string> {
  const language = lang === 'en' ? 'en' : 'ru'
  const result = await ai.run(MODEL, {
    audio: toBase64(new Uint8Array(audio)),
    task: 'transcribe',
    language,
    vad_filter: true,
    initial_prompt: PROMPTS[language],
    condition_on_previous_text: false,
  }) as { text?: string }
  return cleanTranscript(result.text ?? '', language)
}

export function cleanTranscript(text: string, language: string) {
  const kept = text.trim().split(/(?<=[.!?])\s+/).filter(s => !INVENTED.test(s)).join(' ').trim()
  // On silence it may also just repeat the example.
  return kept === PROMPTS[language] ? '' : kept
}
