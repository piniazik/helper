import { DateTime, IANAZone } from 'luxon'
import { buildIcs, type EventNote } from '../src/lib/ics'
import { MAX_AUDIO, transcribe, type Ai } from './transcribe'
import { CalDavError, checkCalendar, deleteEvent, putEvent } from './caldav'

export interface Env {
  AI: Ai
  ASSETS: { fetch(request: Request): Promise<Response> }
  ICLOUD_USERNAME: string
  ICLOUD_APP_PASSWORD: string
  CALENDAR_URL: string
  ACCESS_KEY: string
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** Comparing hashes takes the same time however much of the key is right. */
async function allowed(request: Request, key: string) {
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [a, b] = await Promise.all([hash(given), hash(key)])
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]!), 0) === 0
}

function readNote(input: unknown): EventNote | undefined {
  const n = input as EventNote
  if (typeof n !== 'object' || n === null) return
  const ok = typeof n.id === 'string' && ID.test(n.id)
    && typeof n.title === 'string' && n.title.trim() !== '' && n.title.length <= 300
    && typeof n.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(n.date) && DateTime.fromISO(n.date).isValid
    && typeof n.time === 'string' && /^(([01]\d|2[0-3]):[0-5]\d)?$/.test(n.time)
    && Number.isInteger(n.minutes) && n.minutes > 0 && n.minutes <= 1440
  // Control characters could break out of the calendar file format.
  return ok ? { id: n.id, title: n.title.replace(/\p{Cc}+/gu, ' '), date: n.date, time: n.time, minutes: n.minutes } : undefined
}

async function api(request: Request, env: Env, path: string): Promise<Response> {
  if (!env.ACCESS_KEY || !env.ICLOUD_USERNAME || !env.ICLOUD_APP_PASSWORD || !env.CALENDAR_URL) return json({ message: 'The calendar is not set up yet.' }, 503)
  if (!await allowed(request, env.ACCESS_KEY)) return json({ message: 'This device is not connected. Open your private link again.' }, 401)
  const account = { username: env.ICLOUD_USERNAME, password: env.ICLOUD_APP_PASSWORD }

  if (path === '/api/status' && request.method === 'GET') {
    await checkCalendar(account, env.CALENDAR_URL)
    return json({ ok: true })
  }
  if (path === '/api/transcribe' && request.method === 'POST') {
    const audio = await request.arrayBuffer()
    if (audio.byteLength < 1000 || audio.byteLength > MAX_AUDIO) return json({ message: 'That recording is empty or too long.' }, 400)
    try {
      return json({ text: await transcribe(env.AI, audio, new URL(request.url).searchParams.get('lang') ?? 'ru') })
    }
    catch (e) {
      const reason = e instanceof Error ? e.message : String(e)
      console.error('Transcription failed', reason.slice(0, 300))
      const used = /neurons|3036|4006|limit/i.test(reason)
      return json({ message: used ? 'Today\'s free speech recognition is used up. It resets at midnight UTC. You can type the note instead.' : 'The recording could not be recognised. Try again.' }, used ? 429 : 502)
    }
  }
  if (path === '/api/notes' && request.method === 'PUT') {
    const body = await request.json().catch(() => undefined) as { zone?: unknown, note?: unknown } | undefined
    const note = readNote(body?.note)
    const zone = body?.zone
    if (!note || typeof zone !== 'string' || !IANAZone.isValidZone(zone)) return json({ message: 'That note has a missing or wrong field.' }, 400)
    await putEvent(account, env.CALENDAR_URL, note.id, buildIcs([note], DateTime.now().setZone(zone) as DateTime<true>))
    return json({ ok: true })
  }
  const id = path.match(/^\/api\/notes\/([^/]+)$/)?.[1]
  if (id && ID.test(id) && request.method === 'DELETE') {
    await deleteEvent(account, env.CALENDAR_URL, id)
    return json({ ok: true })
  }
  return json({ message: 'Not found.' }, 404)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    try {
      return await api(request, env, pathname)
    }
    catch (e) {
      const status = e instanceof CalDavError ? e.status : 0
      console.error('Calendar request failed', status || e)
      if (status === 401 || status === 403) return json({ message: 'iCloud refused the password. Create a new app-specific password and run the setup again.' }, 502)
      return json({ message: `iCloud didn't accept the note${status ? ` (${status})` : ''}. It will be tried again.` }, 502)
    }
  },
}
