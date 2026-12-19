# Roadmap and status

Status as of 2026-12-19. Live status was checked against `origin/main` (head `305c4dd`) and the branch `cloud-storage` (head `1777352` at the time of checking). Re-check with `git log origin/main` and `git diff origin/main origin/cloud-storage` before you rely on this page.

## Status table

| Area | Status | Where | Notes |
|---|---|---|---|
| Public site (landing, pricing, about, contact, legal pages) | Live on production | `main` | Marketing copy should be checked against the code before each release (see Known gaps). |
| Login with server-side accounts and sessions | Live on production | `main` | Sessions are cookie-based; reload ends the session. |
| Forced password change on first login | Live on production | `main` | Flag is set by hand on the stored account record. |
| Recorder: barcode entry, forward and reverse capture, overlay, auto-stop, duplicate guard, MP4 conversion | Live on production | `main` | Chromium-based browsers only (folder picker). |
| Local folder storage and `session.xlsx` log | Live on production | `main` | |
| Cloud clips: background upload, exact search, play, download, delete | Live on production | `main` | Clips kept for about 60 days. |
| Subscription checkout endpoint (Cashfree) | Live on production (code) | `main` | Whether production runs in sandbox or live mode is a deploy setting, not in the repo. Unverified. |
| Dispute pack (video, evidence sheet, claim text) | On the branch, not live | `cloud-storage` | Merge to `main` needs the project owner's OK. |
| "AWB" wording on the Cloud clips page | On the branch, not live | `cloud-storage` | `main` still says "order ID". |
| SKU tagging | Planned | none | No code yet. |
| Capture AWB and order ID as separate fields | Planned | none | Today only the AWB is stored (in the `orderId` field). |
| Reverse photos ZIP export | Planned (fix or remove) | `src/pages/Index.tsx`, `src/pages/Dashboard.tsx`, `src/pages/Pricing.tsx` | Advertised on the dashboard and the pricing page; the helper has no caller. |
| Store recording start and end time in the cloud record | Planned | none | Only the upload time is stored today. |
| Payment webhook and account creation after payment | Planned | none | Nothing in the repo unlocks an account after payment. |
| Suite of e-commerce modules on subdomains | Idea | none | No commitment. See below. |
| Retention length (30, 60 or 90 days) | Not decided | `api/clips.ts` (61-day TTL) | 60 days is the current design. |
| Password reset by email, self sign-up | Not decided | none | Needs an email provider first. |
| Which barcode on each marketplace label carries the AWB | Not decided | none | Needs a test with real labels. |

## Live on production

These are on `main`, so they are live once `main` is deployed (`main` deploys to production automatically).

- Public site: landing page, pricing, about, contact, terms, privacy, refund and delivery policies, and the payment status page.
- Login at the VMS host, with server-side accounts, a signed HttpOnly session cookie and a 20-attempts-per-15-minutes login limit.
- Forced password change for accounts flagged for it.
- Recorder at `/rec`:
  - barcode or AWB entry by scan or typing;
  - forward recording with a timestamp and code overlay on the video;
  - scanning another code while recording stops the current clip and starts the next one;
  - duplicate guard against the session log and `session.xlsx`;
  - reverse capture with six guided photos (Front, Back, Left, Right, Top, Bottom), saved locally;
  - WebM to MP4 conversion in the browser.
- Folder output: month folder, `forward/` and `reverse/` folders, `session.xlsx` log.
- Cloud clips at `/clips`: background upload with retries, exact-match search by AWB, play, download and delete.

## On the branch, not live

`cloud-storage` is ahead of `main` by the dispute pack commit and the documentation commits. The dispute pack adds:

- a Dispute pack button on each row of the Cloud clips page;
- a dialog with marketplace and issue choices, an optional order ID and notes, a video download, a four-frame evidence sheet (PNG) and editable claim text;
- the files `src/components/DisputePackDialog.tsx`, `src/lib/disputePack.ts` and `src/lib/clipsApi.ts`, and the "AWB" wording on the Clips page.

Before it goes to `main`: the owner must OK the merge, and the Known gaps below for the dispute pack should be considered.

## Planned

Feature level only. These are intentions, not dated commitments.

- **SKU tagging.** Let the packer attach a SKU to a recording, store it with the clip and make it searchable. No SKU code exists today.
- **AWB plus order ID capture.** Record the AWB and the marketplace order ID as separate fields. Today the code scanned at the recorder is the AWB and is stored under `orderId`. The dispute pack's optional order ID field is typed by hand and is not saved with the clip.
- **Reverse photos ZIP export.** Fix or remove. The dashboard lists "Reverse photos ZIP" as a feature. In the code:
  - `saveZipToFolder` in `src/pages/Index.tsx` is defined but has no caller;
  - the `reverseImages` state it would use is filled during reverse capture, so the photos are in memory during a session;
  - `jszip` is listed in `package.json` but nothing in `src/` or `api/` imports it.
  The fix is to build the ZIP from `reverseImages` and call the helper, or to remove the dashboard claim.
  The pricing page (`src/pages/Pricing.tsx`) also lists ZIP export of return photos as a feature. `src/pages/Index.tsx` has log-parsing code for a "ZIP saved:" message that nothing writes.
- **Store recording time.** Today the cloud record keeps only `createdAt` (the start of the upload) and `uploadedAt`. The recording's own start time, end time and duration exist only in the local `session.xlsx`.
- **Payment webhook and account creation.** After a subscription is confirmed, unlock or create the account. Needs an email step for account setup. There is no webhook route in `api/` yet.
- **Suite of e-commerce modules (ideas, not commitments).** The idea is one ShipSight product with modules on their own subdomains. VMS is the live module. The others are ideas only:
  - **Listing studio:** build marketplace listing text (titles, bullets, descriptions, keywords) from a product photo and a few fields, plus bulk upload files.
  - **Image studio:** edit product images to each marketplace's specification (background, size, crop).
  - **Reconciliation:** match marketplace settlement reports against orders and claims, and link to VMS evidence.
  - **Order management (OMS):** an order queue across channels, one inventory pool, labels and returns.
  - **Warehouse management (WMS):** receiving, bins, pick and pack, and multiple warehouses.

## Not decided

- **Retention length.** Today: 60 days, with a 61-day record expiry and a bucket lifecycle set in Backblaze. 30 and 90 days are still open.
- **Account creation and password reset.** The email provider and the flow (for example, a one-time code by email) are not chosen.
- **AWB on the marketplace labels.** The team has not confirmed which barcode on each marketplace's label carries the AWB, or whether any label carries two barcodes. This needs a test with real labels before the AWB capture work starts.
- **Upload when the local save fails.** The recorder uploads the clip even if saving to the folder failed (the code comment calls this a judgment call). Confirm this is the intended behaviour.
- **Dispute pack release.** The feature is built on the branch. Merging to `main` waits for the owner's OK.

## Known gaps

- **Search is exact match only.** The AWB must match exactly (case-insensitive). There is no partial or prefix search, and no search by order ID or SKU.
- **Dispute pack not tested in Safari or Firefox.** The branch has no recorded browser testing outside Chromium.
- **Recorder needs a Chromium-based browser.** Folder selection uses the File System Access API.
- **Reloading the page ends the session.** This is deliberate (`src/App.tsx`), but it affects users who reload mid-shift.
- **Username login works only for seed accounts.** Stored accounts sign in by email.
- **Sessions cannot be revoked on the server.** Logout clears the cookie. A copied cookie stays valid until it expires (30 days).
- **No payment webhook.** Checkout creates a subscription, but nothing unlocks an account after payment.
- **Upload queue is in memory only.** Queued and failed cloud uploads are lost if the tab is closed or reloaded, and a reload also ends the session. Locally saved files are not affected.
- **Cloud upload end to end not verified here.** This documentation pass did not test upload, search and playback with a real login (unverified).
- **Reverse photos are not uploaded.** They are saved only to the local folder.
- **Reverse photos ZIP is not wired up.** The dashboard and the pricing page advertise it. See Planned.
- **Public copy ahead of code.** Some public pages mention search and dispute help. Search is exact-match only, and the dispute pack is on the branch. Check the copy before each release.
- **No automated tests.** The repo has no test script or test files.
- **Large bundle.** `npm run build` warns that the main JavaScript chunk is over 500 kB. Code splitting is not done.
