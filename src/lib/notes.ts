import { DateTime } from 'luxon'
import { mentionsRepeat, parseDuration, parseWhen, removeWhen } from './when'

/** What the review card edits. date and time use the formats of <input type="date|time">. */
export interface Note {
  id: string
  title: string
  date: string
  /** Empty means all day. */
  time: string
  minutes: number
  hint: string
}

const LEAD_IN = /^(?:(?:please|and|then|also|so|okay|ok|пожалуйста|и|потом|затем|также|а)[\s,]+|(?:(?:can you\s+)?remind me(?:\s+(?:to|about|that))?|(?:add|create|schedule|put|set up)(?:\s+(?:a|an|the))?(?:\s+(?:task|event|note|reminder)(?:\s+(?:to|for|about))?)?|i\s+(?:need|have|want)\s+to|i've got to|don't forget to|напомни(?:те)?(?:\s+мне)?(?:\s+(?:о|об|про))?|добавь(?:те)?|создай(?:те)?|запиши(?:те)?|запланируй(?:те)?|(?:мне\s+)?(?:нужно|надо))(?:[\s,:]+|$))/iu
const LOOSE_END = /[\s,;:.!?–-]+$|\s+(?:on|at|in|from|for|by|and|в|во|на|к|с|и)$/iu

function cleanTitle(text: string) {
  let title = removeWhen(text).replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim()
  for (let before = ''; before !== title;) {
    before = title
    title = title.replace(/^[\s,;:.!?–-]+/, '').replace(LEAD_IN, '').replace(LOOSE_END, '')
  }
  return title.charAt(0).toUpperCase() + title.slice(1)
}

const hasWhen = (text: string, now: DateTime) => {
  const w = parseWhen(text, now)
  return Boolean(w.date || w.time)
}

/** New sentence = new note. "and" splits only when both halves have a time and a name. */
function split(text: string, now: DateTime): string[] {
  const sentences = text
    .replace(/([ap])\.\s?m\.?(?=\s+\p{Lu})/gu, '$1m. ')
    .replace(/([ap])\.\s?m\./gi, '$1m')
    .split(/(?<=[.!?;])\s+|\n+/)
  return sentences.flatMap((sentence) => {
    const parts: string[] = []
    for (const piece of sentence.split(/,?\s+(?:and then|and also|and|then|а потом|потом|затем|и|а)\s+|,\s+/iu)) {
      const last = parts.at(-1)
      const separate = last !== undefined && [last, piece].every(p => hasWhen(p, now) && cleanTitle(p))
      if (last === undefined || separate) parts.push(piece)
      else parts[parts.length - 1] = sentence.slice(sentence.indexOf(last), sentence.indexOf(piece, sentence.indexOf(last) + last.length) + piece.length)
    }
    return parts
  }).filter(p => /[\p{L}\d]/u.test(p))
}

export function parseNotes(text: string, now = DateTime.now()): Note[] {
  const today = now.startOf('day')
  const notes: Note[] = []
  let day: DateTime | undefined
  for (const part of split(text, now)) {
    const when = parseWhen(part, now)
    const title = cleanTitle(part)
    const previous = notes.at(-1)
    // "Call Anna. Tomorrow at 3." is one note said in two breaths.
    if (!title && previous && !previous.time && (when.date || when.time)) {
      if (when.date) previous.date = when.date.toISODate()!
      if (when.time) previous.time = today.set(when.time).toFormat('HH:mm')
      previous.hint = ''
      continue
    }
    if (!title && !when.date && !when.time) continue

    // "Tomorrow gym at 8 and lunch at 1": the day carries over.
    const carried = !when.date && when.time ? day : undefined
    const date = when.date ?? carried ?? (when.time && today.set(when.time) <= now ? today.plus({ days: 1 }) : today)
    day = when.date ?? day
    const start = when.time ? date.set(when.time) : undefined
    const range = start && when.endTime ? date.set(when.endTime).diff(start, 'minutes').minutes : undefined

    let hint = ''
    if (mentionsRepeat(part)) hint = 'This adds it once. To repeat it, edit the event in Calendar.'
    else if (!when.date && !when.time) hint = 'No day heard, so this is set for today.'
    else if (start ? start < now : date < today) hint = 'This time has already passed.'
    notes.push({
      id: crypto.randomUUID(),
      title,
      date: date.toISODate()!,
      time: start ? start.toFormat('HH:mm') : '',
      minutes: range ?? parseDuration(part) ?? 60,
      hint,
    })
  }
  return notes
}

