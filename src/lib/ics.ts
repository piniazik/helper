import { DateTime } from 'luxon'
import type { Note } from './notes'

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

const utc = (d: DateTime) => d.toUTC().toFormat('yyyyMMdd\'T\'HHmmss\'Z\'')

export function buildIcs(notes: Note[], now = DateTime.now()): string {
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
      'END:VEVENT',
    ]
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//helper//voice notes//EN', 'METHOD:PUBLISH', ...events, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}

/** iPhone and iPad open the file in Calendar; computers download it. */
export function openInCalendar(notes: Note[]) {
  const url = URL.createObjectURL(new Blob([buildIcs(notes)], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)
  if (!ios) link.download = 'note.ics'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
