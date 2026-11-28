import { CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SiteShell } from "@/components/SiteShell";
import { COMPANY, PRICING } from "@/lib/company";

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

const plans = [
  {
    name: "Monthly",
    price: PRICING.monthlyUsd,
    period: "month",
    note: "Billed every month. Cancel anytime.",
    highlight: false,
  },
  {
    name: "Yearly",
    price: PRICING.yearlyUsd,
    period: "year",
    note: `Billed once a year. Save $${PRICING.monthlyUsd * 12 - PRICING.yearlyUsd}, 2 months free.`,
    highlight: true,
  },
];

const Pricing = () => (
  <SiteShell>
    <section className="container mx-auto px-6 py-16 max-w-5xl">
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
            <div className="flex items-end gap-1 mb-2">
              <span className="text-5xl font-bold">${p.price}</span>
              <span className="text-muted-foreground mb-1">/ {p.period}</span>
            </div>
            <p className="text-sm text-muted-foreground mb-6">{p.note}</p>
            <ul className="space-y-3 mb-8">
              {included.map((f) => (
                <li key={f} className="flex items-start gap-3 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <a href={`mailto:${COMPANY.supportEmail}?subject=ShipSight%20${p.name}%20plan`}>
              <Button variant={p.highlight ? "glass-white" : "glass"} className="w-full h-12 text-base">
                Get started
              </Button>
            </a>
          </div>
        ))}
      </div>
      <div className="mt-10 bg-[var(--glass-light)] border border-[var(--glass-border)] rounded-2xl p-6 text-sm text-muted-foreground leading-relaxed">
        <p className="mb-2">
          <span className="text-foreground font-medium">Billing in India:</span> prices are listed in US dollars.
          Payments are charged in Indian Rupees (INR) at the prevailing USD to INR exchange rate on the date of
          payment, plus {PRICING.gstRate}% GST. The exact INR amount, including GST, is shown before you pay, and a GST
          invoice is issued for every payment.
        </p>
        <p>
          Payments are processed securely by Cashfree Payments. See our{" "}
          <Link to="/refund-policy" className="text-primary hover:underline">Refund & Cancellation Policy</Link> and{" "}
          <Link to="/terms" className="text-primary hover:underline">Terms & Conditions</Link>.
        </p>
      </div>
    </section>
  </SiteShell>
);

export default Pricing;
