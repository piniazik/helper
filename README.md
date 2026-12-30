# helper

Dictate a note and it lands in the iPhone calendar. Dates are found by plain rules, no AI model.

- The GitHub Pages copy has no calendar service, so it only points to the private link
- On Cloudflare (`connect.cmd`, one-time setup) it writes straight to iCloud. Open the private link it prints once per device

- `npm install`, then `npm run dev` to run it locally
- `npm test` checks the date rules (English and Russian)
- Pushing to `main` publishes it to GitHub Pages (Settings > Pages > Source: GitHub Actions)

Speech is recognised by the browser, which may send audio to Apple (Safari) or Google (Chrome).
