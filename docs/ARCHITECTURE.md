# Architecture

This document describes how ShipSight works today. It is based on the code on `main` and on the `cloud-storage` branch. Where a behaviour is set outside the repo (for example, a bucket rule in Backblaze), this document says so.

For what is live versus planned, see [ROADMAP.md](ROADMAP.md).

## 1. Overview

- One Vite and React single-page app in `src/`, built into `dist/` and hosted on Vercel.
- Node serverless functions in `api/`: `api/auth.ts` (login and sessions), `api/clips.ts` (cloud clip storage) and `api/subscribe.ts` (checkout). Each file is self-contained on purpose. The `package.json` sets `"type": "module"`, and the authors found that shared relative imports between functions were fragile on Vercel.
- Two hostnames serve the same build. `src/App.tsx` picks the page from `window.location.hostname`.
  - `shipsight.in`: public marketing site.
  - `vms.shipsight.in`: the login-protected VMS app.
- Storage: browser local folder for recordings (File System Access API), Upstash Redis for account and clip metadata, Backblaze B2 for clip video.

## 2. Routing and redirects

### 2.1 Routes (`src/App.tsx`)

| Path | `shipsight.in` | `vms.shipsight.in` |
|---|---|---|
| `/` | Landing page | Login, or Dashboard when signed in |
| `/vms` | Login, or Dashboard when signed in | Same as `/` |
| `/rec` | Recorder. Requires a session, otherwise redirects to `/vms` | Same, but redirects to `/` |
| `/dashboard` | Dashboard. Requires a session | Same, but redirects to `/` |
| `/clips` | Cloud clips. Requires a session | Same, but redirects to `/` |
| `/pricing`, `/payment-status`, `/about`, `/contact` | Public pages | Same |
| `/terms`, `/privacy`, `/refund-policy`, `/delivery-policy` | Legal pages | Same |
| anything else | 404 page | Same |

The `SEOUpdater` inside `src/App.tsx` sets the page title, description, keywords and canonical URL per host. On the VMS host, every path other than `/` is marked `noindex, nofollow`.

### 2.2 Host redirects (`vercel.json`)

Twelve permanent redirects send old or direct links to the VMS host. For both `shipsight.in` and `www.shipsight.in`:

- `/vms/*` goes to `https://vms.shipsight.in/vms/...`, and `/vms` goes to `https://vms.shipsight.in/`.
- `/rec` and `/rec/*` go to `https://vms.shipsight.in/rec...`
- `/clips` and `/clips/*` go to `https://vms.shipsight.in/clips...`

`/dashboard` is not in the redirect list. A session on the main host can still reach it.

A catch-all rewrite sends every other path to `/`, so the SPA handles client-side routes. Files under `api/` are separate serverless functions. Vercel routes them before the rewrite (standard Vercel behaviour; not re-tested here).

### 2.3 Build settings

`vercel.json` sets the build command to `npm run build` and the output directory to `dist`, with the framework set to Vite.

## 3. Authentication and accounts

Auth is server-side. The earlier design, with credentials checked in the browser, is gone. An older root-level summary document described that design; it has been removed.

### 3.1 Login

- The login page (`src/pages/Login.tsx`) posts `{ action: "login", id, password }` to `/api/auth`.
- `id` is an email or a username. A username only resolves for **seed accounts** (see below). Accounts created in the store are looked up by email.
- Rate limit: 20 login attempts per client IP per 15 minutes, counted in Redis (`ss:rl:login:<ip>`).
- Password check: PBKDF2-SHA256, 32-byte output, compared in constant time. When the account does not exist, the server still hashes against a dummy salt so the response time does not show which accounts exist.
- Success: the server sets the `ss_session` cookie (HttpOnly, Secure, SameSite=Lax, 30 days). The client also stores a small user object in `localStorage` under `shipsight_user` (email, username, display name, and the `mustChange` flag).

### 3.2 Sessions

- The cookie value is `base64url(JSON {e: email, x: expiry})` + `.` + an HMAC-SHA256 signature made with `SESSION_SECRET`.
- Every protected call (`/api/auth` change-password, `/api/clips`) verifies the signature and the expiry. The email in the payload is then looked up.
- Sessions are stateless. Nothing is stored on the server, so there is no server-side revocation. Logout clears the cookie in the browser.

### 3.3 Reload behaviour

`src/App.tsx` runs an effect on every page load that calls the logout endpoint and clears `shipsight_auth`, `shipsight_user` and the per-user lock key. So **a page reload ends the session**. This is deliberate, as the code comment says ("always start logged out on page reload"). Opening `/rec` or `/clips` directly without signing in sends the user to the login page.

### 3.4 Seed accounts and stored accounts

- **Seed accounts** come from the `VMS_USERS` env var. Each entry holds a username, email, display name, salt, PBKDF2 hash and iteration count. No plaintext passwords are in code or env.
- **Stored accounts** are records at `ss:user:<email>` in Redis. A stored record overrides a seed record with the same email.
- Seed accounts cannot carry the `mustChange` flag. Only stored records can.

### 3.5 Forced password change

- A stored record with `mustChange: true` makes login return the flag.
- `src/pages/Dashboard.tsx` then opens a password dialog that cannot be closed (no close button, Escape or outside click). The user can only change the password or log out.
- `POST /api/auth {action: "change-password", oldPassword, newPassword}` needs a valid session and the correct old password. The new password must be 8 to 200 characters and different from the old one. It is stored with a new salt and 210,000 PBKDF2 iterations, and `mustChange` is cleared.
- Setting the flag is a manual step on the stored record. The repo has no admin screen for it.

Not built: password reset by email, self-service sign-up, and automatic account creation after payment.

## 4. Recording flow (recorder at `/rec`)

Main pieces: `src/pages/Index.tsx` (the recorder page), `src/components/RecordingControls.tsx` (capture, overlay, save), `src/components/CameraPreview.tsx`, `src/components/BarcodeInput.tsx`, `src/components/SessionLog.tsx`, `src/lib/ffmpeg-transcode.ts` and `src/lib/cloudUpload.ts`.

1. **Pick an output folder.** The page calls `window.showDirectoryPicker()`, which is a Chromium-only File System Access API. The chosen folder handle is kept in IndexedDB (`shipsight-store`). The folder name is kept in `localStorage` (`shipsight:lastOutputFolderName`).
2. **Month folder.** A folder named for the current month and year (for example "December 2026") is created inside the chosen folder, with `forward/` and `reverse/` subfolders.
3. **Enter a code.** A scanner acts as a keyboard, so the barcode input (`BarcodeInput`) reads the scan and sends it on Enter. The code is the courier AWB. It is stored under the field name `orderId` (see section 6).
4. **Duplicate guard.** Before a recording or reverse capture starts, the code is checked against the session log and against the rows of `session.xlsx` for the same mode. A repeat is refused with a message.
5. **Start.** The camera frames are drawn on a canvas. The canvas adds a box in the top-right corner with the current date and time and the code. The canvas stream is recorded with `MediaRecorder` at a target of 3 Mbps. Chromium uses VP9 or VP8 in WebM. Camera capture asks for 1920x1080 at 30 fps, scaled by a quality setting. The app first looks for a shared camera element set by the preview component.
6. **Next code while recording.** Scanning a different code stops the current recording and starts a new one. Scanning the same code again only stops.
7. **Stop.** The WebM is converted to MP4 in the browser with FFmpeg WASM (`libx264`, `crf 23`, `ultrafast`, `faststart`). The FFmpeg core is loaded at runtime from a public CDN (unpkg, version 0.12.10). If conversion fails, the WebM is kept.
8. **Save.** The file is written as `<code>.mp4` into `forward/` or into `reverse/<code>/`. If the name is taken, `_1`, `_2` and so on are added. If no folder is set or the write fails, the browser downloads the file instead.
9. **Log.** Each step appends a row to `session.xlsx` in the month folder, with the columns Date, StartTime, EndTime, OrderID, Mode and File.
10. **Cloud upload.** After the save attempt (whether or not it succeeded), the clip is queued for cloud upload. The recorder does not wait for the upload.

### 4.1 Reverse capture

- Six photos in fixed order: Front, Back, Left, Right, Top, Bottom. A photo out of order is refused.
- Each photo is saved locally to `reverse/<code>/<code>_<angle>.<ext>`. Photos are **not** uploaded to the cloud.
- A reverse duplicate check blocks a code that was already used in reverse mode.
- After the sixth photo, a running recording is stopped after 5 seconds.
- A ZIP export of the photos was planned here but is not wired up (see ROADMAP).

## 5. Cloud clips

### 5.1 Upload, list, play, delete

Client side: `src/lib/cloudUpload.ts` runs a job queue. Jobs run one at a time, in the order they were queued. Each job goes through three steps:

1. `POST /api/clips {action: "upload-url", orderId, mode, contentType, size}`
2. `PUT` the video bytes to the presigned URL
3. `POST /api/clips {action: "complete", clipId}`

Retries: up to 3 extra attempts, after 2 s, 8 s and 30 s. Client errors (4xx from the API) are not retried, except 408 and 429. Once the PUT has succeeded, only `complete` is retried, so the upload is not repeated and no orphan object is left behind. If the pending record has expired (1 hour), the job starts over.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as /api/clips
    participant K as Redis (Upstash)
    participant S as Object storage (B2)
    B->>A: upload-url (orderId, mode, contentType, size)
    A->>K: save pending record (expires after 1 h)
    A-->>B: clipId and presigned PUT URL (valid 15 min)
    B->>S: PUT video bytes
    B->>A: complete (clipId)
    A->>S: HEAD object (checks size)
    A->>K: mark uploaded (expires after 61 days), add to index sets
    A-->>B: clip summary
```

Server side (`api/clips.ts`), all actions need a valid session:

- **upload-url** checks the AWB format (letters, digits, `.`, `_`, `-`; 1 to 120 characters), the mode (`forward` or `reverse`), the content type (`video/mp4` or `video/webm`) and the size (at most 200 MB). It saves a pending record and returns a presigned PUT URL. The signature binds the content type, so the PUT must send the same type.
- **complete** checks that the record belongs to the session user. It then HEADs the object, checks that the size is greater than 0 and at most 200 MB (otherwise it deletes the object and returns an error), marks the record uploaded and adds it to the indexes.
- **list** (`GET /api/clips`) returns the newest clips first (50 by default, 100 at most). With `q`, it returns only clips with that exact AWB, matched case-insensitively. Index entries that point to missing or expired records are removed when they are found.
- **play** (`GET /api/clips?play=<clipId>`) returns a presigned GET URL valid for 15 minutes. With `download=1`, the URL asks for a download with the file name `<orderId>_<mode>.<ext>`.
- **delete** (`POST {action: "delete"}`) removes the object (a missing object is accepted), removes the index entries and deletes the record.
- A `GET /api/clips?health=1` check reports whether the bucket can be reached.
- Other users' clips return 404.

### 5.2 Cloud clips page (`src/pages/Clips.tsx`)

- Search box with a 300 ms debounce. Search is exact and case-insensitive.
- Each row shows the code, mode, upload time and size, and has Play, Download and Delete buttons with a confirmation dialog.
- On `cloud-storage` only: a Dispute pack button (see section 8). The branch also changes the page wording from "order ID" to "AWB".
- A 401 response shows a "session expired" message with a link back to login.

## 6. Storage data model

### 6.1 Redis keys (Upstash)

| Key pattern | Type | Holds | Expiry |
|---|---|---|---|
| `ss:user:<email>` | string (JSON) | Stored account record: email, username, display name, salt, hash, iterations, `mustChange` | none |
| `ss:rl:login:<ip>` | counter | Login attempts from one IP | 900 s, set on the first attempt |
| `ss:clip:<clipId>` | string (JSON) | Clip record (see 6.2) | pending: 3600 s; uploaded: 61 days |
| `ss:clips:<email>` | sorted set | Clip IDs for the account, scored by upload time (ms) | 61 days, renewed on each completed upload |
| `ss:clipidx:<email>:order:<awb in lowercase>` | set | Clip IDs for one AWB and one account | 61 days, renewed on each completed upload |

`<email>` in these keys is the account's email (lower case). The clip ID is 16 random hex characters.

### 6.2 Clip record (`ss:clip:<clipId>`)

Fields: `clipId`, `email`, `orderId` (the AWB), `mode`, `key` (object path), `contentType`, `size`, `status` (`pending` or `uploaded`), `createdAt`, and `uploadedAt` (set on completion).

The API returns only `clipId`, `orderId`, `mode`, `size` and `uploadedAt` to the browser.

### 6.3 Object path (B2)

```
clips/<emailHash>/<YYYY-MM>/<mode>/<AWB>_<clipId>.<mp4|webm>
```

- `emailHash` is the first 16 hex characters of the SHA-256 of the account email, so the path does not show the email.
- `YYYY-MM` is the UTC month of the upload start.
- `mode` is `forward` or `reverse`.

Playback and download go through presigned URLs that expire after 15 minutes. The bucket's access setting is configured outside the repo (unverified here).

### 6.4 Storage access

- The B2 application key's scope is set outside the repo (unverified here). It is used through the AWS SDK with `forcePathStyle: true` and checksums set to "when required", because browser PUTs to presigned URLs must not carry the SDK's default checksum parameters.
- Browser access to the bucket needs a CORS rule for the app's origins. That rule is set in Backblaze, not in the repo.

## 7. Retention and limits

### 7.1 Retention

- Clips are kept for **60 days** by design. The code sets the record and index expiry to **61 days** (`CLIP_TTL`), with a comment that it matches the bucket lifecycle.
- The lifecycle rule itself is configured in Backblaze and is not in the repo. Per the team's setup notes, it hides objects under `clips/` after 60 days and deletes them one day later. **Unverified in the repo.** Check the bucket settings before relying on the exact timing.
- When a record expires, the clip disappears from the list. The index entries are cleaned up the next time they are read.
- The 30-, 60- and 90-day choice is not final (see ROADMAP).

### 7.2 Limits

| Limit | Value | Where |
|---|---|---|
| Clip size | 200 MB maximum | `api/clips.ts`, `src/lib/cloudUpload.ts` |
| Presigned URL validity | 15 minutes | `api/clips.ts` |
| Pending upload record | 1 hour | `api/clips.ts` |
| Upload retries | 3 extra attempts (2 s, 8 s, 30 s) | `src/lib/cloudUpload.ts` |
| Clip list size | 50 default, 100 maximum | `api/clips.ts` |
| AWB format | letters, digits, `.`, `_`, `-`; 1 to 120 characters | `api/clips.ts` |
| Login attempts | 20 per IP per 15 minutes | `api/auth.ts` |
| Session length | 30 days | `api/auth.ts` |
| Password length | 8 to 200 characters | `api/auth.ts` |
| Recording bitrate | 3 Mbps target | `src/components/RecordingControls.tsx` |
| Order ID / notes length in dispute pack | 40 / 300 characters | `src/components/DisputePackDialog.tsx` |

## 8. Dispute pack (on `cloud-storage`, not on main)

The dispute pack is a dialog opened from a row on the Cloud clips page. It helps a seller prepare evidence for one clip. Nothing is sent to a marketplace. The seller downloads the files and submits them through the marketplace's own process.

Files: `src/components/DisputePackDialog.tsx` (dialog), `src/lib/disputePack.ts` (claim text, frame extraction, evidence sheet), `src/lib/clipsApi.ts` (GET helper, shared with the Clips page), `src/pages/Clips.tsx` (button). No new API endpoint is added; it uses the existing play and download URLs.

The dialog has:

- **Fields**: marketplace (Amazon, Flipkart, Meesho, Myntra or Other), issue (damaged, missing item, wrong item returned, empty box, other), an optional order ID and optional notes. The stored AWB and mode are shown read-only.
- **Download video**: the same presigned download path as the Clips page.
- **Evidence sheet (PNG)**: downloads the clip, reads four frames at 10%, 35%, 60% and 85% of the duration (each at most 960 px wide), and draws a 1200 px wide sheet on a canvas. The sheet lists the AWB, order ID, marketplace, issue, mode, upload time, seller name (from the stored user) and clip ID, and shows the four frames with their time positions. Every wait has a timeout (fetch 60 s, metadata 15 s, seek 8 s). Files under about 4 KB are rejected as corrupt.
- **Claim text**: generated from the fields. It is editable. Once the user edits it, field changes no longer overwrite it, and a "Reset text" button regenerates it. A Copy button copies it to the clipboard.

Known limits are listed in ROADMAP.

## 9. The scanned code and the `orderId` field

The code scanned or typed at the recorder is the courier AWB. The team's stated practice is that the AWB is scanned when the package is scanned and recorded.

The field is named `orderId` in:

- the recorder's data (`orderId` in the upload job),
- the API request body and the clip record,
- the Redis index key (`ss:clipidx:<email>:order:<...>`),
- the dispute pack's `ClipRow` type.

Renaming these fields is a data migration and is not planned for now. UI text on the branch says "AWB". On `main`, the Cloud clips page still says "order ID".

## 10. Known limits

Summarised here; the full list, with status, is in [ROADMAP.md](ROADMAP.md#known-gaps).

- The recorder needs a Chromium-based browser (folder picker).
- Search is exact match only.
- Reloading the page ends the session.
- Username login works only for seed accounts.
- There is no payment webhook. Checkout starts a subscription, but nothing in the repo unlocks an account after payment.
- There are no automated tests.
