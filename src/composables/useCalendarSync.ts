import { onScopeDispose, readonly, ref, shallowRef } from 'vue'
import type { Note } from '../lib/notes'

export type SyncState = 'saving' | 'saved' | 'failed' | 'changed'

const KEY = 'helper-key'
const OUTBOX = 'helper-outbox'

/** The private link carries the key after "#", which browsers never send to a server. */
function readKey() {
  const key = new URLSearchParams(location.hash.slice(1)).get('key')
  if (key) {
    localStorage.setItem(KEY, key)
    history.replaceState(null, '', location.pathname + location.search)
  }
  return key ?? localStorage.getItem(KEY)
}

function readOutbox(): Note[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(OUTBOX) ?? '[]')
    return Array.isArray(list) ? list : []
  }
  catch {
    return []
  }
}

/** Saves notes to iCloud. Unsent ones wait on the device and go out when the page opens or is online again. */
export function useCalendarSync() {
  const key = readKey()
  const connected = Boolean(key)
  const states = ref<Record<string, SyncState>>({})
  const error = shallowRef('')
  const waiting = shallowRef(connected ? readOutbox().length : 0)

  function writeOutbox(update: (list: Note[]) => Note[]) {
    const list = update(readOutbox())
    localStorage.setItem(OUTBOX, JSON.stringify(list))
    waiting.value = list.length
  }

  async function call(method: string, path: string, body?: unknown) {
    let res: Response
    try {
      res = await fetch(`./api/${path}`, {
        method,
        headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      })
    }
    catch {
      throw new Error('No connection. The note is kept here and will be sent when you\'re back online.')
    }
    if (res.ok) return
    const reply = await res.json().catch(() => undefined) as { message?: string } | undefined
    throw new Error(reply?.message ?? 'The calendar could not be reached.')
  }

  async function save(note: Note) {
    const snapshot = JSON.stringify(note)
    states.value[note.id] = 'saving'
    writeOutbox(list => [...list.filter(n => n.id !== note.id), note])
    try {
      await call('PUT', 'notes', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone, note })
      // Edited while it was being sent? Then the newer version still has to go.
      writeOutbox(list => list.filter(n => n.id !== note.id || JSON.stringify(n) !== snapshot))
      if (states.value[note.id] === 'saving') states.value[note.id] = 'saved'
      return true
    }
    catch (e) {
      states.value[note.id] = 'failed'
      error.value = (e as Error).message
      return false
    }
  }

  async function saveAll(notes: Note[]) {
    error.value = ''
    await Promise.all(notes.map(save))
  }

  /** True when the event is gone from the calendar too. */
  async function remove(id: string) {
    error.value = ''
    const sent = id in states.value
    if (sent) {
      try {
        await call('DELETE', `notes/${id}`)
      }
      catch (e) {
        error.value = (e as Error).message.replace(/ The note is kept.*/, ' The event was not removed.')
        return false
      }
    }
    writeOutbox(list => list.filter(n => n.id !== id))
    delete states.value[id]
    return true
  }

  const markChanged = (id: string) => { if (id in states.value) states.value[id] = 'changed' }

  async function flush() {
    if (connected && navigator.onLine) await saveAll(readOutbox().filter(n => states.value[n.id] !== 'saving' && states.value[n.id] !== 'changed'))
  }
  void flush()
  addEventListener('online', flush)
  onScopeDispose(() => removeEventListener('online', flush))

  return { connected, states: readonly(states), error, waiting: readonly(waiting), saveAll, remove, markChanged }
}
