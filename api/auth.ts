import type { VercelRequest, VercelResponse } from "@vercel/node";
import crypto from "crypto";

// Server-side login for the VMS.
//
// POST /api/auth {action:"login", id, password}            -> sets an HttpOnly session cookie
// POST /api/auth {action:"logout"}                          -> clears the cookie
// POST /api/auth {action:"change-password", oldPassword, newPassword} (needs session)
// GET  /api/auth                                            -> { user } for the current session, or 401
//
// Accounts: Upstash Redis (KV_REST_API_URL / KV_REST_API_TOKEN) holds user records under ss:user:<email>.
// Seed accounts come from the VMS_USERS env var (JSON array of {u,e,d,s,h,i} = username, email,
// displayName, salt, PBKDF2-SHA256 hash, iterations). No plaintext passwords live in code or env.
// Sessions are HMAC-signed with SESSION_SECRET.
// Everything is in one file on purpose: package.json is "type": "module", so shared relative imports
// between functions are fragile on Vercel.

type UserRecord = {
  email: string;
  username: string;
  displayName: string;
  salt: string;
  hash: string;
  iterations: number;
  mustChange?: boolean; // set by an admin on new accounts: the user must pick a new password on first login
};

const COOKIE = "ss_session";
const SESSION_DAYS = 30;
const LOGIN_LIMIT = 20; // attempts per IP per 15 minutes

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

// ---------- users ----------
function seedUsers(): UserRecord[] {
  try {
    const arr = JSON.parse(process.env.VMS_USERS || "[]");
    if (!Array.isArray(arr)) return [];
    return arr.map((x: any) => ({
      email: String(x.e).toLowerCase(),
      username: String(x.u || "").toLowerCase(),
      displayName: String(x.d || x.u || x.e),
      salt: String(x.s),
      hash: String(x.h),
      iterations: Number(x.i) || 100000,
    }));
  } catch {
    return [];
  }
}

async function findUser(id: string): Promise<UserRecord | null> {
  const q = id.trim().toLowerCase();
  if (!q) return null;
  const seed = seedUsers().find((u) => u.email === q || u.username === q) || null;
  const email = seed?.email || q;
  const stored = await kv(["GET", `ss:user:${email}`]);
  if (stored) {
    try {
      return JSON.parse(stored) as UserRecord;
    } catch {
      /* fall through to seed */
    }
  }
  return seed;
}

function pbkdf2(password: string, saltB64: string, iterations: number): string {
  return crypto.pbkdf2Sync(password, Buffer.from(saltB64, "base64"), iterations, 32, "sha256").toString("base64");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

// ---------- sessions ----------
function secret(): string {
  return process.env.SESSION_SECRET || "";
}

function sign(data: string): string {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

function makeToken(email: string): string {
  const payload = Buffer.from(JSON.stringify({ e: email, x: Date.now() + SESSION_DAYS * 86400000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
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

function setCookie(res: VercelResponse, value: string, maxAge: number) {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
  );
}

const publicUser = (u: UserRecord) => ({
  email: u.email,
  username: u.username,
  displayName: u.displayName,
  mustChange: !!u.mustChange,
});

// ---------- handler ----------
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (!secret()) return res.status(503).json({ error: "auth_not_configured" });

  if (req.method === "GET") {
    const email = readToken(req);
    const user = email ? await findUser(email) : null;
    if (!user) return res.status(401).json({ error: "unauthenticated" });
    return res.status(200).json({ user: publicUser(user) });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });

  const body = (typeof req.body === "string" ? safeJson(req.body) : req.body) || {};
  const action = String(body.action || "");

  if (action === "logout") {
    setCookie(res, "", 0);
    return res.status(200).json({ ok: true });
  }

  if (action === "login") {
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
    const key = `ss:rl:login:${ip}`;
    const count = Number(await kv(["INCR", key])) || 0;
    if (count === 1) await kv(["EXPIRE", key, 900]);
    if (count > LOGIN_LIMIT) return res.status(429).json({ error: "too_many_attempts" });

    const id = String(body.id || "").slice(0, 120);
    const password = String(body.password || "").slice(0, 200);
    const user = await findUser(id);
    // Hash even when the user is missing so response time doesn't reveal which accounts exist.
    const check = pbkdf2(password, user?.salt || "AAAAAAAAAAAAAAAAAAAAAA==", user?.iterations || 100000);
    if (!user || !safeEqual(check, user.hash)) return res.status(401).json({ error: "invalid_credentials" });

    setCookie(res, makeToken(user.email), SESSION_DAYS * 86400);
    return res.status(200).json({ user: publicUser(user) });
  }

  if (action === "change-password") {
    const email = readToken(req);
    const user = email ? await findUser(email) : null;
    if (!user) return res.status(401).json({ error: "unauthenticated" });
    const oldPassword = String(body.oldPassword || "");
    const newPassword = String(body.newPassword || "");
    if (newPassword.length < 8 || newPassword.length > 200) return res.status(400).json({ error: "weak_password" });
    if (!safeEqual(pbkdf2(oldPassword, user.salt, user.iterations), user.hash)) {
      return res.status(401).json({ error: "wrong_password" });
    }
    if (newPassword === oldPassword) return res.status(400).json({ error: "same_password" });
    if (!process.env.KV_REST_API_URL) return res.status(503).json({ error: "storage_not_configured" });
    const salt = crypto.randomBytes(16).toString("base64");
    const iterations = 210000;
    const updated: UserRecord = { ...user, salt, iterations, hash: pbkdf2(newPassword, salt, iterations), mustChange: false };
    const ok = await kv(["SET", `ss:user:${user.email}`, JSON.stringify(updated)]);
    if (ok !== "OK") return res.status(502).json({ error: "storage_error" });
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: "unknown_action" });
}

function safeJson(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
