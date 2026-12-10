# Henry Fivedice Party

Henry Fivedice for a room full of people: an iPad on the table is the big screen, and up to six players join on their phones.

Live: https://jonblyth.github.io/fivedice-party/ (the iPad) and https://jonblyth.github.io/fivedice-party/play/ (phones).

- `docs/` is the site GitHub Pages serves. There's no build step.
  - `index.html` is the iPad (host) screen: the welcome screen with a QR code and party code, then the game.
  - `play/index.html` is the phone screen. Phones get there from the QR code, or by going to `…/play` and typing the code.
  - `shared.js`, `shared.css`, `rules.js` (scoring and turns) and `card.css` (scorecard and dice) are used by both screens. `fx.js` (celebrations) and `sound.js` (sounds) are only used by the iPad. All three come from Henry Fivedice Duo.
  - `vendor/qrcode.js` is [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 (MIT).
- `worker/` is the Cloudflare service that stores each party and keeps every screen in sync. It's separate from Fivedice Duo's service.
  - Live at `https://fivedice-party.fivedice-party-worker.workers.dev`. This is a different Cloudflare account from Fivedice Duo's.
  - Deploy: `cd worker && npx wrangler deploy`

## Trying it out locally

1. Start the game service: `cd worker && npm install && npm run dev` (it listens on port 8787).
2. In another terminal, serve the site: `cd docs && python3 -m http.server 8000`
3. Open `http://localhost:8000` for the iPad screen, and `http://localhost:8000/play/` for a phone.

To use a real iPad and phones on the same Wi-Fi, open the iPad screen at this computer's network address (for example `http://192.168.1.20:8000`). The QR code then points phones at the same address. `worker/.dev.vars` needs `ALLOWED_ORIGINS="*"` for this; it's git-ignored.
