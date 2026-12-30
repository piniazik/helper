# helper

Dictate a note and it lands in the iPhone calendar. Speech is written down by Whisper on Cloudflare Workers AI (free daily allowance); days and times are found by plain rules.

- The GitHub Pages copy has no calendar service, so it only points to the private link
- On Cloudflare (`connect.cmd`, one-time setup) it writes straight to iCloud. Open the private link it prints once per device

- `npm install`, then `npm run dev` to run it locally
- `npm test` checks the date rules (English and Russian)
- Pushing to `main` publishes it to GitHub Pages (Settings > Pages > Source: GitHub Actions)

Until the calendar is connected, the browser's own speech recognition is used instead, which may send audio to Apple or Google.
