import type { ClipRow } from "@/lib/clipsApi";

// Dispute pack helpers: claim text, evidence sheet (canvas PNG) and frame extraction.
// The stored "orderId" field is the courier AWB. Stored names are unchanged; only UI copy says AWB.

export const MARKETPLACES = ["Amazon", "Flipkart", "Meesho", "Myntra", "Other"] as const;
export type Marketplace = (typeof MARKETPLACES)[number];

export const ISSUES = [
  { value: "damaged", label: "Damaged", sentence: "damaged item" },
  { value: "missing", label: "Missing item", sentence: "missing item" },
  { value: "wrong_returned", label: "Wrong item returned", sentence: "wrong item returned" },
  { value: "empty_box", label: "Empty box", sentence: "empty box" },
  { value: "other", label: "Other", sentence: "other issue (see seller note)" },
] as const;
export type IssueValue = (typeof ISSUES)[number]["value"];

export type DisputeClip = Pick<ClipRow, "clipId" | "orderId" | "mode" | "uploadedAt">;

export class DisputeError extends Error {}

const FETCH_TIMEOUT_MS = 60_000;
export const API_TIMEOUT_MS = 20_000;
const METADATA_TIMEOUT_MS = 15_000;
const SEEK_TIMEOUT_MS = 8_000;
const READY_TIMEOUT_MS = 8_000;
const MIN_CLIP_BYTES = 4096; // the smallest real recording is far larger; tiny files are corrupt
const MAX_FRAME_WIDTH = 960;
export const FRAME_POSITIONS = [10, 35, 60, 85] as const;

export const formatUploaded = (ms: number): string => {
  if (!ms) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(ms));
};

export const formatTimestamp = (sec: number): string => {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

export const modeLabel = (mode: "forward" | "reverse") =>
  mode === "forward" ? "Forward (packing)" : "Reverse (return)";

// Seller name from the stored logged-in user, if the login saved one.
export function sellerDisplayName(): string | null {
  try {
    const raw = localStorage.getItem("shipsight_user");
    if (!raw) return null;
    const user = JSON.parse(raw) as { displayName?: string; username?: string };
    return user.displayName || user.username || null;
  } catch {
    return null;
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DisputeError(message)), ms);
  });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}

// ---------- claim text ----------

export type ClaimInput = {
  clip: DisputeClip;
  orderId: string;
  marketplace: Marketplace;
  issue: IssueValue;
  notes: string;
  sellerName: string | null;
};

export function buildClaimText(input: ClaimInput): string {
  const { clip, orderId, marketplace, issue, notes, sellerName } = input;
  const issueSentence = ISSUES.find((i) => i.value === issue)?.sentence ?? "other issue";
  const greeting = marketplace === "Other" ? "Hello support team," : `Hello ${marketplace} support team,`;
  const modeSentence =
    clip.mode === "forward"
      ? "The attached video is the forward (packing) recording for this AWB."
      : "The attached video is the reverse (return) recording for this AWB.";

  const lines = [
    greeting,
    "",
    `AWB: ${clip.orderId}`,
    ...(orderId ? [`Order ID: ${orderId}`] : []),
    `Marketplace: ${marketplace}`,
    "",
    `Issue selected: ${issueSentence}.`,
    modeSentence,
    `Uploaded: ${formatUploaded(clip.uploadedAt)}. Clip ID: ${clip.clipId}.`,
    ...(notes.trim() ? ["", `Seller note: ${notes.trim()}`] : []),
    ...(sellerName ? ["", sellerName] : []),
  ];
  return lines.join("\n");
}

// ---------- clip download and frames ----------

export async function fetchClipBlob(url: string): Promise<Blob> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new DisputeError(`Could not download the clip (HTTP ${res.status}).`);
    const blob = await res.blob();
    if (blob.size < MIN_CLIP_BYTES) throw new DisputeError("This clip file is too small to be a valid video.");
    return blob;
  } catch (e) {
    if (e instanceof DisputeError) throw e;
    throw new DisputeError("Could not download the clip. Check the connection and try again.");
  } finally {
    clearTimeout(timer);
  }
}

export type ExtractedFrame = {
  canvas: HTMLCanvasElement;
  positionPct: number;
  timeSec: number;
  durationSec: number;
};

function waitForVideoEvent(video: HTMLVideoElement, events: string[], timeoutMs: number, what: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      events.forEach((ev) => video.removeEventListener(ev, onOk));
      video.removeEventListener("error", onErr);
    };
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new DisputeError("This clip could not be decoded in the browser."));
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new DisputeError(`Timed out while ${what}. The clip may be damaged.`));
    }, timeoutMs);
    events.forEach((ev) => video.addEventListener(ev, onOk));
    video.addEventListener("error", onErr);
  });
}

async function seekAndWait(video: HTMLVideoElement, time: number): Promise<void> {
  const seeked = waitForVideoEvent(video, ["seeked"], SEEK_TIMEOUT_MS, "seeking in the clip");
  video.currentTime = time;
  await seeked;
  if (video.readyState < 2) {
    await waitForVideoEvent(video, ["loadeddata", "canplay"], READY_TIMEOUT_MS, "loading a frame");
  }
}

// Samples frames at the given percentages of the clip. Never hangs: every wait has a timeout.
export async function extractFrames(blob: Blob, positions: readonly number[] = FRAME_POSITIONS): Promise<ExtractedFrame[]> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const metadata = waitForVideoEvent(video, ["loadedmetadata"], METADATA_TIMEOUT_MS, "reading the clip");
    video.src = url;
    await metadata;

    // WebM from some recorders reports Infinity. Seeking far past the end forces the browser to resolve it.
    if (!Number.isFinite(video.duration)) {
      await seekAndWait(video, 1e101);
      await seekAndWait(video, 0);
    }
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new DisputeError("This clip has no readable duration and cannot be used for frames.");
    }
    if (!video.videoWidth || !video.videoHeight) {
      throw new DisputeError("This clip could not be decoded in the browser.");
    }

    const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth);
    const frames: ExtractedFrame[] = [];
    for (const pct of positions) {
      const time = Math.min(Math.max(0, (duration * pct) / 100), Math.max(0, duration - 0.05));
      await seekAndWait(video, time);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new DisputeError("Could not draw video frames in this browser.");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push({ canvas, positionPct: pct, timeSec: time, durationSec: duration });
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

// ---------- evidence sheet ----------

export type SheetInput = {
  clip: DisputeClip;
  orderId: string;
  marketplace: Marketplace;
  issue: IssueValue;
  sellerName: string | null;
};

const SHEET_W = 1200;
const MARGIN = 56;
const GAP = 24;
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const LABEL_COL = 260;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width <= maxWidth) {
        line = next;
      } else {
        if (line) out.push(line);
        line = w;
      }
    }
    out.push(line);
  }
  return out;
}

export async function renderEvidenceSheet(input: SheetInput, frames: ExtractedFrame[]): Promise<Blob> {
  const { clip, orderId, marketplace, issue, sellerName } = input;
  const issueLabel = ISSUES.find((i) => i.value === issue)?.label ?? "Other";
  const rows: [string, string][] = [
    ["AWB", clip.orderId],
    ...(orderId ? ([["Order ID", orderId]] as [string, string][]) : []),
    ["Marketplace", marketplace],
    ["Issue", issueLabel],
    ["Mode", modeLabel(clip.mode)],
    ["Uploaded", formatUploaded(clip.uploadedAt)],
    ...(sellerName ? ([["Seller", sellerName]] as [string, string][]) : []),
    ["Clip ID", clip.clipId],
  ];

  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new DisputeError("Could not draw the evidence sheet in this browser.");
  const valueWidth = SHEET_W - MARGIN - (MARGIN + LABEL_COL);

  // Layout pass: compute wrapped rows first so the canvas height is exact.
  measure.font = `400 26px ${FONT}`;
  const rowLayout = rows.map(([label, value]) => ({ label, lines: wrap(measure, value, valueWidth) }));
  const rowHeights = rowLayout.map((r) => Math.max(1, r.lines.length) * 36 + 18);
  const rowsH = rowHeights.reduce((a, b) => a + b, 0);

  const cellW = (SHEET_W - MARGIN * 2 - GAP) / 2;
  const frameH = Math.round((cellW * 9) / 16);
  const captionH = 34;
  const frameRows = Math.ceil(frames.length / 2);
  const gridH = frameRows * (frameH + captionH + GAP);

  const headerH = 150;
  const footerH = 70;
  const height = headerH + rowsH + 40 + gridH + footerH;

  const canvas = document.createElement("canvas");
  canvas.width = SHEET_W;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new DisputeError("Could not draw the evidence sheet in this browser.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SHEET_W, height);

  // Header
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 44px ${FONT}`;
  ctx.textBaseline = "top";
  ctx.fillText("Dispute evidence", MARGIN, 48);
  ctx.fillStyle = "#64748b";
  ctx.font = `400 24px ${FONT}`;
  ctx.fillText(`AWB ${clip.orderId} · ${marketplace}`, MARGIN, 104);
  ctx.fillStyle = "#2563eb";
  ctx.fillRect(MARGIN, headerH - 8, SHEET_W - MARGIN * 2, 3);

  // Rows
  let y = headerH + 8;
  rowLayout.forEach((r, i) => {
    ctx.fillStyle = "#64748b";
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText(r.label, MARGIN, y + 2);
    ctx.fillStyle = "#0f172a";
    ctx.font = `400 26px ${FONT}`;
    r.lines.forEach((line, li) => ctx.fillText(line, MARGIN + LABEL_COL, y + li * 36));
    y += rowHeights[i];
  });

  // Frames, 2 per row, each captioned with its position in the clip
  y += 40;
  frames.forEach((f, idx) => {
    const col = idx % 2;
    const rowIdx = Math.floor(idx / 2);
    const x = MARGIN + col * (cellW + GAP);
    const fy = y + rowIdx * (frameH + captionH + GAP);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x, fy, cellW, frameH);
    const scale = Math.min(cellW / f.canvas.width, frameH / f.canvas.height);
    const dw = f.canvas.width * scale;
    const dh = f.canvas.height * scale;
    ctx.drawImage(f.canvas, x + (cellW - dw) / 2, fy + (frameH - dh) / 2, dw, dh);
    ctx.fillStyle = "#334155";
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(
      `${f.positionPct}% into the clip · ${formatTimestamp(f.timeSec)} of ${formatTimestamp(f.durationSec)}`,
      x,
      fy + frameH + 8,
    );
  });

  // Footer
  ctx.fillStyle = "#94a3b8";
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText(
    `Generated by ShipSight ${formatUploaded(Date.now())}. Frames are sampled from the stored recording at the positions shown.`,
    MARGIN,
    height - footerH + 16,
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new DisputeError("Could not create the PNG."))), "image/png");
  });
}

export const sheetFileName = (awb: string, marketplace: Marketplace) =>
  `dispute_${awb}_${marketplace.toLowerCase()}.png`;

