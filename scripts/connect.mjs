/**
 * One-time setup: checks the Apple login, lets you pick a calendar, publishes to
 * Cloudflare and prints your private link. Passwords go only to iCloud and to
 * Cloudflare's encrypted secrets; only the public address is written to disk.
 */
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import qrcode from 'qrcode-terminal'
import { listCalendars } from '../worker/caldav.ts'

let hidden = false
const output = new Writable({ write(chunk, _, done) { if (!hidden) process.stdout.write(chunk); done() } })
function ask(question, secret = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY })
    rl.question(question, (answer) => {
      hidden = false
      if (secret) console.log()
      rl.close()
      resolve(answer.trim())
    })
    hidden = secret
  })
}
function run(args, { input, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'], env: { ...process.env, ...env } })
    if (input !== undefined) child.stdin.end(input)
    child.on('error', reject)
    child.on('exit', code => code === 0 ? resolve() : reject(new Error('That step did not finish. Read the message above, then run this again.')))
  })
}
const wrangler = 'node_modules/wrangler/bin/wrangler.js'
/** Only the public address, never the key. Not in git. */
const URL_FILE = '.helper-url'

async function main() {
  console.log('\nThis connects the page to your iPhone calendar.\n')
  console.log('First create an app-specific password (not your normal Apple password):')
  console.log('  account.apple.com > Sign-In and Security > App-Specific Passwords\n')
  let account, calendars
  while (!calendars) {
    account = { username: await ask('Apple ID email: '), password: await ask('App-specific password (hidden while you type): ', true) }
    try {
      calendars = await listCalendars(account)
    }
    catch (e) {
      console.log(e.status === 401 ? '\niCloud refused that login. Check the email and use an app-specific password.\n' : `\nCould not reach iCloud: ${e.message}\n`)
    }
  }
  if (!calendars.length) throw new Error('No calendar you can write to was found in this iCloud account.')
  console.log('\nYour calendars:')
  calendars.forEach((c, i) => console.log(`  ${i + 1}. ${c.name}`))
  let calendar
  while (!calendar) calendar = calendars[Number(await ask('Number of the calendar for your notes: ')) - 1]

  console.log('\nBuilding the page...')
  await run(['node_modules/vite/bin/vite.js', 'build', '--logLevel', 'warn'])
  console.log('Signing in to Cloudflare (a browser window opens the first time)...')
  await run([wrangler, 'whoami']).catch(() => {})
  const dir = mkdtempSync(join(tmpdir(), 'helper-'))
  let url
  try {
    const log = join(dir, 'out.ndjson')
    await run([wrangler, 'deploy'], { env: { WRANGLER_OUTPUT_FILE_PATH: log } })
    const deploy = readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).find(l => l.type === 'deploy')
    url = deploy?.targets?.find(t => t.includes('workers.dev'))
  }
  finally {
    rmSync(dir, { recursive: true, force: true })
  }
  const key = randomBytes(24).toString('base64url')
  await run([wrangler, 'secret', 'bulk'], { input: JSON.stringify({ ICLOUD_USERNAME: account.username, ICLOUD_APP_PASSWORD: account.password, CALENDAR_URL: calendar.url, ACCESS_KEY: key }) })
  if (!url) url = await ask('Paste the https://...workers.dev address shown above: ')
  url = new URL(/^https?:/.test(url) ? url : `https://${url}`).origin

  writeFileSync(URL_FILE, url)
  await checkAndShow(url, key)
}

async function checkAndShow(url, key) {
  process.stdout.write('\nChecking the connection')
  let status = 'no answer'
  for (let i = 0; i < 30 && status !== 'ok'; i++) {
    await new Promise(r => setTimeout(r, 4000))
    process.stdout.write('.')
    try {
      const res = await fetch(`${url}/api/status`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) })
      status = res.ok ? 'ok' : (await res.json()).message
    }
    catch { /* a new address takes a moment to work */ }
  }
  console.log(status === 'ok' ? ' connected!\n' : ` not working yet: ${status}\n`)
  if (status === 'ok') {
    console.log('On your iPhone: open the Camera, point it at this code and tap the link.\n')
    qrcode.generate(`${url}/#key=${key}`, { small: true })
    console.log('\nThis code is your private link too, so don\'t photograph or share it.\n')
  }
  console.log('The same PRIVATE link as text, for other browsers. Open it once in each:\n')
  console.log(`  ${url}/#key=${key}\n`)
  console.log('Do not share or paste it anywhere: anyone with it can add events to your calendar.\n')
}

/** Replaces a leaked key. The Apple login stays as it is. */
async function newKey() {
  if (!existsSync(URL_FILE)) throw new Error('Run connect.cmd first.')
  const url = readFileSync(URL_FILE, 'utf8').trim()
  const key = randomBytes(24).toString('base64url')
  await run([wrangler, 'secret', 'bulk'], { input: JSON.stringify({ ACCESS_KEY: key }) })
  console.log('\nThe old private link no longer works.')
  await checkAndShow(url, key)
}

const task = process.argv.includes('--new-key') ? newKey : main
task().catch((e) => {
  console.error(`\n${e.message}\n`)
  process.exitCode = 1
})
