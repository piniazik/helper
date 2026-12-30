import { afterEach, describe, expect, it, vi } from 'vitest'
import { icloudUrl, listCalendars } from '../worker/caldav'
import { cleanTranscript } from '../worker/transcribe'
import worker, { type Env } from '../worker/index'

const ai = vi.fn(async (_model: string, _input: Record<string, unknown>): Promise<unknown> => ({ text: 'Завтра в 10:00 врач.' }))
const env: Env = {
  AI: { run: ai },
  ASSETS: { fetch: async () => new Response('page') },
  ICLOUD_USERNAME: 'me@example.com', ICLOUD_APP_PASSWORD: 'aaaa-bbbb', ACCESS_KEY: 'secret-key',
  CALENDAR_URL: 'https://p1-caldav.icloud.com/1/calendars/home/',
}
const note = { id: '1f371bbc-a619-47a7-8dac-6c3c49fb625d', title: 'Врач', date: '2027-01-01', time: '15:00', minutes: 60 }
const call = (method: string, path: string, body?: unknown, key = 'secret-key') => worker.fetch(new Request(`https://x.dev${path}`, {
  method, headers: { Authorization: `Bearer ${key}` }, body: body === undefined ? undefined : JSON.stringify(body) }), env)
const mockFetch = (reply: (url: string, init: RequestInit) => Response) => {
  const mock = vi.fn(async (url: string, init: RequestInit) => reply(url, init))
  vi.stubGlobal('fetch', mock)
  return mock
}
afterEach(() => vi.unstubAllGlobals())

describe('worker', () => {
  it('writes the event to iCloud at the local time', async () => {
    const icloud = mockFetch(() => new Response(null, { status: 201 }))
    expect((await call('PUT', '/api/notes', { zone: 'Europe/Warsaw', note })).status).toBe(200)
    const [url, init] = icloud.mock.calls[0]!
    expect(url).toBe(`${env.CALENDAR_URL}${note.id}.ics`)
    expect(init.method).toBe('PUT')
    expect(init.body).toContain('DTSTART:20270101T140000Z')
    expect(init.body).not.toContain('METHOD')
  })
  it('removes an event, also when it is already gone', async () => {
    const icloud = mockFetch(() => new Response(null, { status: 404 }))
    expect((await call('DELETE', `/api/notes/${note.id}`)).status).toBe(200)
    expect(icloud.mock.calls[0]![1].method).toBe('DELETE')
  })
  it.each([['wrong key', 'nope'], ['no key', '']])('refuses with %s and never contacts iCloud', async (_, key) => {
    const icloud = mockFetch(() => new Response())
    expect((await call('PUT', '/api/notes', { zone: 'Europe/Warsaw', note }, key)).status).toBe(401)
    expect(icloud).not.toHaveBeenCalled()
  })
  it.each([
    ['path in id', { ...note, id: '../../other' }], ['no title', { ...note, title: ' ' }], ['bad date', { ...note, date: '2027-02-31' }],
    ['bad time', { ...note, time: '25:00' }], ['bad length', { ...note, minutes: -5 }],
  ])('rejects %s', async (_, bad) => {
    const icloud = mockFetch(() => new Response())
    expect((await call('PUT', '/api/notes', { zone: 'Europe/Warsaw', note: bad })).status).toBe(400)
    expect(icloud).not.toHaveBeenCalled()
  })
  it('cannot be tricked into extra calendar fields', async () => {
    const icloud = mockFetch(() => new Response(null, { status: 201 }))
    await call('PUT', '/api/notes', { zone: 'Europe/Warsaw', note: { ...note, title: 'A\r\nATTENDEE:mailto:x@y.z' } })
    expect(icloud.mock.calls[0]![1].body).not.toMatch(/^ATTENDEE/m)
  })
  it('explains a refused password', async () => {
    mockFetch(() => new Response(null, { status: 401 }))
    const res = await call('GET', '/api/status')
    expect([res.status, await res.text()]).toEqual([502, expect.stringContaining('app-specific password')])
  })
})

describe('speech', () => {
  const send = (size: number, key = 'secret-key', lang = 'ru') => worker.fetch(new Request(`https://x.dev/api/transcribe?lang=${lang}`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: new Uint8Array(size) }), env)
  it('transcribes in the chosen language', async () => {
    expect(await (await send(5000, 'secret-key', 'en')).json()).toEqual({ text: 'Завтра в 10:00 врач.' })
    expect(ai.mock.lastCall![1]).toMatchObject({ language: 'en', task: 'transcribe' })
  })
  it('needs the key, so nobody else can use up the free minutes', async () => {
    ai.mockClear()
    expect((await send(5000, 'nope')).status).toBe(401)
    expect(ai).not.toHaveBeenCalled()
  })
  it('refuses empty and huge recordings', async () => expect([(await send(10)).status, (await send(5_000_000)).status]).toEqual([400, 400]))
  it('says when the free minutes are used up', async () => {
    ai.mockRejectedValueOnce(new Error('3036: you have used up your daily free allocation of 10,000 neurons'))
    expect((await send(5000)).status).toBe(429)
  })
  it('drops lines Whisper invents on silence', () => {
    expect(cleanTranscript('Субтитры сделал DimaTorzok', 'ru')).toBe('')
    expect(cleanTranscript('Завтра в 10 врач. Продолжение следует...', 'ru')).toBe('Завтра в 10 врач.')
  })
})

describe('iCloud', () => {
  it('sends the password only to iCloud', () => {
    for (const bad of ['https://evil.com/', 'https://icloud.com.evil.com/', 'http://caldav.icloud.com/', 'https://noticloud.com/']) expect(() => icloudUrl(bad)).toThrow()
    expect(icloudUrl('/1/principal/')).toBe('https://caldav.icloud.com/1/principal/')
  })
  it('finds calendars for events that can be written to', async () => {
    const wrap = (inner: string) => new Response(`<multistatus xmlns="DAV:">${inner}</multistatus>`, { status: 207 })
    const cal = (href: string, name: string, comp: string, right: string) => `<response><href>${href}</href><propstat><prop><displayname>${name}</displayname><resourcetype><collection/><calendar xmlns="urn:ietf:params:xml:ns:caldav"/></resourcetype><current-user-privilege-set><privilege><${right}/></privilege></current-user-privilege-set><supported-calendar-component-set xmlns="urn:ietf:params:xml:ns:caldav"><comp name="${comp}" xmlns="urn:ietf:params:xml:ns:caldav"/></supported-calendar-component-set></prop></propstat></response>`
    mockFetch((url, init) => {
      if (String(init.body).includes('current-user-principal')) return wrap('<response><href>/</href><propstat><prop><current-user-principal><href>/1/principal/</href></current-user-principal></prop></propstat></response>')
      if (String(init.body).includes('calendar-home-set')) return wrap('<response><href>/1/principal/</href><propstat><prop><calendar-home-set xmlns="urn:ietf:params:xml:ns:caldav"><href xmlns="DAV:">https://p1-caldav.icloud.com:443/1/calendars/</href></calendar-home-set></prop></propstat></response>')
      expect(url).toBe('https://p1-caldav.icloud.com/1/calendars/')
      return wrap(`<response><href>/1/calendars/</href><propstat><prop><resourcetype><collection/></resourcetype></prop></propstat></response>${cal('/1/calendars/home/', 'Дом &amp; семья', 'VEVENT', 'write')}${cal('/1/calendars/tasks/', 'Reminders', 'VTODO', 'write')}${cal('/1/calendars/holidays/', 'Holidays', 'VEVENT', 'read')}`)
    })
    expect(await listCalendars({ username: 'me', password: 'x' })).toEqual([{ url: 'https://p1-caldav.icloud.com/1/calendars/home/', name: 'Дом & семья' }])
  })
})
