import type { VercelRequest, VercelResponse } from "@vercel/node";
import crypto from "crypto";

// ---- Cashfree helpers (keys only from server env; never VITE_-prefixed) ----

const CF_API_VERSION = "2025-01-01";

type PlanKey = "monthly" | "yearly";

// Server-side allowlist: the browser only ever sends "monthly" or "yearly".
// Amounts are INR, GST included (base + 18% GST). Plans were created in Cashfree with these IDs.
const PLANS: Record<PlanKey, { planId: string; amount: number; months: number }> = {
  monthly: { planId: "shipsight_monthly_v1", amount: 5486, months: 1 },
  yearly: { planId: "shipsight_yearly_v1", amount: 54858, months: 12 },
};

function cfMode(): "sandbox" | "production" {
  return process.env.CASHFREE_ENV === "production" ? "production" : "sandbox";
}

function cfConfigured(): boolean {
  return Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY);
}

function cfBase(): string {
  return cfMode() === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
}

async function cfFetch(path: string, init: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${cfBase()}${path}`, {
    method: init.method || "GET",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-api-version": CF_API_VERSION,
      "x-client-id": process.env.CASHFREE_APP_ID || "",
      "x-client-secret": process.env.CASHFREE_SECRET_KEY || "",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}


// GET  /api/subscribe              -> { mode, configured } so the pricing page can show a TEST MODE banner
// GET  /api/subscribe?sid=ss_...   -> { status, authStatus, plan, nextCharge, mode } (status fields only, no customer data)
// POST /api/subscribe {plan,name,email,phone} -> { subscriptionSessionId, subscriptionId, mode }
// Everything lives in one file on purpose: package.json is "type": "module", so shared relative imports
// between functions are fragile on Vercel.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[6-9]\d{9}$/; // Indian mobile, 10 digits

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    if (req.query.sid === undefined) return res.status(200).json({ mode: cfMode(), configured: cfConfigured() });
    return getStatus(req, res);
  }
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  if (!cfConfigured()) return res.status(503).json({ error: "payments_not_configured" });

  const body = (typeof req.body === "string" ? safeJson(req.body) : req.body) || {};
  const plan = String(body.plan || "") as PlanKey;
  const name = String(body.name || "").trim().slice(0, 80);
  const email = String(body.email || "").trim().toLowerCase().slice(0, 120);
  const phone = String(body.phone || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");

  if (!PLANS[plan]) return res.status(400).json({ error: "invalid_plan" });
  if (!name) return res.status(400).json({ error: "invalid_name" });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "invalid_email" });
  if (!PHONE_RE.test(phone)) return res.status(400).json({ error: "invalid_phone" });

  const p = PLANS[plan];
  const subscriptionId = `ss_${plan}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  const proto = (req.headers["x-forwarded-proto"] as string) || "https";
  const host = (req.headers["x-forwarded-host"] as string) || req.headers.host || "shipsight.in";
  const origin = /^(localhost(:\d+)?|([a-z0-9-]+\.)*shipsight\.in|[a-z0-9-]+\.vercel\.app)$/i.test(host)
    ? `${proto}://${host}`
    : "https://shipsight.in";

  // The customer pays the first period now (non-refundable authorization = first payment);
  // Cashfree then auto-charges from the next period onward.
  const firstCharge = new Date();
  firstCharge.setMonth(firstCharge.getMonth() + p.months);
  const expiry = new Date();
  expiry.setFullYear(expiry.getFullYear() + 10);

  const r = await cfFetch("/subscriptions", {
    method: "POST",
    body: {
      subscription_id: subscriptionId,
      customer_details: { customer_name: name, customer_email: email, customer_phone: phone },
      plan_details: { plan_id: p.planId },
      authorization_details: {
        authorization_amount: p.amount,
        authorization_amount_refund: false,
        payment_methods: ["upi", "card"],
      },
      subscription_meta: {
        return_url: `${origin}/payment-status?sid=${encodeURIComponent(subscriptionId)}`,
      },
      subscription_first_charge_time: firstCharge.toISOString(),
      subscription_expiry_time: expiry.toISOString(),
      subscription_tags: { plan },
    },
  });

  if (!r.ok || !r.data?.subscription_session_id) {
    console.error("cashfree create subscription failed", r.status, r.data?.code, r.data?.message);
    return res.status(502).json({ error: "gateway_error", message: r.data?.message || "Could not start checkout" });
  }

  return res.status(200).json({
    subscriptionSessionId: r.data.subscription_session_id,
    subscriptionId,
    mode: cfMode(),
  });
}

function safeJson(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

async function getStatus(req: VercelRequest, res: VercelResponse) {
  if (!cfConfigured()) return res.status(503).json({ error: "payments_not_configured" });
  const sid = String(req.query.sid || "");
  if (!/^ss_(monthly|yearly)_\d+_[a-f0-9]{8}$/.test(sid)) return res.status(400).json({ error: "invalid_id" });

  const r = await cfFetch(`/subscriptions/${encodeURIComponent(sid)}`);
  if (!r.ok) return res.status(r.status === 404 ? 404 : 502).json({ error: "not_found" });

  return res.status(200).json({
    status: r.data?.subscription_status || "UNKNOWN",
    authStatus: r.data?.authorization_details?.authorization_status || null,
    plan: r.data?.subscription_tags?.plan || null,
    nextCharge: r.data?.next_schedule_date || null,
    mode: cfMode(),
  });
}
