import type { DateTime } from 'luxon'

/** Finds the day and time in a dictated note, in English or Russian. No AI. */
export interface When {
  date?: DateTime
  time?: { hour: number, minute: number }
  endTime?: { hour: number, minute: number }
}

const L = '(?<![\\p{L}\\d])'
const R = '(?![\\p{L}\\d])'
const rx = (body: string) => new RegExp(L + '(?:' + body + ')' + R, 'u')

const WEEKDAYS = [
  'mondays?|понедельник\\p{L}*', 'tuesdays?|вторник\\p{L}*', 'wednesdays?|сред[ауые]', 'thursdays?|четверг\\p{L}*',
  'fridays?|пятниц\\p{L}*', 'saturdays?|суббот\\p{L}*', 'sundays?|воскресень\\p{L}*',
]
const MONTHS = [
  'jan(?:uary)?|январ[яь]', 'feb(?:ruary)?|феврал[яь]', 'mar(?:ch)?|марта?', 'apr(?:il)?|апрел[яь]',
  'may|ма[яй]', 'june?|июн[яь]', 'july?|июл[яь]', 'aug(?:ust)?|августа?', 'sept?(?:ember)?|сентябр[яь]',
  'oct(?:ober)?|октябр[яь]', 'nov(?:ember)?|ноябр[яь]', 'dec(?:ember)?|декабр[яь]',
]
const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  один: 1, одну: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10,
}
const NUM = `\\d{1,3}|${Object.keys(NUMBERS).join('|')}`
const toNumber = (s?: string) => s === undefined ? 1 : NUMBERS[s] ?? Number(s)

const AM = 'am|утра|ночи'
const PM = 'pm|вечера|дня'
const CLOCK = `(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*(?:o'clock|час(?:а|ов)?))?(?:\\s*(${AM}|${PM}))?`

const HOURS = '(?:\\s*(?:o\'clock|час(?:а|ов)?))?'

/** Same letters and case, simpler punctuation. */
export const tidy = (text: string) => text.normalize('NFKC')
  .replace(/([ap])\.\s?m\b\.?/gi, '$1m')
  .replace(/[’`]/g, '\'')

export const normalise = (text: string) => tidy(text).toLowerCase().replace(/ё/g, 'е')

export function parseWhen(input: string, now: DateTime): When {
  const text = normalise(input)
  const offset = parseOffset(text, now)
  if (offset) return offset
  return { date: parseDate(text, now), ...parseTimes(text) }
}

/** "in two hours", "через 30 минут" */
function parseOffset(text: string, now: DateTime): When | undefined {
  if (rx('in half an hour|через полчаса').test(text)) return at(now.plus({ minutes: 30 }))
  const m = text.match(rx(`(?:in|через)\\s+(?:(${NUM})\\s+)?(hours?|minutes?|mins?|час(?:а|ов)?|минут[уы]?)`))
  if (!m) return
  const n = toNumber(m[1])
  return at(now.plus(/^(h|ч)/.test(m[2]!) ? { hours: n } : { minutes: n }))
}

const at = (d: DateTime): When => ({ date: d.startOf('day'), time: { hour: d.hour, minute: d.minute } })

function parseDate(text: string, now: DateTime): DateTime | undefined {
  const today = now.startOf('day')
  const iso = text.match(rx('(\\d{4})-(\\d{2})-(\\d{2})'))
  if (iso) {
    const d = today.set({ year: +iso[1]!, month: +iso[2]!, day: +iso[3]! })
    return d.isValid ? d : undefined
  }
  for (const [i, name] of MONTHS.entries()) {
    const m = text.match(rx(`(\\d{1,2})(?:st|nd|rd|th|-?го)?\\s+(?:of\\s+)?(?:${name})`))
      ?? text.match(rx(`(?:${name})\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?`))
    if (!m) continue
    const day = Number(m[1])
    let d = today.set({ month: i + 1, day: 1 })
    if (day < 1 || day > 31) return
    if (d.set({ day }) < today) d = d.plus({ years: 1 })
    return day <= d.daysInMonth! ? d.set({ day }) : undefined
  }
  if (rx('day after tomorrow|послезавтра').test(text)) return today.plus({ days: 2 })
  if (rx('tomorrow(?:\'s)?|завтра').test(text)) return today.plus({ days: 1 })
  if (rx('today(?:\'s)?|tonight|this (?:morning|afternoon|evening)|сегодня').test(text)) return today
  const span = text.match(rx(`(?:in|через)\\s+(?:(${NUM})\\s+)?(days?|weeks?|день|дн(?:я|ей)|недел[юиь])`))
  if (span) {
    const n = toNumber(span[1])
    return today.plus(/^(w|н)/.test(span[2]!) ? { weeks: n } : { days: n })
  }
  for (const [i, name] of WEEKDAYS.entries()) {
    if (!rx(name).test(text)) continue
    // "next Friday" is Friday of next week; plain "Friday" is the nearest one ahead.
    if (rx(`(?:next|следующ\\p{L}*)\\s+(?:${name})`).test(text)) return today.startOf('week').plus({ weeks: 1, days: i })
    return today.plus({ days: ((i + 1 - today.weekday + 6) % 7) + 1 })
  }
}

function parseTimes(text: string): Pick<When, 'time' | 'endTime'> {
  const range = text.match(new RegExp(`${L}(from\\s+|с\\s+|at\\s+|в\\s+)?${CLOCK}\\s*(?:to|until|till|-|–|до)\\s*${CLOCK}${R}`, 'u'))
  if (range) {
    const [, lead, h1, m1, p1, h2, m2, p2] = range
    if (lead || m1 || m2 || p1 || p2) {
      const end = clock(h2!, m2, p2, text)
      let start = clock(h1!, m1, p1 ?? p2, text)
      // "from 11 to 1 pm" starts in the morning.
      if (!p1 && start && end && minutes(start) >= minutes(end)) start = clock(h1!, m1, 'am', text)
      if (start) return { time: start, endTime: end && minutes(end) > minutes(start) ? end : undefined }
    }
  }
  const m = text.match(rx(`(\\d{1,2})[:.](\\d{2})${HOURS}\\s*(${AM}|${PM})`))
    ?? text.match(rx('(\\d{1,2}):(\\d{2})'))
    ?? text.match(rx(`(\\d{1,2})()${HOURS}\\s*(${AM}|${PM})`))
    ?? text.match(rx('(?:at|в|к)\\s+(\\d{1,2})(?!\\s*(?:st|nd|rd|th|minutes|people|\\.\\d))'))
    ?? text.match(rx('(\\d{1,2})\\s*(?:o\'clock|час(?:а|ов))'))
  if (m) return { time: clock(m[1]!, m[2], m[3], text) }
  const word = text.match(rx(`at\\s+(${Object.keys(NUMBERS).filter(k => /^[a-z]{2,}$/.test(k) && k !== 'an').join('|')})`))
  if (word) return { time: clock(String(NUMBERS[word[1]!]), undefined, undefined, text) }
  if (rx('noon|midday|полдень').test(text)) return { time: { hour: 12, minute: 0 } }
  if (rx('midnight|полночь').test(text)) return { time: { hour: 0, minute: 0 } }
  return {}
}

const minutes = (t: { hour: number, minute: number }) => t.hour * 60 + t.minute

function clock(h: string, m: string | undefined, period: string | undefined, text: string) {
  let hour = Number(h)
  const minute = Number(m || 0)
  if (hour > 23 || minute > 59) return
  if (period && new RegExp(`^(${PM})$`, 'u').test(period)) hour = hour < 12 ? hour + 12 : hour
  else if (period) hour = hour === 12 ? 0 : hour
  else if (hour >= 1 && hour < 12) {
    const morning = rx('morning|утром').test(text)
    const later = rx('afternoon|evening|night|tonight|вечером|днем').test(text)
    // Said without am/pm, "at 3" means the afternoon.
    if (later || (!morning && hour <= 6 && h.length === 1)) hour += 12
  }
  return { hour, minute }
}

export const mentionsRepeat = (text: string) =>
  rx('every|daily|weekly|monthly|кажд\\p{L}*|ежедневно|еженедельно').test(normalise(text))

/** "for 45 minutes", "на 2 часа" */
const DURATION = `(?:for|на)\\s+(?:(${NUM})\\s+)?(hours?|minutes?|mins?|час(?:а|ов)?|минут[уы]?)`

export function parseDuration(text: string): number | undefined {
  if (rx('for half an hour|на полчаса').test(normalise(text))) return 30
  const m = normalise(text).match(rx(DURATION))
  if (!m) return
  const total = toNumber(m[1]) * (/^(h|ч)/.test(m[2]!) ? 60 : 1)
  return total > 0 && total <= 24 * 60 ? total : undefined
}

const month = MONTHS.join('|')
const weekday = WEEKDAYS.join('|')
type Kind = 'date' | 'time' | 'part' | 'both' | 'length'
/** Every way of saying when, longest first, with what each one tells. */
const SPOKEN: [Kind, RegExp][] = ([
  ['length', 'for half an hour|на полчаса'],
  ['both', 'in half an hour|через полчаса'],
  ['length', DURATION],
  ['both', `(?:in|через)\\s+(?:(?:${NUM})\\s+)?(?:hours?|minutes?|mins?|час(?:а|ов)?|минут[уы]?)`],
  ['date', `(?:in|через)\\s+(?:(?:${NUM})\\s+)?(?:days?|weeks?|день|дн(?:я|ей)|недел[юиь])`],
  ['date', `(?:on\\s+)?(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th|-?го)?\\s+(?:of\\s+)?(?:${month})(?:\\s+\\d{4})?`],
  ['date', `(?:on\\s+)?(?:${month})\\s+(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?`],
  ['date', '(?:on\\s+)?\\d{4}-\\d{2}-\\d{2}'],
  ['date', '(?:the\\s+)?day after tomorrow|послезавтра|tomorrow(?:\\s+(?:morning|afternoon|evening|night))?|завтра|today|tonight|сегодня'],
  ['date', `(?:(?:on|в|во)\\s+)?(?:(?:next|this|следующ\\p{L}*|эт[уо]т?)\\s+)?(?:${weekday})(?:\\s+(?:morning|afternoon|evening|night))?`],
  ['time', `(?:(?:from|с|at|в)\\s+)?${CLOCK}\\s*(?:to|until|till|-|–|до)\\s*${CLOCK}`],
  ['time', `(?:(?:at|в|к)\\s+)?\\d{1,2}(?:[:.]\\d{2})?${HOURS}\\s*(?:${AM}|${PM})`],
  ['time', '(?:(?:at|в|к)\\s+)?\\d{1,2}:\\d{2}'],
  ['time', `(?:at|в|к)\\s+\\d{1,2}${HOURS}`],
  ['time', `\\d{1,2}\\s*(?:o'clock|час(?:а|ов))`],
  ['time', `at\\s+(?:${Object.keys(NUMBERS).filter(k => /^[a-z]{2,}$/.test(k) && k !== 'an').join('|')})(?:\\s+o'clock)?`],
  ['time', '(?:at\\s+)?(?:noon|midday|midnight)|в\\s+(?:полдень|полночь)'],
  ['part', '(?:in the|this)\\s+(?:morning|afternoon|evening)|утром|дн[её]м|вечером|в обед'],
] as [Kind, string][]).map(([kind, body]) => [kind, new RegExp(`${L}(?:${body})${R}`, 'giu')])

export interface Span { kind: Exclude<Kind, 'length'>, start: number, end: number }

/** Where in the text the dates and times are, in order. */
export function findSpans(text: string): Span[] {
  let rest = text
  const spans: Span[] = []
  for (const [kind, pattern] of SPOKEN) {
    rest = rest.replace(pattern, (match: string, ...args: unknown[]) => {
      const start = args.find(a => typeof a === 'number') as number
      if (kind !== 'length') spans.push({ kind, start, end: start + match.length })
      return '\u0001'.repeat(match.length)
    })
  }
  return spans.sort((a, b) => a.start - b.start)
}

/** A rough hour for "вечером" and the like; the note then asks to be checked. */
export function parsePart(input: string): When['time'] {
  const text = normalise(input)
  if (rx('утром|morning').test(text)) return { hour: 9, minute: 0 }
  if (rx('в обед|at lunch').test(text)) return { hour: 13, minute: 0 }
  if (rx('днем|afternoon').test(text)) return { hour: 14, minute: 0 }
  if (rx('вечером|evening|tonight').test(text)) return { hour: 19, minute: 0 }
}

/** The note without the words that say when. */
export const removeWhen = (text: string) => SPOKEN.reduce((t, [, pattern]) => t.replace(pattern, ' '), tidy(text))
