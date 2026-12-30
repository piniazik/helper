/** Rewrites spoken numbers as digits, but only inside dates and times: "два билета в восемь утра" -> "два билета в 8 утра". */
const L = '(?<![\\p{L}\\d])'
const R = '(?![\\p{L}\\d])'

// Index = hour. Cardinal in the forms used after "в", "к", "с", "до".
const HOURS = [
  'ноль|нуля', 'один|одного', 'два|двух|двум', 'три|тр[её]х|тр[её]м', 'четыре|четыр[её]х|четыр[её]м', 'пять|пяти', 'шесть|шести', 'семь|семи', 'восемь|восьми', 'девять|девяти',
  'десять|десяти', 'одиннадцать|одиннадцати', 'двенадцать|двенадцати', 'тринадцать|тринадцати', 'четырнадцать|четырнадцати', 'пятнадцать|пятнадцати', 'шестнадцать|шестнадцати',
  'семнадцать|семнадцати', 'восемнадцать|восемнадцати', 'девятнадцать|девятнадцати', 'двадцать|двадцати', 'двадцать один|двадцати одного', 'двадцать два|двадцати двух', 'двадцать три|двадцати тр[её]х',
]
const ORDINALS = [
  '', 'перв', 'втор', 'треть', 'четв[её]рт', 'пят', 'шест', 'седьм', 'восьм', 'девят', 'десят', 'одиннадцат', 'двенадцат', 'тринадцат', 'четырнадцат', 'пятнадцат',
  'шестнадцат', 'семнадцат', 'восемнадцат', 'девятнадцат', 'двадцат', 'двадцать перв', 'двадцать втор', 'двадцать треть', 'двадцать четв[её]рт', 'двадцать пят',
  'двадцать шест', 'двадцать седьм', 'двадцать восьм', 'двадцать девят', 'тридцат', 'тридцать перв',
]
const MINUTES: Record<string, number> = {
  'пять|пяти': 5, 'десять|десяти': 10, 'пятнадцать|пятнадцати|четверть|четверти': 15, 'двадцать|двадцати': 20, 'двадцать пять|двадцати пяти': 25, 'тридцать': 30,
  'тридцать пять': 35, 'сорок': 40, 'сорок пять': 45, 'пятьдесят': 50, 'пятьдесят пять': 55,
}
const EN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const EN_MINUTES: Record<string, number> = { 'fifteen': 15, 'twenty': 20, 'thirty': 30, 'forty five': 45, 'forty-five': 45, 'forty': 40, 'fifty': 50, 'ten': 10 }

const alternatives = (list: string[]) => list.filter(Boolean).flatMap(s => s.split('|')).sort((a, b) => b.length - a.length).join('|')
const find = (list: string[], word: string) => list.findIndex(s => s !== '' && new RegExp(`^(?:${s})$`, 'iu').test(word))
const re = (body: string) => new RegExp(L + body + R, 'giu')
const two = (n: number) => String(n).padStart(2, '0')

const HOUR = `(${alternatives(HOURS)}|\\d{1,2})`
const MIN_KEYS = Object.keys(MINUTES)
const MINUTE = `(${alternatives(MIN_KEYS)}|[0-5]?\\d)`
const hour = (w: string) => /^\d/.test(w) ? Number(w) : find(HOURS, w)
const minute = (w: string) => /^\d/.test(w) ? Number(w) : MINUTES[MIN_KEYS[find(MIN_KEYS, w)]!]!
const ordinalForms = (s: string) => `(?:${s})(?:ого|его|ое|ье|ьего)`
const ORDINAL = `(${ORDINALS.filter(Boolean).sort((a, b) => b.length - a.length).map(ordinalForms).join('|')})`
const ordinal = (w: string) => ORDINALS.findIndex(s => s !== '' && new RegExp(`^${ordinalForms(s)}$`, 'iu').test(w))
const MONTH = '(январ|феврал|март|апрел|ма[яй]|июн|июл|август|сентябр|октябр|ноябр|декабр)'
const PART = '(утра|дня|вечера|ночи)'
const before = (h: number) => h === 1 ? 12 : h - 1

export function spokenToDigits(text: string): string {
  return text
    // 8.00, 8-00 -> 8:00
    .replace(new RegExp(`${L}(в|к|с|до|at|from|to)\\s+(\\d{1,2})[.-]([0-5]\\d)${R}`, 'giu'), '$1 $2:$3')
    // восьмого января -> 8 января
    .replace(new RegExp(`${L}${ORDINAL}\\s+(?=${MONTH})`, 'giu'), (_, o: string) => `${ordinal(o)} `)
    // в половине третьего, полтретьего -> в 2:30
    .replace(re(`(?:в\\s+)?(?:половин[еу]\\s+|пол[-\\s]?)${ORDINAL}(?:\\s+${PART})?`), (all, o: string, p?: string) => ordinal(o) <= 12 ? `в ${before(ordinal(o))}:30${p ? ` ${p}` : ''}` : all)
    // без пятнадцати три -> в 2:45
    .replace(re(`(?:в\\s+)?без\\s+${MINUTE}(?:\\s+минут)?\\s+(час|${alternatives(HOURS)}|\\d{1,2})(?:\\s+${PART})?`), (all, m: string, h: string, p?: string) => {
      const n = /^час$/i.test(h) ? 1 : hour(h)
      return n >= 1 && n <= 24 ? `в ${before(n)}:${two(60 - minute(m))}${p ? ` ${p}` : ''}` : all
    })
    // четверть третьего, десять минут третьего -> в 2:15
    .replace(re(`(?:в\\s+)?(?:(четверть)|${MINUTE}\\s+минут)\\s+${ORDINAL}`), (all, q: string | undefined, m: string | undefined, o: string) => ordinal(o) <= 12 ? `в ${before(ordinal(o))}:${two(q ? 15 : minute(m!))}` : all)
    // в час дня -> в 1 час дня
    .replace(new RegExp(`${L}(в|к|до)\\s+час(?:у|а)?${R}(?!\\s+пик)`, 'giu'), '$1 1 час')
    // в семь часов сорок пять минут, в девятнадцать тридцать -> 7:45, 19:30
    .replace(new RegExp(`${L}(в|к|с|до)\\s+${HOUR}(?:\\s+час(?:а|ов)?\\s+${MINUTE}(?:\\s+минут[ыу]?)?|\\s+(${alternatives(MIN_KEYS)}))${R}`, 'giu'), (all, w: string, h: string, m1?: string, m2?: string) =>
      hour(h) <= 23 ? `${w} ${hour(h)}:${two(minute(m1 ?? m2!))}` : all)
    // в восемь -> в 8
    .replace(new RegExp(`${L}(в|к|с|до)\\s+(${alternatives(HOURS)})${R}(?!\\s+(?:раз|мест|дом|квартир|магазин|этап))`, 'giu'), (_, w: string, h: string) => `${w} ${hour(h)}`)
    // восемь утра -> 8 утра, через два часа -> через 2 часа
    .replace(new RegExp(`${L}(${alternatives(HOURS)})(?=\\s+(?:утра|вечера|ночи|час(?:а|ов)?${R}))`, 'giu'), (_, h: string) => String(hour(h)))
    // half past two, quarter to three
    .replace(re(`(?:at\\s+)?(half|quarter)\\s+(past|to)\\s+(${alternatives(EN)}|\\d{1,2})`), (_, q: string, side: string, h: string) => {
      const n = /^\d/.test(h) ? Number(h) : find(EN, h)
      const past = /past/i.test(side)
      return `at ${past ? n : before(n)}:${/half/i.test(q) ? 30 : past ? 15 : 45}`
    })
    // at ten thirty, two pm
    .replace(re(`(at|from|to)\\s+(${alternatives(EN)})\\s+(${alternatives(Object.keys(EN_MINUTES))})`), (_, w: string, h: string, m: string) => `${w} ${find(EN, h)}:${two(EN_MINUTES[m.toLowerCase()]!)}`)
    .replace(new RegExp(`${L}(${alternatives(EN)})(?=\\s*(?:a\\.?m|p\\.?m|o'clock))`, 'giu'), (_, h: string) => String(find(EN, h)))
}

/** Phones sometimes deliver the same words twice in a row. */
export function dropRepeats(text: string): string {
  let out = text
  for (let previous = ''; previous !== out;) {
    previous = out
    out = out.replace(/(?<!\S)(\S+(?:\s+\S+)+?)[\s,.;]+\1(?!\S)/giu, '$1')
  }
  return out
}
