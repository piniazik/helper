# helper

Dictate a note, check it, add it to the iPhone calendar. A static Vue page: no server, no login, no AI model.

- `npm install`, then `npm run dev` to run it locally
- `npm test` checks the date rules (English and Russian)
- Hosted on Cloudflare Pages: build command `npm run build`, output folder `dist`

Speech is recognised by the browser, which may send audio to Apple (Safari) or Google (Chrome).
