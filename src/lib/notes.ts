import { DateTime } from 'luxon'
import { dropRepeats, spokenToDigits } from './spoken'
import { findSpans, mentionsRepeat, parseDuration, parsePart, parseWhen, removeWhen, tidy } from './when'

/** A note is saved only with a time, or when it was deliberately made all day. */
export const needsTime = (n: Note) => !n.time && !n.allDay

/** What the review card edits. date and time use the formats of <input type="date|time">. */
export interface Note {
  id: string
  title: string
  date: string
  /** Empty means no time was heard yet, or all day when allDay is set. */
  time: string
  allDay?: boolean
  minutes: number
  hint: string
}

const LEAD_IN = /^(?:(?:please|and|then|also|so|okay|ok|пожалуйста|и|потом|затем|также|ещё|еще|а)[\s,]+|(?:(?:can you\s+)?remind me(?:\s+(?:to|about|that))?|(?:add|create|schedule|put|set up)(?:\s+(?:a|an|the))?(?:\s+(?:task|event|note|reminder)(?:\s+(?:to|for|about))?)?|i\s+(?:need|have|want)\s+to|i've got to|don't forget to|напомни(?:те)?(?:\s+мне)?(?:\s+(?:о|об|про))?|добавь(?:те)?|создай(?:те)?|запиши(?:те)?|запланируй(?:те)?|(?:мне\s+)?(?:нужно|надо)(?:\s+будет)?|(?:у меня|будет))(?:[\s,:]+|$))/iu
const ALL_DAY = /(?<!\p{L})(?:на\s+)?(?:весь день|целый день|all day)(?!\p{L})/iu
const LOOSE_END = /[\s,;:.!?–-]+$|\s+(?:on|at|in|from|for|by|and|в|во|на|к|с|и)$/iu

function cleanTitle(text: string) {
  let title = removeWhen(text).replace(ALL_DAY, ' ').replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim()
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

/**
 * Several notes said in one breath: a new one starts when a second time, day or
 * part of the day comes up. "завтра в 10 врач в 12 обед" and "врач в 10 обед в 12"
 * both work: the cut goes before or after the time, depending on how it was said.
 */
function splitByTime(text: string): string[] {
  const spans = findSpans(text)
  const last = spans.at(-1)
  if (!last) return [text]
  const hasWords = (s: string) => cleanTitle(s) !== ''
  const timeFirst = hasWords(text.slice(last.end)) && !hasWords(text.slice(0, spans[0]!.start))
  const cuts: number[] = []
  let known = new Set<string>()
  spans.forEach((span, i) => {
    const adds = span.kind === 'both' ? ['date', 'time'] : [span.kind]
    if (adds.some(a => known.has(a))) {
      cuts.push(timeFirst ? span.start : spans[i - 1]!.end)
      known = new Set()
    }
    adds.forEach(a => known.add(a))
  })
  // "завтра в 10 врач в пятницу в 3 обед": day and time of the next note belong together.
  return [0, ...cuts].map((from, i) => text.slice(from, cuts[i])).filter(s => /[\p{L}\d]/u.test(s))
}

/** New sentence = new note. "и" splits only when both halves have a time and a name. */
function split(text: string, now: DateTime): string[] {
  return text.split(/(?<=[.!?;])\s+|\n+/).flatMap((sentence) => {
    const parts: string[] = []
    for (const piece of sentence.split(/(,?\s+(?:and then|and also|and|then|а потом|потом|затем|и|а)\s+)/iu)) {
      const joined = parts.at(-1)
      if (joined === undefined) parts.push(piece)
      else if (/^,?\s+(?:and then|and also|and|then|а потом|потом|затем|и|а)\s+$/iu.test(piece)) parts[parts.length - 1] += piece
      else if ([joined, piece].every(p => hasWhen(p, now) && cleanTitle(p))) parts.push(piece)
      else parts[parts.length - 1] += piece
    }
    return parts.flatMap(splitByTime)
  }).filter(p => /[\p{L}\d]/u.test(p))
}

export function parseNotes(text: string, now = DateTime.now()): Note[] {
  const today = now.startOf('day')
  const notes: Note[] = []
  let day: DateTime | undefined
  for (const part of split(spokenToDigits(dropRepeats(tidy(text))), now)) {
    const when = parseWhen(part, now)
    const guessed = when.time ? undefined : parsePart(part)
    when.time ??= guessed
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
    // "Завтра в 10. Позвонить маме." the other way round.
    if (title && previous && !previous.title && !when.date && !when.time) {
      previous.title = title
      continue
    }

    // "Tomorrow gym at 8 and lunch at 1": the day carries over.
    const carried = !when.date && when.time ? day : undefined
    const date = when.date ?? carried ?? (when.time && today.set(when.time) <= now ? today.plus({ days: 1 }) : today)
    day = when.date ?? day
    const start = when.time ? date.set(when.time) : undefined
    const range = start && when.endTime ? date.set(when.endTime).diff(start, 'minutes').minutes : undefined

    let hint = ''
    if (mentionsRepeat(part)) hint = 'This adds it once. To repeat it, edit the event in Calendar.'
    else if (!when.date && !when.time) hint = 'No day heard, so this is set for today.'
    else if (guessed) hint = 'No exact hour heard, so the time is a guess.'
    else if (start ? start < now : date < today) hint = 'This time has already passed.'
    const same = (n: Note) => n.title.toLowerCase() === title.toLowerCase() && n.date === date.toISODate() && n.time === (start?.toFormat('HH:mm') ?? '')
    if (notes.some(same)) continue
    notes.push({
      id: crypto.randomUUID(),
      title,
      date: date.toISODate()!,
      time: start ? start.toFormat('HH:mm') : '',
      minutes: range ?? parseDuration(part) ?? 60,
      ...(ALL_DAY.test(part) && !start ? { allDay: true } : {}),
      hint,
    })
  }
  return notes
}


/** The answer to "what time?": "в три часа", "15:30", "пять вечера", or just "десять". */
export function parseTimeAnswer(text: string, now = DateTime.now()): string | undefined {
  const said = tidy(text).trim().replace(/[.!?,]+$/, '').replace(/^(?:ну|давай(?:те)?|наверное|пусть будет|let's say)\s+/iu, '')
  for (const attempt of [said, `в ${said}`, `at ${said}`]) {
    const digits = spokenToDigits(attempt)
    const time = parseWhen(digits, now).time ?? parsePart(digits)
    if (time) return DateTime.fromObject(time).toFormat('HH:mm')
  }
}
