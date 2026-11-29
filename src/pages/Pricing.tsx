import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteShell } from "@/components/SiteShell";
import { PRICING, formatInr } from "@/lib/company";
import { openSubscriptionCheckout } from "@/lib/cashfree";

type PlanKey = "monthly" | "yearly";

const included = [
  "Barcode-linked packing video recording",
  "Full HD recording with quality presets",
  "Reverse mode: guided 6-angle return photos",
  "Local storage organised by month and mode",
  "Automatic Excel session log",
  "Duplicate-barcode guard",
  "ZIP export of return photos",
  "Email and phone support",
];

const plans: {
  key: PlanKey;
  name: string;
  total: number;
  base: number;
  period: string;
  note: string;
  highlight: boolean;
}[] = [
  {
    key: "monthly",
    name: "Monthly",
    total: PRICING.monthlyTotal,
    base: PRICING.monthlyBase,
    period: "month",
    note: "Renews every month. Cancel anytime.",
    highlight: false,
  },
  {
    key: "yearly",
    name: "Yearly",
    total: PRICING.yearlyTotal,
    base: PRICING.yearlyBase,
    period: "year",
    note: "Renews once a year. 2 months free.",
    highlight: true,
  },
];

const ERROR_TEXT: Record<string, string> = {
  invalid_name: "Please enter your name.",
  invalid_email: "Please enter a valid email address.",
  invalid_phone: "Please enter a valid 10-digit Indian mobile number.",
  payments_not_configured: "Payments are not switched on yet. Please try again later.",
};

const Pricing = () => {
  const [mode, setMode] = useState<"sandbox" | "production" | null>(null);
  const [selected, setSelected] = useState<PlanKey | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/subscribe")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setMode(d.mode))
      .catch(() => {});
  }, []);

  const plan = plans.find((p) => p.key === selected) || null;

  const startCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan: plan.key, name, email, phone }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.subscriptionSessionId) {
        setError(ERROR_TEXT[d.error] || d.message || "Could not start checkout. Please try again.");
        setBusy(false);
        return;
      }
      await openSubscriptionCheckout(d.subscriptionSessionId, d.mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start checkout. Please try again.");
      setBusy(false);
    }
  };

  return (
    <SiteShell>
      <section className="container mx-auto px-6 py-16 max-w-5xl">
        {mode === "sandbox" && (
          <div className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 text-sm text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p>
              <span className="font-semibold">Test mode.</span> Checkout is connected to the Cashfree sandbox. No real
              money is charged and no subscription is created.
            </p>
          </div>
        )}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h1 className="text-3xl md:text-5xl font-bold mb-4">Simple pricing</h1>
          <p className="text-muted-foreground text-lg">One plan with every feature. Pay monthly or save with yearly.</p>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`bg-[var(--glass-medium)] backdrop-blur-2xl border rounded-3xl p-8 shadow-[var(--shadow-lg)] ${
                p.highlight ? "border-primary/40 shadow-[var(--shadow-glow)]" : "border-[var(--glass-border)]"
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">{p.name}</h2>
                {p.highlight && (
                  <span className="text-xs px-3 py-1 rounded-full bg-primary/15 text-primary border border-primary/30">
                    Best value
                  </span>
                )}
              </div>
              <div className="flex items-end gap-1 mb-1">
                <span className="text-5xl font-bold">{formatInr(p.total)}</span>
                <span className="text-muted-foreground mb-1">/ {p.period}</span>
              </div>
              <p className="text-xs text-muted-foreground mb-2">
                {formatInr(p.base)} + {PRICING.gstRate}% GST, inclusive
              </p>
              <p className="text-sm text-muted-foreground mb-6">{p.note}</p>
              <ul className="space-y-3 mb-8">
                {included.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button
                variant={p.highlight ? "glass-white" : "glass"}
                className="w-full h-12 text-base"
                onClick={() => {
                  setSelected(p.key);
                  setError(null);
                }}
              >
                Subscribe
              </Button>
            </div>
          ))}
        </div>
        <div className="mt-10 bg-[var(--glass-light)] border border-[var(--glass-border)] rounded-2xl p-6 text-sm text-muted-foreground leading-relaxed">
          <p className="mb-2">
            <span className="text-foreground font-medium">Billing:</span> prices are in Indian Rupees and include{" "}
            {PRICING.gstRate}% GST. You pay the first period at checkout and approve a UPI AutoPay or card mandate for
            renewals, which are charged automatically on the renewal date until you cancel. A GST invoice is issued for
            every payment.
          </p>
          <p>
            Payments are processed securely by Cashfree Payments. See our{" "}
            <Link to="/refund-policy" className="text-primary hover:underline">Refund & Cancellation Policy</Link> and{" "}
            <Link to="/terms" className="text-primary hover:underline">Terms & Conditions</Link>.
          </p>
        </div>
      </section>

      <Dialog open={plan !== null} onOpenChange={(o) => !o && !busy && setSelected(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Subscribe to ShipSight {plan?.name}</DialogTitle>
            <DialogDescription>
              {plan && (
                <>
                  {formatInr(plan.total)} now, then {formatInr(plan.total)} every {plan.period} (GST included).
                  {mode === "sandbox" && " Test mode: no real money is charged."}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={startCheckout} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sub-name">Name</Label>
              <Input id="sub-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sub-email">Email</Label>
              <Input
                id="sub-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sub-phone">Mobile number</Label>
              <Input
                id="sub-phone"
                type="tel"
                inputMode="numeric"
                placeholder="10-digit mobile"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                required
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" variant="glass-white" className="w-full h-11" disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : `Continue to payment`}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              You will be taken to Cashfree to pay securely by UPI or card.
            </p>
          </form>
        </DialogContent>
      </Dialog>
    </SiteShell>
  );
};

export default Pricing;
