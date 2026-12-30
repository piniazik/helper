import { onScopeDispose, readonly, ref, shallowRef } from 'vue'
import type { Note } from '../lib/notes'

export type SyncState = 'saving' | 'saved' | 'failed' | 'changed'

const KEY = 'helper-key'
const OUTBOX = 'helper-outbox'

/** The private link carries the key after "#", which browsers never send to a server. */
function takeKeyFromAddress() {
  const key = new URLSearchParams(location.hash.slice(1)).get('key')
  if (key) history.replaceState(null, '', location.pathname + location.search)
  return key
}

class NotConnected extends Error {}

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
  let key = takeKeyFromAddress() ?? localStorage.getItem(KEY)
  if (key) localStorage.setItem(KEY, key)
  const connected = shallowRef(Boolean(key))
  const connecting = shallowRef(false)
  const states = ref<Record<string, SyncState>>({})
  const error = shallowRef('')
  const waiting = shallowRef(readOutbox().length)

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
    // Without the calendar service (the GitHub copy) the reply is a web page, not JSON.
    const isApi = res.headers.get('Content-Type')?.includes('application/json')
    if (res.ok && isApi) return
    if (!isApi) throw new NotConnected('This copy of the page can\'t save to a calendar. Paste your full private link.')
    if (res.status === 401) {
      connected.value = false
      throw new NotConnected('This link is no longer valid. Run new-key.cmd on your PC and paste the new link.')
    }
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

  /** Accepts the whole private link, or just the key. */
  async function connect(input: string) {
    error.value = ''
    const text = input.trim()
    const url = URL.canParse(text) ? new URL(text) : undefined
    const candidate = url ? new URLSearchParams(url.hash.slice(1)).get('key') : text.replace(/^#?key=/, '')
    if (!candidate || !/^[\w-]{20,}$/.test(candidate)) {
      error.value = 'That link has no key. It must end with #key= and a long code.'
      return false
    }
    if (url && url.origin !== location.origin) {
      if (url.protocol === 'https:' && url.hostname.endsWith('.workers.dev')) location.assign(url)
      else error.value = 'That link is for a different site.'
      return false
    }
    const previous = key
    key = candidate
    connecting.value = true
    try {
      await call('GET', 'status')
      localStorage.setItem(KEY, candidate)
      connected.value = true
      void flush()
      return true
    }
    catch (e) {
      key = previous
      error.value = e instanceof NotConnected ? e.message : (e as Error).message.replace(/ The note is kept.*/, ' Try again.')
      return false
    }
    finally {
      connecting.value = false
    }
  }

  /** The private link was opened while the page was already open. */
  async function onHashChange() {
    const found = takeKeyFromAddress()
    if (found) await connect(found)
  }

  async function flush() {
    if (connected.value && navigator.onLine) await saveAll(readOutbox().filter(n => states.value[n.id] !== 'saving' && states.value[n.id] !== 'changed'))
  }
  if (connected.value) {
    call('GET', 'status').then(flush, (e) => { if (e instanceof NotConnected) connected.value = false })
  }
  addEventListener('online', flush)
  addEventListener('hashchange', onHashChange)
  onScopeDispose(() => {
    removeEventListener('online', flush)
    removeEventListener('hashchange', onHashChange)
  })

  return { connected: readonly(connected), connecting: readonly(connecting), connect, states: readonly(states), error, waiting: readonly(waiting), saveAll, remove, markChanged }
}
