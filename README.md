# Kanban

A personal kanban board that installs on your phone and your desktop and stays in sync between them.

- **One app, every device.** It's an installable web app (PWA): add it to your phone's home screen and install it on your desktop from the browser.
- **Live sync.** Changes appear on your other devices within about a second (Supabase Realtime).
- **Works offline.** The board is cached on each device. Changes made offline are queued and sent when you reconnect.
- **Kanban features.** Drag and drop between columns, custom columns, WIP limits (the count turns red when a column is over its limit), priority, due dates (today and overdue are highlighted), notes and a filter.

On a phone, **press and hold** a card to drag it, or tap it and change its **Column**.

## 1. Set up Supabase (one time, about 5 minutes)

1. Create a free project at <https://supabase.com/dashboard>.
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates the tables, the security rules (only you can see your tasks), a starter board for new accounts and live sync.
3. Go to **Project Settings → API** and copy the **Project URL** and the **anon / publishable key**.
4. In this folder:
   ```bash
   cp .env.example .env
   # paste the URL and key into .env
   ```
5. Optional: if you don't want to confirm your email address, turn off **Authentication → Sign In / Providers → Email → Confirm email**. If you leave it on, set **Authentication → URL Configuration → Site URL** to your deployed app's URL so the confirmation link opens the app.

The anon key is safe to ship in the app because row-level security keeps every account's data private.

## 2. Run it locally

```bash
npm install
npm run dev
```

Open <http://localhost:5173> and create your account.

## 3. Deploy so your phone can use it

Your phone needs the app at an `https://` address. Any static host works. For example, Vercel:

```bash
npm i -g vercel
vercel          # first deploy, follow the prompts
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY
vercel --prod
```

Netlify and Cloudflare Pages work too. Use build command `npm run build`, output folder `dist`, and the same two environment variables.

## 4. Install it

- **iPhone (Safari):** open the URL → Share → **Add to Home Screen**.
- **Android (Chrome):** open the URL → ⋮ menu → **Install app**.
- **Desktop (Chrome / Edge):** open the URL → click the install icon in the address bar. It gets its own window and dock or taskbar icon.

Sign in with the same account everywhere. New deploys update the installed app automatically.

## Project layout

```
supabase/schema.sql          database tables, security rules, realtime
src/lib/useBoard.ts          state + sync engine (local cache, offline queue, realtime)
src/components/Board.tsx     board layout and drag-and-drop
src/components/*.tsx         columns, cards, editors, login
```
