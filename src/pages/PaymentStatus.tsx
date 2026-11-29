import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteShell } from "@/components/SiteShell";
import { COMPANY } from "@/lib/company";

type StatusResponse = {
  status: string;
  authStatus: string | null;
  plan: string | null;
  nextCharge: string | null;
  mode: "sandbox" | "production";
};

const SUCCESS = new Set(["ACTIVE"]);
const PENDING = new Set(["INITIALIZED", "BANK_APPROVAL_PENDING"]);

const PaymentStatus = () => {
  const [params] = useSearchParams();
  const sid = params.get("sid") || "";
  const [data, setData] = useState<StatusResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!sid) {
      setFailed(true);
      return;
    }
    let cancelled = false;
    let tries = 0;
    const load = async () => {
      try {
        const r = await fetch(`/api/subscribe?sid=${encodeURIComponent(sid)}`);
        if (!r.ok) throw new Error("status");
        const d: StatusResponse = await r.json();
        if (cancelled) return;
        setData(d);
        // The mandate can take a few seconds to settle after redirect; poll briefly while pending.
        if (PENDING.has(d.status) && tries < 6) {
          tries += 1;
          setTimeout(load, 3000);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [sid]);

  const status = data?.status || "";
  const ok = SUCCESS.has(status);
  const pending = PENDING.has(status);

  return (
    <SiteShell>
      <section className="container mx-auto px-6 py-20 max-w-xl text-center">
        {data?.mode === "sandbox" && (
          <p className="mb-6 text-xs uppercase tracking-wide text-amber-300">Test mode: no real money was charged</p>
        )}
        {!data && !failed && (
          <>
            <Loader2 className="w-10 h-10 animate-spin mx-auto mb-4 text-primary" />
            <h1 className="text-2xl font-semibold">Checking your payment...</h1>
          </>
        )}
        {data && ok && (
          <>
            <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-green-400" />
            <h1 className="text-3xl font-bold mb-3">Subscription active</h1>
            <p className="text-muted-foreground mb-8">
              Thank you. Your ShipSight {data.plan === "yearly" ? "yearly" : "monthly"} plan is active
              {data.nextCharge ? `, next renewal on ${new Date(data.nextCharge).toLocaleDateString("en-IN")}` : ""}. We
              will email your GST invoice and set up your account.
            </p>
          </>
        )}
        {data && pending && (
          <>
            <Clock className="w-12 h-12 mx-auto mb-4 text-amber-300" />
            <h1 className="text-3xl font-bold mb-3">Payment pending</h1>
            <p className="text-muted-foreground mb-8">
              Your payment or mandate approval is still being processed. This page will update shortly. If it does not,
              contact us at {COMPANY.supportEmail}.
            </p>
          </>
        )}
        {(failed || (data && !ok && !pending)) && (
          <>
            <XCircle className="w-12 h-12 mx-auto mb-4 text-destructive" />
            <h1 className="text-3xl font-bold mb-3">Payment not completed</h1>
            <p className="text-muted-foreground mb-8">
              The subscription was not set up. No renewal will be charged. You can try again, or contact us at{" "}
              {COMPANY.supportEmail} or {COMPANY.supportPhone}.
            </p>
          </>
        )}
        <Link to="/pricing">
          <Button variant="glass">Back to pricing</Button>
        </Link>
      </section>
    </SiteShell>
  );
};

export default PaymentStatus;
