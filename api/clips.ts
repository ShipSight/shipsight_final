import type { VercelRequest, VercelResponse } from "@vercel/node";
import crypto from "crypto";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, HeadBucketCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Cloud clip storage for the VMS (Backblaze B2 through its S3-compatible API).
//
// POST /api/clips {action:"upload-url", orderId, mode, contentType, size} -> {clipId, url} (presigned PUT, 15 min)
// POST /api/clips {action:"complete", clipId}                              -> record (after the PUT succeeded)
// POST /api/clips {action:"delete", clipId}                                -> {ok:true} (removes object, index entries and record)
// GET  /api/clips?q=<orderId>&limit=50                                     -> {clips:[...]} newest first
// GET  /api/clips?play=<clipId>[&download=1]                               -> {url} (presigned GET, 15 min)
// GET  /api/clips?health=1                                                 -> {ok, error?}
//
// Every action needs the same session cookie as /api/auth (ss_session, HMAC with SESSION_SECRET).
// Clips belong to the session email; other users' clips answer 404.
// Env: B2_KEY_ID, B2_APP_KEY, B2_BUCKET, B2_ENDPOINT (host only, no https://), KV_REST_API_URL, KV_REST_API_TOKEN, SESSION_SECRET.
// Everything is in one file on purpose: package.json is "type": "module", so shared relative imports
// between functions are fragile on Vercel.

const COOKIE = "ss_session";
const MAX_CLIP_BYTES = 200 * 1024 * 1024;
const PRESIGN_SECONDS = 15 * 60;
const PENDING_TTL = 3600; // seconds a pending upload record lives
const CLIP_TTL = 61 * 86400; // seconds an uploaded clip record lives (matches the bucket lifecycle)
const SAFE_ID = /^[A-Za-z0-9._-]{1,120}$/;
const CONTENT_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };

type ClipRecord = {
  clipId: string;
  email: string;
  orderId: string;
  mode: "forward" | "reverse";
  key: string;
  contentType: string;
  size: number;
  status: "pending" | "uploaded";
  createdAt: number;
  uploadedAt?: number;
};

// ---------- KV (Upstash REST) ----------
async function kv(command: (string | number)[]): Promise<any> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(command),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.result ?? null;
  } catch {
    return null;
  }
}

// ---------- sessions (same format as api/auth.ts) ----------
function secret(): string {
  return process.env.SESSION_SECRET || "";
}

function sign(data: string): string {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function readToken(req: VercelRequest): string | null {
  const raw = req.headers.cookie || "";
  const m = raw.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  if (!m || !secret()) return null;
  const [payload, sig] = m.slice(COOKIE.length + 1).split(".");
  if (!payload || !sig || !safeEqual(sign(payload), sig)) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof e === "string" && Number(x) > Date.now() ? e : null;
  } catch {
    return null;
  }
}

// ---------- B2 / S3 ----------
function storageConfig(): { bucket: string; endpoint: string; region: string } | null {
  const bucket = process.env.B2_BUCKET || "";
  const endpoint = process.env.B2_ENDPOINT || "";
  const keyId = process.env.B2_KEY_ID || "";
  const appKey = process.env.B2_APP_KEY || "";
  if (!bucket || !keyId || !appKey || !process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) return null;
  const m = /^s3\.([a-z0-9-]+)\.backblazeb2\.com$/.exec(endpoint);
  if (!m) return null;
  return { bucket, endpoint, region: m[1] };
}

let cachedS3: { client: S3Client; key: string } | null = null;
function s3For(cfg: { endpoint: string; region: string }): S3Client {
  const keyId = process.env.B2_KEY_ID || "";
  const appKey = process.env.B2_APP_KEY || "";
  const cacheKey = `${cfg.endpoint}|${keyId}`;
  if (cachedS3 && cachedS3.key === cacheKey) return cachedS3.client;
  const client = new S3Client({
    endpoint: `https://${cfg.endpoint}`,
    region: cfg.region,
    forcePathStyle: true,
    credentials: { accessKeyId: keyId, secretAccessKey: appKey },
    // Browser PUTs to presigned URLs must not carry the SDK's default CRC32 checksum params.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  cachedS3 = { client, key: cacheKey };
  return client;
}

// ---------- helpers ----------
const qs = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? v[0] : "");

function safeJson(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function clipKey(clipId: string) {
  return `ss:clip:${clipId}`;
}

function publicClip(r: ClipRecord) {
  return { clipId: r.clipId, orderId: r.orderId, mode: r.mode, size: r.size, uploadedAt: r.uploadedAt ?? 0 };
}

async function loadClip(clipId: string): Promise<ClipRecord | null> {
  const raw = await kv(["GET", clipKey(clipId)]);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ClipRecord;
  } catch {
    return null;
  }
}

// ---------- actions ----------
async function uploadUrl(email: string, body: any, cfg: { bucket: string; endpoint: string; region: string }, res: VercelResponse) {
  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  if (!SAFE_ID.test(orderId)) return res.status(400).json({ error: "invalid_order_id" });
  const mode = body.mode === "reverse" ? "reverse" : body.mode === "forward" ? "forward" : null;
  if (!mode) return res.status(400).json({ error: "invalid_mode" });
  const contentType = String(body.contentType || "");
  const ext = CONTENT_TYPES[contentType];
  if (!ext) return res.status(400).json({ error: "invalid_content_type" });
  const size = Number(body.size);
  if (!Number.isInteger(size) || size <= 0) return res.status(400).json({ error: "invalid_size" });
  if (size > MAX_CLIP_BYTES) return res.status(413).json({ error: "too_large" });

  const clipId = crypto.randomBytes(8).toString("hex");
  const emailHash = crypto.createHash("sha256").update(email).digest("hex").slice(0, 16);
  const month = new Date().toISOString().slice(0, 7);
  const key = `clips/${emailHash}/${month}/${mode}/${orderId}_${clipId}.${ext}`;
  const record: ClipRecord = { clipId, email, orderId, mode, key, contentType, size, status: "pending", createdAt: Date.now() };
  const saved = await kv(["SET", clipKey(clipId), JSON.stringify(record), "EX", PENDING_TTL]);
  if (saved !== "OK") return res.status(503).json({ error: "storage_error" });

  const client = s3For(cfg);
  // signableHeaders binds Content-Type into the signature, so the PUT must send the same type.
  const url = await getSignedUrl(client, new PutObjectCommand({ Bucket: cfg.bucket, Key: key, ContentType: contentType }), {
    expiresIn: PRESIGN_SECONDS,
    signableHeaders: new Set(["content-type"]),
  });
  return res.status(200).json({ clipId, url });
}

async function complete(email: string, body: any, cfg: { bucket: string; endpoint: string; region: string }, res: VercelResponse) {
  const clipId = typeof body.clipId === "string" ? body.clipId : "";
  if (!/^[a-f0-9]{16}$/.test(clipId)) return res.status(400).json({ error: "invalid_clip_id" });
  const rec = await loadClip(clipId);
  if (!rec || rec.email !== email) return res.status(404).json({ error: "not_found" });
  if (rec.status === "uploaded") return res.status(200).json({ clip: publicClip(rec) });

  const client = s3For(cfg);
  let head: any;
  try {
    head = await client.send(new HeadObjectCommand({ Bucket: cfg.bucket, Key: rec.key }));
  } catch (e: any) {
    const notFound = e?.name === "NotFound" || e?.$metadata?.httpStatusCode === 404;
    if (notFound) return res.status(409).json({ error: "not_uploaded" });
    console.error("clips complete: head failed", e?.name);
    return res.status(502).json({ error: "storage_error" });
  }
  const actual = Number(head.ContentLength) || 0;
  if (actual <= 0 || actual > MAX_CLIP_BYTES) {
    try {
      await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: rec.key }));
    } catch {
      /* best effort */
    }
    return res.status(413).json({ error: "invalid_upload_size" });
  }

  const now = Date.now();
  const updated: ClipRecord = { ...rec, status: "uploaded", size: actual, uploadedAt: now };
  const ok = await kv(["SET", clipKey(clipId), JSON.stringify(updated), "EX", CLIP_TTL]);
  if (ok !== "OK") return res.status(503).json({ error: "storage_error" });
  const orderKey = `ss:clipidx:${email}:order:${rec.orderId.toLowerCase()}`;
  await kv(["ZADD", `ss:clips:${email}`, now, clipId]);
  await kv(["EXPIRE", `ss:clips:${email}`, CLIP_TTL]);
  await kv(["SADD", orderKey, clipId]);
  await kv(["EXPIRE", orderKey, CLIP_TTL]);
  return res.status(200).json({ clip: publicClip(updated) });
}

async function remove(email: string, body: { clipId?: unknown }, cfg: { bucket: string; endpoint: string; region: string }, res: VercelResponse) {
  const clipId = typeof body.clipId === "string" ? body.clipId : "";
  if (!/^[a-f0-9]{16}$/.test(clipId)) return res.status(400).json({ error: "invalid_clip_id" });
  const rec = await loadClip(clipId);
  if (!rec || rec.email !== email) return res.status(404).json({ error: "not_found" });

  const client = s3For(cfg);
  try {
    await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: rec.key }));
  } catch (e) {
    const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
    const notFound = err?.name === "NoSuchKey" || err?.name === "NotFound" || err?.$metadata?.httpStatusCode === 404;
    if (!notFound) {
      console.error("clips delete: object delete failed", err?.name);
      return res.status(502).json({ error: "storage_error" });
    }
  }

  const orderKey = `ss:clipidx:${email}:order:${rec.orderId.toLowerCase()}`;
  await kv(["ZREM", `ss:clips:${email}`, clipId]);
  await kv(["SREM", orderKey, clipId]);
  await kv(["DEL", clipKey(clipId)]);
  return res.status(200).json({ ok: true });
}

async function list(email: string, req: VercelRequest, res: VercelResponse) {
  const q = qs(req.query.q).trim();
  const limitRaw = parseInt(qs(req.query.limit), 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 50;

  let ids: string[] = [];
  const bySearch = q.length > 0;
  if (bySearch) {
    if (!SAFE_ID.test(q)) return res.status(200).json({ clips: [] });
    const members = await kv(["SMEMBERS", `ss:clipidx:${email}:order:${q.toLowerCase()}`]);
    ids = Array.isArray(members) ? members : [];
  } else {
    const members = await kv(["ZREVRANGE", `ss:clips:${email}`, 0, limit - 1]);
    ids = Array.isArray(members) ? members : [];
  }

  const loaded = await Promise.all(ids.map((id) => loadClip(id)));
  const clips: ReturnType<typeof publicClip>[] = [];
  const stale: string[] = [];
  loaded.forEach((rec, i) => {
    if (rec && rec.email === email && rec.status === "uploaded") clips.push(publicClip(rec));
    else stale.push(ids[i]);
  });
  // Lazily drop index entries whose record expired or was never completed.
  await Promise.all(
    stale.map((id) =>
      bySearch
        ? kv(["SREM", `ss:clipidx:${email}:order:${q.toLowerCase()}`, id])
        : kv(["ZREM", `ss:clips:${email}`, id]),
    ),
  );
  clips.sort((a, b) => b.uploadedAt - a.uploadedAt);
  return res.status(200).json({ clips: clips.slice(0, limit) });
}

async function play(email: string, req: VercelRequest, cfg: { bucket: string; endpoint: string; region: string }, res: VercelResponse) {
  const clipId = qs(req.query.play);
  if (!/^[a-f0-9]{16}$/.test(clipId)) return res.status(400).json({ error: "invalid_clip_id" });
  const rec = await loadClip(clipId);
  if (!rec || rec.email !== email || rec.status !== "uploaded") return res.status(404).json({ error: "not_found" });
  const download = qs(req.query.download) === "1";
  const ext = CONTENT_TYPES[rec.contentType] || "mp4";
  const client = s3For(cfg);
  const url = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: cfg.bucket,
      Key: rec.key,
      ...(download ? { ResponseContentDisposition: `attachment; filename="${rec.orderId}_${rec.mode}.${ext}"` } : {}),
    }),
    { expiresIn: PRESIGN_SECONDS },
  );
  return res.status(200).json({ url });
}

async function health(cfg: { bucket: string; endpoint: string; region: string } | null, res: VercelResponse) {
  if (!cfg) return res.status(200).json({ ok: false, error: "storage_not_configured" });
  try {
    await s3For(cfg).send(new HeadBucketCommand({ Bucket: cfg.bucket }));
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    console.error("clips health: head bucket failed", e?.name);
    return res.status(200).json({ ok: false, error: "bucket_unreachable" });
  }
}

// ---------- handler ----------
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (!secret()) return res.status(503).json({ error: "auth_not_configured" });

  const email = readToken(req);
  if (!email) return res.status(401).json({ error: "unauthenticated" });

  const cfg = storageConfig();
  try {
    if (req.method === "GET") {
      if (qs(req.query.health) === "1") return await health(cfg, res);
      if (!cfg) return res.status(503).json({ error: "storage_not_configured" });
      if (qs(req.query.play)) return await play(email, req, cfg, res);
      return await list(email, req, res);
    }

    if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
    if (!cfg) return res.status(503).json({ error: "storage_not_configured" });
    const body = (typeof req.body === "string" ? safeJson(req.body) : req.body) || {};
    const action = String(body.action || "");
    if (action === "upload-url") return await uploadUrl(email, body, cfg, res);
    if (action === "complete") return await complete(email, body, cfg, res);
    if (action === "delete") return await remove(email, body, cfg, res);
    return res.status(400).json({ error: "unknown_action" });
  } catch (e: any) {
    console.error("clips handler failed", e?.name);
    return res.status(500).json({ error: "internal_error" });
  }
}
