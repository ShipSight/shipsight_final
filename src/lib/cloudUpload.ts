import { useSyncExternalStore } from "react";

// Background cloud upload queue for saved clips.
// Jobs run one at a time in the order they were queued; enqueueing never blocks the recorder.
// Flow per job: POST /api/clips upload-url -> PUT blob to presigned URL -> POST /api/clips complete.
// Retries: up to 3 extra attempts after the first, waiting 2s, 8s, then 30s.
// Client errors (4xx from our API) are not retried, except 408 and 429.

export type CloudMode = "forward" | "reverse";
export type CloudStatus = "uploading" | "uploaded" | "failed";

export type CloudJob = {
  id: string;
  orderId: string;
  mode: CloudMode;
  fileName: string;
  contentType: string;
  size: number;
  status: CloudStatus;
  attempts: number;
  error?: string;
  queuedAt: number;
  // Internal state for resuming: after a successful PUT, only "complete" is retried so no orphan objects are left.
  stage: "start" | "put-done";
  clipId?: string;
  blob?: Blob;
};

export const RETRY_DELAYS_MS = [2000, 8000, 30000];
const MAX_CLIP_BYTES = 200 * 1024 * 1024;

const jobs = new Map<string, CloudJob>();
const order: string[] = [];
let snapshot: CloudJob[] = [];
const listeners = new Set<() => void>();
let pumping = false;
const queue: string[] = [];

function emit() {
  snapshot = order.map((id) => jobs.get(id)!).filter(Boolean).slice(-30).reverse();
  listeners.forEach((fn) => fn());
}

class ApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
    this.retryable = status >= 500 || status === 408 || status === 429 || status === 0;
  }
}

const REASONS: Record<string, string> = {
  invalid_order_id: "Order ID has characters cloud storage cannot use (letters, digits, . _ - only)",
  invalid_mode: "Unknown folder mode",
  invalid_content_type: "Unsupported video format",
  invalid_size: "Clip size is invalid",
  too_large: "Clip is larger than 200 MB and was not uploaded",
  invalid_upload_size: "Uploaded file size was not valid",
  unauthenticated: "Session expired. Log in again to upload",
  storage_not_configured: "Cloud storage is not configured",
  not_uploaded: "Upload did not reach cloud storage",
  not_found: "Upload record expired. Retry the upload",
};

function reasonFor(e: unknown): { message: string; retryable: boolean } {
  if (e instanceof ApiError) {
    return { message: REASONS[e.code] || `Cloud storage error (${e.status || "network"})`, retryable: e.retryable };
  }
  return { message: "Network error while uploading", retryable: true };
}

type ApiReply = { clipId?: string; url?: string; error?: string };

async function api(body: unknown): Promise<ApiReply> {
  let res: Response;
  try {
    res = await fetch("/api/clips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "network");
  }
  const data: ApiReply = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, String(data?.error || "error"));
  return data;
}

async function runOnce(job: CloudJob): Promise<void> {
  if (job.stage === "start" || !job.clipId) {
    const init = await api({
      action: "upload-url",
      orderId: job.orderId,
      mode: job.mode,
      contentType: job.contentType,
      size: job.size,
    });
    job.clipId = init.clipId;
    job.stage = "start";
    let put: Response;
    try {
      put = await fetch(init.url, {
        method: "PUT",
        headers: { "Content-Type": job.contentType },
        body: job.blob,
      });
    } catch {
      throw new ApiError(0, "network");
    }
    if (!put.ok) throw new ApiError(put.status >= 500 ? 503 : 502, "storage_put_failed");
    job.stage = "put-done";
  }
  try {
    await api({ action: "complete", clipId: job.clipId });
  } catch (e) {
    // The pending record expired (1 hour): start over with a fresh upload on the next attempt.
    if (e instanceof ApiError && e.code === "not_found") job.stage = "start";
    throw e;
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runJob(job: CloudJob): Promise<void> {
  job.status = "uploading";
  job.error = undefined;
  emit();
  const maxAttempts = RETRY_DELAYS_MS.length + 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    job.attempts = attempt;
    try {
      await runOnce(job);
      job.status = "uploaded";
      job.error = undefined;
      job.blob = undefined; // free memory once the clip is safe in cloud storage
      emit();
      return;
    } catch (e) {
      const { message, retryable } = reasonFor(e);
      job.error = message;
      if (!retryable || attempt === maxAttempts) {
        job.status = "failed";
        emit();
        return;
      }
      emit();
      await sleep(RETRY_DELAYS_MS[attempt - 1]);
      job.status = "uploading";
      job.error = undefined;
      emit();
    }
  }
}

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (queue.length > 0) {
      const id = queue.shift()!;
      const job = jobs.get(id);
      if (job && job.status !== "uploaded") await runJob(job);
    }
  } finally {
    pumping = false;
  }
}

function preflight(job: CloudJob): string | null {
  if (!job.blob || job.blob.size === 0) return "Clip file is empty";
  if (job.size > MAX_CLIP_BYTES) return REASONS.too_large;
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(job.orderId)) return REASONS.invalid_order_id;
  return null;
}

export function enqueueClipUpload(input: {
  orderId: string;
  mode: CloudMode;
  fileName: string;
  blob: Blob;
  contentType: "video/mp4" | "video/webm";
}): string {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const job: CloudJob = {
    id,
    orderId: input.orderId,
    mode: input.mode,
    fileName: input.fileName,
    contentType: input.contentType,
    size: input.blob.size,
    status: "uploading",
    attempts: 0,
    queuedAt: Date.now(),
    stage: "start",
    blob: input.blob,
  };
  jobs.set(id, job);
  order.push(id);
  const bad = preflight(job);
  if (bad) {
    job.status = "failed";
    job.error = bad;
    job.blob = undefined;
    emit();
    return id;
  }
  queue.push(id);
  emit();
  void pump();
  return id;
}

export function retryClipUpload(id: string): void {
  const job = jobs.get(id);
  if (!job || job.status !== "failed") return;
  if (!job.blob) {
    job.error = "Local copy is no longer in memory. Re-save the clip to upload it";
    emit();
    return;
  }
  job.status = "uploading";
  job.error = undefined;
  queue.push(id);
  emit();
  void pump();
}

export function subscribeCloudJobs(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getCloudJobs(): CloudJob[] {
  return snapshot;
}

export function useCloudJobs(): CloudJob[] {
  return useSyncExternalStore(subscribeCloudJobs, getCloudJobs, getCloudJobs);
}
