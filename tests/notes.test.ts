import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { buildIcs } from '../src/lib/ics'
import { needsTime, parseNotes, parseTimeAnswer } from '../src/lib/notes'

// A Wednesday.
const now = DateTime.fromISO('2026-12-30T18:30', { zone: 'Europe/Warsaw' }) as DateTime<true>
const parse = (text: string) => parseNotes(text, now).map(n => [n.title, n.date, n.time, n.minutes])

describe('one note', () => {
  it.each([
    ['Dentist on Friday at 3', 'Dentist', '2027-01-01', '15:00', 60],
    ['Remind me to call Anna tomorrow at 3 p.m.', 'Call Anna', '2026-12-31', '15:00', 60],
    ['Tomorrow at 9:30 a.m. meeting with Bob', 'Meeting with Bob', '2026-12-31', '09:30', 60],
    ['Dinner tonight at 8', 'Dinner', '2026-12-30', '20:00', 60],
    ['Gym next Monday from 6 to 7:30 pm', 'Gym', '2027-01-04', '18:00', 90],
    ['Workshop on Monday from 11 to 1 pm', 'Workshop', '2027-01-04', '11:00', 120],
    ['Project review on January 15th at 10:00 for 2 hours', 'Project review', '2027-01-15', '10:00', 120],
    ['Pay rent on the 1st of February', 'Pay rent', '2027-02-01', '', 60],
    ['Take the cake out in 20 minutes', 'Take the cake out', '2026-12-30', '18:50', 60],
    ['Lunch at noon', 'Lunch', '2026-12-31', '12:00', 60],
    ['Buy milk and eggs tomorrow', 'Buy milk and eggs', '2026-12-31', '', 60],
    ['Call mom at seven tomorrow evening', 'Call mom', '2026-12-31', '19:00', 60],
    ['Yoga Friday morning at 6', 'Yoga', '2027-01-01', '06:00', 60],
    ['On January 8th at 8:00 AM pick up a document', 'Pick up a document', '2027-01-08', '08:00', 60],
    ['8 января в 8 утра забрать документ', 'Забрать документ', '2027-01-08', '08:00', 60],
    ['8 января в 8:00 забрать документы', 'Забрать документы', '2027-01-08', '08:00', 60],
    ['Next Friday at 5 drinks', 'Drinks', '2027-01-08', '17:00', 60],
    ['Встреча с Анной завтра в 15:00', 'Встреча с Анной', '2026-12-31', '15:00', 60],
    ['Напомни мне позвонить маме в пятницу в 7 вечера', 'Позвонить маме', '2027-01-01', '19:00', 60],
    ['Ужин завтра в 8 часов вечера', 'Ужин', '2026-12-31', '20:00', 60],
    ['Врач 15 января в 10 утра', 'Врач', '2027-01-15', '10:00', 60],
    ['Через 2 часа забрать посылку', 'Забрать посылку', '2026-12-30', '20:30', 60],
    ['Послезавтра купить билеты', 'Купить билеты', '2027-01-01', '', 60],
    ['Тренировка в понедельник с 18 до 19:30', 'Тренировка', '2027-01-04', '18:00', 90],
  ])('%s', (text, ...expected) => expect(parse(text)).toEqual([expected]))
})

describe('several notes', () => {
  it('splits sentences', () => expect(parse('Dentist on Friday at 3 p.m. Call Anna tomorrow at 10.')).toEqual([
    ['Dentist', '2027-01-01', '15:00', 60], ['Call Anna', '2026-12-31', '10:00', 60],
  ]))
  it('splits on "and" when both parts have a time, and keeps the day', () => expect(parse('Tomorrow gym at 8 am and lunch with Kate at 1')).toEqual([
    ['Gym', '2026-12-31', '08:00', 60], ['Lunch with Kate', '2026-12-31', '13:00', 60],
  ]))
  it('splits Russian without punctuation', () => expect(parse('завтра в 9 утра тренировка и в пятницу в 12:00 обед с Катей')).toEqual([
    ['Тренировка', '2026-12-31', '09:00', 60], ['Обед с Катей', '2027-01-01', '12:00', 60],
  ]))
  it('joins a time said as its own sentence', () => expect(parse('Call Anna. Tomorrow at 3.')).toEqual([['Call Anna', '2026-12-31', '15:00', 60]]))
})

describe('natural Russian', () => {
  const T = '2026-12-31'
  it.each<[string, string[][]]>([
    ['завтра в восемь утра забрать документы', [['Забрать документы', T, '08:00']]],
    ['восьмого января в восемь утра забрать документ', [['Забрать документ', '2027-01-08', '08:00']]],
    ['двадцать третьего февраля в девятнадцать тридцать ужин', [['Ужин', '2027-02-23', '19:30']]],
    ['в пятницу в половине третьего врач', [['Врач', '2027-01-01', '14:30']]],
    ['завтра без пятнадцати три встреча', [['Встреча', T, '14:45']]],
    ['встреча во вторник в час дня', [['Встреча', '2027-01-05', '13:00']]],
    ['в среду в два часа дня маникюр', [['Маникюр', '2027-01-06', '14:00']]],
    ['поезд 3 января в 7 часов 45 минут', [['Поезд', '2027-01-03', '07:45']]],
    ['завтра в 15.30 созвон', [['Созвон', T, '15:30']]],
    ['в субботу с двух до четырёх уборка', [['Уборка', '2027-01-02', '14:00']]],
    ['завтра в 10 позвонить маме в 12 забрать посылку в 15 встреча с Олегом', [['Позвонить маме', T, '10:00'], ['Забрать посылку', T, '12:00'], ['Встреча с Олегом', T, '15:00']]],
    ['завтра в 10 утра позвонить маме в пятницу в 3 часа врач', [['Позвонить маме', T, '10:00'], ['Врач', '2027-01-01', '15:00']]],
    ['позвонить маме завтра в 10 купить хлеб в 12', [['Позвонить маме', T, '10:00'], ['Купить хлеб', T, '12:00']]],
    ['завтра купить хлеб в 10 позвонить маме в 12', [['Купить хлеб', T, '10:00'], ['Позвонить маме', T, '12:00']]],
    ['врач в пятницу в 3 стоматолог в субботу в 11', [['Врач', '2027-01-01', '15:00'], ['Стоматолог', '2027-01-02', '11:00']]],
    ['завтра позвонить маме в 10', [['Позвонить маме', T, '10:00']]],
    ['завтра надо купить молоко хлеб и в 6 вечера забрать ребёнка', [['Купить молоко хлеб', T, ''], ['Забрать ребёнка', T, '18:00']]],
    ['Завтра в 10 утра. Позвонить маме.', [['Позвонить маме', T, '10:00']]],
    ['Завтра, в 10 утра, встреча с Иваном, в 2 часа дня обед с Катей.', [['Встреча с Иваном', T, '10:00'], ['Обед с Катей', T, '14:00']]],
    ['напомни мне завтра вечером позвонить брату', [['Позвонить брату', T, '19:00']]],
    ['купить два билета на пятницу', [['Купить два билета', '2027-01-01', '']]],
    ['позвонить в 5 в банк', [['Позвонить в банк', T, '17:00']]],
  ])('%s', (text, expected) => expect(parse(text).map(n => n.slice(0, 3))).toEqual(expected))
})

describe('time is never silently missing', () => {
  it.each<[string, boolean]>([['купить молоко завтра', true], ['купить молоко завтра в 5', false], ['завтра отпуск весь день', false]])('%s', (text, missing) =>
    expect(needsTime(parseNotes(text, now)[0]!)).toBe(missing))
  it.each<[string, string | undefined]>([
    ['В три часа.', '15:00'], ['три часа дня', '15:00'], ['Пятнадцать тридцать', '15:30'], ['15:30', '15:30'], ['десять', '10:00'], ['Десять утра', '10:00'], ['в половине шестого', '17:30'],
    ['пять вечера', '17:00'], ['восемь', '08:00'], ['к девяти утра', '09:00'], ['18', '18:00'], ['at 3 pm', '15:00'], ['ten thirty', '10:30'], ['вечером', '19:00'], ['не знаю', undefined],
  ])('answer "%s"', (text, time) => expect(parseTimeAnswer(text, now)).toBe(time))
})

describe('repeated words', () => {
  it.each([
    ['позвонить Анне завтра в 10 утра позвонить Анне завтра в 10 утра', 'Позвонить Анне', '10:00'],
    ['Врач завтра Врач завтра в 3 часа', 'Врач', '15:00'],
    ['Врач завтра в 3. Врач завтра в 3.', 'Врач', '15:00'],
  ])('%s', (text, title, time) => expect(parse(text)).toEqual([[title, '2026-12-31', time, 60]]))
})

describe('spoken English', () => {
  it.each<[string, string[][]]>([
    ['Tomorrow at ten call mom at two pm dentist', [['Call mom', '2026-12-31', '10:00'], ['Dentist', '2026-12-31', '14:00']]],
    ['meeting on Friday at half past two', [['Meeting', '2027-01-01', '14:30']]],
    ['lunch tomorrow at twelve thirty', [['Lunch', '2026-12-31', '12:30']]],
  ])('%s', (text, expected) => expect(parse(text).map(n => n.slice(0, 3))).toEqual(expected))
})

describe('hints', () => {
  it.each([['Buy milk', /No day/], ['Gym every Monday at 7 pm', /once/], ['Lunch today at 1 pm', /passed/], ['Dentist on Friday at 3', /^$/]])('%s', (text, hint) =>
    expect(parseNotes(text, now)[0]!.hint).toMatch(hint))
  it('finds nothing in silence', () => expect(parse(' ... ')).toEqual([]))
})

describe('calendar file', () => {
  it('writes the right moment', () => {
    const ics = buildIcs(parseNotes('Dentist on Friday at 3', now), now)
    expect(ics).toContain('DTSTART:20270101T140000Z\r\nDTEND:20270101T150000Z\r\nSUMMARY:Dentist\r\n')
  })
  it('adds alerts one day and one hour before', () => {
    const ics = buildIcs(parseNotes('Dentist on Friday at 3', now), now)
    expect(ics.match(/^TRIGGER:.*$/gm)).toEqual(['TRIGGER:-P1D', 'TRIGGER:-PT1H'])
    expect(ics.indexOf('END:VALARM')).toBeLessThan(ics.indexOf('END:VEVENT'))
  })
  it('keeps alerts for all-day notes out of the night', () => {
    expect(buildIcs(parseNotes('Pay rent tomorrow', now), now).match(/^TRIGGER:.*$/gm)).toEqual(['TRIGGER:-PT15H', 'TRIGGER:PT9H'])
  })
  it('writes all-day notes as a date', () => {
    expect(buildIcs(parseNotes('Pay rent tomorrow', now), now)).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101')
  })
  it('escapes and folds long titles', () => {
    const [note] = parseNotes('Buy milk tomorrow', now)
    const title = `Купить; хлеб, молоко ${'очень '.repeat(20)}`.trim()
    const ics = buildIcs([{ ...note!, title }], now)
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(ics.replace(/\r\n /g, '')).toContain(`SUMMARY:${title.replace(/[;,]/g, '\\$&')}`)
  })
})
