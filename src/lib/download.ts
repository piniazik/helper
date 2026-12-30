import { isIos } from './device'
import { buildIcs } from './ics'
import type { Note } from './notes'

/** Without a connected calendar: iPhones open the file in Calendar, computers download it. */
export function openInCalendar(notes: Note[]) {
  const url = URL.createObjectURL(new Blob([buildIcs(notes)], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  if (!isIos) link.download = 'note.ics'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
