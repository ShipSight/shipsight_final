# ShipSight

ShipSight is an e-commerce video management system (VMS) for packing and returns. A packer scans or types a courier AWB, records a short video of the packing (or of a return), and the video is saved to a local folder, logged to a spreadsheet and, optionally, uploaded to cloud storage. The recordings are later used as evidence in marketplace disputes.

The repository holds two sites built from one codebase:

- **shipsight.in**: the public marketing site, pricing, legal pages and a checkout entry point.
- **vms.shipsight.in**: the login-protected VMS app (recorder, cloud clips, account screen).

## Main features

- **Recorder (`/rec`)**: barcode or AWB entry (scan or type), forward (packing) recording, reverse (return) capture with six guided photos, a timestamp and code overlay on the video, automatic stop when a different code is scanned, a duplicate guard, and WebM to MP4 conversion in the browser.
- **Local storage**: recordings and photos go to a folder the user picks, organised by month and by forward/reverse. A `session.xlsx` log is kept in that folder.
- **Cloud clips (`/clips`)**: background upload of each saved clip to Backblaze B2, exact-match search by AWB, play, download and delete. Clips are kept for about 60 days.
- **Accounts**: server-side login with a signed HttpOnly session cookie, and a forced password change for accounts flagged for it.
- **Dispute pack (on the `cloud-storage` branch, not yet on main)**: from a cloud clip, download the video, build an evidence sheet (PNG with four frames), and get editable claim text.
- **Public site**: landing page, pricing, about, contact, terms, privacy, refund and delivery policies, and a subscription checkout endpoint (Cashfree).

For the full picture of how these fit together, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). For what is live, what is on the branch and what is planned, read [docs/ROADMAP.md](docs/ROADMAP.md).

## Stack

- Vite 5, React 18, TypeScript, React Router 6
- Tailwind CSS with shadcn/ui components (Radix primitives) in `src/components/ui/`. Many of these components are installed but not used by the app.
- TanStack Query is set up at the app root. The app does not run any queries through it today.
- FFmpeg WASM (`@ffmpeg/ffmpeg`, core 0.12.10) for WebM to MP4 conversion in the browser
- Vercel: static hosting for the Vite build, plus Node serverless functions in `api/`
- Upstash Redis (through its REST API) for accounts, login rate limiting and the clip index
- Backblaze B2 through its S3-compatible API (AWS SDK v3) for clip storage
- Cashfree for subscription checkout
- Vercel Analytics and Speed Insights

## Quick start

### Requirements

- Node.js 20 or newer. The project was built and checked locally on Node 24. Vite 5 needs Node 18.x or newer, so 18 may work, but it was not tested.
- npm. The repo has `package-lock.json`, and the scripts use npm. A `bun.lockb` file is also present and was not used here.
- Chromium-based browser (Chrome or Edge) for the recorder. Folder selection uses the File System Access API, which other browsers do not support.

### Install and run the frontend

```sh
npm ci
npm run dev        # Vite dev server on http://localhost:8080
npm run build      # Vite production build into dist/ (does not run tsc type checks)
npm run preview    # serve dist/ locally
```

`npm run dev` serves only the frontend. It does **not** serve the `api/` functions. Under `npm run dev`, the public pages (landing, pricing, about, contact, legal) render. The VMS login page renders at `/vms` on localhost (the host is not `vms.`), but signing in calls `/api/auth`, which Vite does not serve, so login fails. The dashboard, the recorder (`/rec`) and cloud clips (`/clips`) need a signed-in session, so they need the API. Run them with `vercel dev` as described below.

### Run the API locally

To exercise login, cloud clips or checkout, run the app through the Vercel CLI, which serves `api/` the same way production does:

1. Install the Vercel CLI and link the folder to the project (`vercel link`).
2. Put the env vars listed below into a local file that git ignores (`.env.local` or `.env`). Use test-mode values for Cashfree. Never commit this file.
3. Run `vercel dev` and open the URL it prints.

Status: this path was **not run** while writing these docs, because it needs a Vercel login and linked project. Treat the steps above as the intended setup and confirm them on first use.

Without the env vars, the API returns errors such as `auth_not_configured` (no `SESSION_SECRET`), `storage_not_configured` (no B2 or KV config) or `payments_not_configured` (no Cashfree keys). That is expected in a bare local setup.

### Tests and lint

- There is no automated test suite in the repo.
- `npm run lint` runs ESLint. Its current result was not recorded in these docs.

## Environment variables

Names and purpose only. Values live in the Vercel project settings or in local, git-ignored files. Never put values in the repo, in docs or in chat.

| Variable | Used by | Purpose |
|---|---|---|
| `SESSION_SECRET` | `api/auth.ts`, `api/clips.ts` | HMAC key that signs the session cookie. Without it, every auth-protected call fails. |
| `VMS_USERS` | `api/auth.ts` | JSON array of seed accounts (username, email, display name, salt, password hash, iterations). Holds hashes only. |
| `KV_REST_API_URL` | `api/auth.ts`, `api/clips.ts` | Upstash Redis REST endpoint. Stores account overrides, the login rate-limit counter, pending and completed clip records and the clip index. |
| `KV_REST_API_TOKEN` | `api/auth.ts`, `api/clips.ts` | Token for the Upstash REST endpoint above. |
| `B2_KEY_ID` | `api/clips.ts` | Backblaze B2 application key ID for the clip bucket. |
| `B2_APP_KEY` | `api/clips.ts` | Backblaze B2 application key secret. Server only. |
| `B2_BUCKET` | `api/clips.ts` | Name of the B2 bucket that holds clip objects. |
| `B2_ENDPOINT` | `api/clips.ts` | B2 S3-compatible host name, without `https://`. Must match `s3.<region>.backblazeb2.com`. |
| `CASHFREE_APP_ID` | `api/subscribe.ts` | Cashfree API client ID. Server only. |
| `CASHFREE_SECRET_KEY` | `api/subscribe.ts` | Cashfree API client secret. Server only. |
| `CASHFREE_ENV` | `api/subscribe.ts` | Set to `production` to use the live Cashfree API. Any other value (or unset) means sandbox. |

Rules:

- Nothing with a `VITE_` prefix is read by the app. Do not add secrets to frontend code.
- `.env`, `.env.*` and `.vercel/` are git-ignored. Keep it that way.
- Other Upstash variables may exist in Vercel, but the code does not read them.

## Repo map

```
api/                     Vercel serverless functions (auth, clips, subscribe)
src/
  App.tsx                Routes, host split (shipsight.in vs vms.), session reset on load
  main.tsx               Entry point
  pages/                 Landing, Login, Dashboard, Index (recorder at /rec), Clips,
                         Pricing, PaymentStatus, About, Contact, NotFound, legal/*
  components/            RecordingControls, CameraPreview, BarcodeInput, SessionLog,
                         SiteShell (shared header, footer, legal layout), DisputePackDialog
                         (branch only), ui/ (shadcn primitives)
  lib/                   cloudUpload.ts (upload queue), clipsApi.ts (GET helper),
                         disputePack.ts (branch only), ffmpeg-transcode.ts, beep.ts,
                         company.ts (business details and price constants used by public pages)
  hooks/                 use-mobile, use-toast
public/                  Static assets, robots.txt, sitemap.xml
docs/                    ARCHITECTURE.md and ROADMAP.md
vercel.json              Host-based redirects, SPA rewrite, build settings
vite.config.ts           Vite config (dev port 8080, "@" alias to src/)
package.json             Scripts and dependencies
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the two sites route, how login works, the recording and cloud flows, the storage model, retention, limits and the dispute pack.
- [docs/ROADMAP.md](docs/ROADMAP.md): what is live on production, what is on the branch, what is planned and what is not decided.

## How we work

- Work on a branch. Do not commit directly to `main`.
- Every push to a branch gets a Vercel preview deployment. Use the preview to test before asking for a merge.
- `main` deploys to production automatically. Anything merged to `main` goes live.
- Open a pull request into `main`. Get the project owner's OK before merging.
- Never commit secrets: no keys, passwords, tokens, customer data or local credential files. Environment values belong in Vercel or in git-ignored local files.
