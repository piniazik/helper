import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { buildIcs } from '../src/lib/ics'
import { parseNotes } from '../src/lib/notes'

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
