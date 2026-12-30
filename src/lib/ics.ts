import { DateTime } from 'luxon'
import type { Note } from './notes'

export type EventNote = Omit<Note, 'hint'>

const escape = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

/** The format allows 75 bytes a line; longer ones continue after a space. */
function fold(line: string) {
  const encoder = new TextEncoder()
  let out = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > 73) {
      out += '\r\n '
      size = 1
    }
    out += char
    size += bytes
  }
  return out
}

/**
 * One day and one hour before. All-day notes start at midnight, so theirs come
 * at 9:00 the day before and 9:00 that morning instead of in the night.
 */
const alert = (trigger: string) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', `TRIGGER:${trigger}`, 'END:VALARM']

const utc = (d: DateTime) => d.toUTC().toFormat('yyyyMMdd\'T\'HHmmss\'Z\'')

export function buildIcs(notes: EventNote[], now = DateTime.now()): string {
  const events = notes.flatMap((note) => {
    const start = DateTime.fromISO(note.time ? `${note.date}T${note.time}` : note.date, { zone: now.zone })
    return [
      'BEGIN:VEVENT',
      `UID:${note.id}@helper`,
      `DTSTAMP:${utc(now)}`,
      ...(note.time
        ? [`DTSTART:${utc(start)}`, `DTEND:${utc(start.plus({ minutes: note.minutes }))}`]
        : [`DTSTART;VALUE=DATE:${start.toFormat('yyyyMMdd')}`, `DTEND;VALUE=DATE:${start.plus({ days: 1 }).toFormat('yyyyMMdd')}`]),
      `SUMMARY:${escape(note.title.trim())}`,
      ...(note.time ? ['-P1D', '-PT1H'] : ['-PT15H', 'PT9H']).flatMap(alert),
      'END:VEVENT',
    ]
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//helper//voice notes//EN', ...events, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}
