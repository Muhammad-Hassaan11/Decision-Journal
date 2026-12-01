# Running, sharing and presenting

## A. Run on your own computer (main method)
`npm install` then `npm start` (real use) or `npm run demo` (presentation). Open http://localhost:3000. No internet needed.

## B. Let another person use it (free, uses your local database)
Your laptop acts as the server. A free Cloudflare "quick tunnel" gives it a temporary public HTTPS link (no account needed; the link changes each time).

1. Install the tool: Windows `winget install --id Cloudflare.cloudflared` (or download it from the Cloudflare site).
2. Start the app with a fresh database: `npm start` (NOT `npm run demo`).
3. In a second terminal: `cloudflared tunnel --url http://localhost:3000`
4. Copy the `https://....trycloudflare.com` link it prints and send it. The other person clicks "Create an account" and uses the app.
5. Stop sharing with Ctrl+C. The link stops working. Your laptop must stay on and connected while others use it.

**Important:** do not share a link while demo users exist (their password is in the README) and never share in demo mode (anyone could change the app's date).
For a public link use a clean database: delete `data/decision-journal.db` first, or start with `DB_FILE=./data/public.db`.
Check Cloudflare's current documentation, since free-tier terms and commands can change.

## C. Cloud hosting (optional, with a caveat)
Free hosts usually wipe local files on restart, so a SQLite file would reset. Use cloud hosting only for a throw-away demo.

## D. Presenting to the instructor (about 8 minutes)
1. `npm run demo`, log in as demo@example.com. Dashboard: due/overdue reviews and outcome bar.
2. New decision through the wizard (template, pre-mortem, bias prompts, default review date).
3. Decisions list: search, filters, status badges.
4. Open an overdue decision: Blind Review, then expected vs actual, lessons, process rating.
5. Six-month review page and Reports: insights, calibration chart, process-vs-outcome grid.
6. Account > Demo tools > "+6 months": reviews become due live.
7. Privacy: log out, log in as other@example.com; show it cannot see the first user's decisions.
8. Resize the browser to phone width (360 px), dark mode, download CSV.
9. Show `npm test`: all tests green.

Backup plan: record the demo as a video beforehand in case of laptop or projector trouble.
