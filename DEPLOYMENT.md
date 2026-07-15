# TAHIMIK — Deployment Guide

Frontend: React + Vite (static SPA) → **Vercel**
Backend: **Supabase** (Postgres + Auth + Realtime), project `ivugeauyzgtyusxvpweh`

---

## 1. Supabase (one-time)

The schema is already applied to project `ivugeauyzgtyusxvpweh` (tables, RLS,
and the Realtime publication from `supabase_schema.sql`). Two things remain:

### a. Turn OFF email confirmation  ← REQUIRED for logins to work
Supabase Dashboard → **Authentication → Providers → Email** → uncheck
**"Confirm email"** → Save.

Why: the app creates the 4 accounts automatically on first sign-in. With
confirmation on, Supabase withholds the session until an email link is clicked
(and `@tahimik.com` has no real inbox), so login would fail. You can re-enable
confirmation after everyone has signed in once.

### b. Accounts
Created automatically on first sign-in — no manual step. Roles come from the
built-in account list in `src/lib/supabase.js`:

| Role        | Email                    | Password             |
|-------------|--------------------------|----------------------|
| Admin       | admin@tahimik.com        | Adm#74-Zenith-2026   |
| Annotator 1 | annotator1@tahimik.com   | A1.vega_2026!R       |
| Annotator 2 | annotator2@tahimik.com   | Breeze@A2-4926       |
| Annotator 3 | annotator3@tahimik.com   | Cobalt_3#Annotate    |

> `.com` (not `.local`) because Supabase rejects `.local` addresses. No email is
> ever sent to these — they are login identifiers only.

---

## 2. Vercel

### Environment variables (Project → Settings → Environment Variables)
Add both, for Production (and Preview if you want branch deploys):

| Name                    | Value                                          |
|-------------------------|------------------------------------------------|
| `VITE_SUPABASE_URL`     | `https://ivugeauyzgtyusxvpweh.supabase.co`     |
| `VITE_SUPABASE_ANON_KEY`| your anon key (Supabase → Settings → API)      |

The anon key is browser-safe (protected by RLS). **Never** add the `service_role` key.

### Deploy
Vercel auto-detects Vite (build `npm run build`, output `dist/`); `vercel.json`
pins this and adds the SPA rewrite. From the project directory:

```bash
npm i -g vercel
vercel login
vercel --prod
```

(Or connect the Git repo in the Vercel dashboard and it builds on push — make
sure the working tree is committed first.)

---

## 3. First-run checklist (in the deployed app)
1. Sign in as **admin** → you land on the Admin panel.
2. **Import Sentences** → upload the 15K raw CSV (`Raw_ID, Raw_Noisy_Sentence`),
   then the 3K reliability CSV (`Reliability_ID, Sentence_ID, Raw_Noisy_Sentence`).
   Dataset should read **15,000 normalization / 3,000 reliability**.
3. Sign in as each annotator once (creates their accounts + assignments:
   5,000 normalization + 3,000 reliability each).
4. As an annotator, normalize one item and press **Next** → it saves first.
5. As admin on **Progress** (leave it open), watch the count tick up live via
   Realtime as annotators save.

---

## Local development
`.env.local` holds the same two `VITE_` vars for local runs. Vite's `root`/`envDir`
are pinned in `vite.config.js`, so `npm run dev` / `npm run build` load them
regardless of where the command is launched. Without them, the app falls back to
local/demo mode (localStorage only).
