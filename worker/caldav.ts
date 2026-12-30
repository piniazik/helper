/** The few CalDAV calls needed to write to iCloud. Used by the worker and by scripts/connect.mjs. */
export interface Account { username: string, password: string }
export interface RemoteCalendar { url: string, name: string }

export class CalDavError extends Error {
  status: number
  constructor(status: number) {
    super(`iCloud answered ${status}`)
    this.status = status
  }
}

/** The Apple password must never go anywhere but iCloud. */
export function icloudUrl(href: string, base = 'https://caldav.icloud.com/') {
  const url = new URL(href, base)
  if (url.protocol !== 'https:' || !/(^|\.)icloud\.com$/.test(url.hostname)) throw new Error('Not an iCloud address')
  return url.href
}

async function request(account: Account, method: string, url: string, body?: string, headers: Record<string, string> = {}) {
  const bytes = new TextEncoder().encode(`${account.username}:${account.password}`)
  const res = await fetch(icloudUrl(url), {
    method,
    body,
    redirect: 'manual',
    headers: { 'Authorization': `Basic ${btoa(String.fromCharCode(...bytes))}`, 'Content-Type': 'application/xml; charset=utf-8', ...headers },
  })
  if (!res.ok) throw new CalDavError(res.status)
  return res.text()
}

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&amp;/g, '&').trim()
const all = (xml: string, tag: string) => Array.from(xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s(?:[^>]*[^/>])?)?>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, 'g')), m => m[1]!)
const propfind = (props: string) => `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>${props}</d:prop></d:propfind>`

export async function listCalendars(account: Account): Promise<RemoteCalendar[]> {
  const href = async (url: string, prop: string, ns: string) => {
    const xml = await request(account, 'PROPFIND', url, propfind(`<${ns}:${prop}/>`), { Depth: '0' })
    const found = all(all(xml, prop)[0] ?? '', 'href')[0]
    if (!found) throw new Error(`iCloud did not return ${prop}`)
    return icloudUrl(decode(found), url)
  }
  const principal = await href('https://caldav.icloud.com/', 'current-user-principal', 'd')
  const home = await href(principal, 'calendar-home-set', 'c')
  const xml = await request(account, 'PROPFIND', home, propfind('<d:displayname/><d:resourcetype/><d:current-user-privilege-set/><c:supported-calendar-component-set/>'), { Depth: '1' })
  return all(xml, 'response').flatMap((r) => {
    const type = all(r, 'resourcetype')[0] ?? ''
    const privileges = all(r, 'current-user-privilege-set')[0]
    const writable = privileges === undefined || /<(?:[\w-]+:)?(?:write|write-content|bind|all)(?:\s[^>]*)?\/?>/.test(privileges)
    const events = /name=["']VEVENT["']/.test(r)
    if (!/<(?:[\w-]+:)?calendar(?:\s[^>]*)?\/?>/.test(type) || !events || !writable) return []
    return [{ url: icloudUrl(decode(all(r, 'href')[0]!), home), name: decode(all(r, 'displayname')[0] ?? '') || 'Untitled' }]
  })
}

const eventUrl = (calendar: string, id: string) => new URL(`${id}.ics`, calendar.endsWith('/') ? calendar : `${calendar}/`).href

/** The same id always writes the same event, so saving twice never makes a duplicate. */
export const putEvent = (account: Account, calendar: string, id: string, ics: string) =>
  request(account, 'PUT', eventUrl(calendar, id), ics, { 'Content-Type': 'text/calendar; charset=utf-8' })

export async function deleteEvent(account: Account, calendar: string, id: string) {
  try {
    await request(account, 'DELETE', eventUrl(calendar, id))
  }
  catch (e) {
    if (!(e instanceof CalDavError && e.status === 404)) throw e
  }
}

export const checkCalendar = (account: Account, calendar: string) =>
  request(account, 'PROPFIND', calendar, propfind('<d:displayname/>'), { Depth: '0' })
