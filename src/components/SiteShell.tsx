import { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import logoUrl from "../../logo.png";
import { COMPANY } from "@/lib/company";

export const legalLinks = [
  { to: "/pricing", label: "Pricing" },
  { to: "/about", label: "About Us" },
  { to: "/contact", label: "Contact Us" },
  { to: "/terms", label: "Terms & Conditions" },
  { to: "/privacy", label: "Privacy Policy" },
  { to: "/refund-policy", label: "Refund & Cancellation" },
  { to: "/delivery-policy", label: "Shipping & Delivery" },
];

export const useGoToVms = () => {
  const navigate = useNavigate();
  return () => {
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    const isLocal =
      host === "localhost" ||
      host === "127.0.0.1" ||
      /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) ||
      host.endsWith(".vercel.app");
    if (isLocal) {
      navigate("/vms");
    } else {
      window.location.href = "https://vms.shipsight.in/";
    }
  };
};

export const SiteBackground = () => (
  <div className="fixed inset-0 overflow-hidden pointer-events-none">
    <div className="absolute inset-0 bg-gradient-to-br from-[#0a0f1e] via-[#0d1117] to-[#050810]" />
    <div className="absolute -top-40 -right-40 w-[32rem] h-[32rem] rounded-full bg-primary/10 blur-3xl" />
    <div className="absolute top-1/3 -left-40 w-[28rem] h-[28rem] rounded-full bg-primary/5 blur-3xl" />
  </div>
);

export const SiteHeader = () => {
  const goToVms = useGoToVms();
  return (
    <header className="border-b border-[var(--glass-border)] bg-[var(--glass-light)] backdrop-blur-2xl sticky top-0 z-50">
      <div className="container mx-auto px-6 py-3 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)] shadow-[var(--shadow-lg)] flex items-center justify-center">
            <img src={logoUrl} alt="ShipSight Logo" className="w-8 h-8 object-contain" />
          </div>
          <div>
            <span className="block text-xl font-bold tracking-tight bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
              ShipSight
            </span>
            <span className="block text-xs text-muted-foreground font-medium">
              One platform for all your shipments
            </span>
          </div>
        </Link>
        <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
          <Link to="/#features" className="hover:text-foreground transition-colors">Features</Link>
          <Link to="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
          <Link to="/about" className="hover:text-foreground transition-colors">About</Link>
          <Link to="/contact" className="hover:text-foreground transition-colors">Contact</Link>
        </nav>
        <Button variant="glass-white" className="h-11 px-6 gap-2" onClick={goToVms}>
          Go to VMS <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </header>
  );
};

export const SiteFooter = () => (
  <footer className="border-t border-[var(--glass-border)] bg-[var(--glass-light)] backdrop-blur-2xl">
    <div className="container mx-auto px-6 py-10">
      <div className="flex flex-col lg:flex-row gap-8 justify-between">
        <div className="max-w-sm">
          <div className="flex items-center gap-3 mb-3">
            <img src={logoUrl} alt="ShipSight Logo" className="w-7 h-7 object-contain" />
            <span className="text-sm font-semibold">ShipSight</span>
          </div>
          <p className="text-sm text-muted-foreground">
            ShipSight is operated by {COMPANY.operator}, {COMPANY.country}.
            <br />
            GSTIN: {COMPANY.gstin}
          </p>
          <p className="text-sm text-muted-foreground mt-3">
            <a href={`mailto:${COMPANY.supportEmail}`} className="hover:text-foreground transition-colors">
              {COMPANY.supportEmail}
            </a>
            <br />
            <a href={COMPANY.supportPhoneHref} className="hover:text-foreground transition-colors">
              {COMPANY.supportPhone}
            </a>
          </p>
        </div>
        <nav className="grid grid-cols-2 sm:grid-cols-3 gap-x-10 gap-y-3 text-sm text-muted-foreground">
          {legalLinks.map((l) => (
            <Link key={l.to} to={l.to} className="hover:text-foreground transition-colors">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mt-8 pt-6 border-t border-[var(--glass-border)] text-xs text-muted-foreground">
        © {new Date().getFullYear()} {COMPANY.operator}. All rights reserved. Subject to Amritsar jurisdiction.
      </div>
    </div>
  </footer>
);

export const SiteShell = ({ children }: { children: ReactNode }) => (
  <div className="min-h-screen bg-[hsl(var(--background))] text-foreground overflow-x-hidden">
    <SiteBackground />
    <div className="relative z-10 flex flex-col min-h-screen">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  </div>
);

export type LegalSection = { heading: string; body: ReactNode };

export const LegalPage = ({
  title,
  intro,
  updated,
  sections,
}: {
  title: string;
  intro?: ReactNode;
  updated: string;
  sections: LegalSection[];
}) => (
  <SiteShell>
    <section className="container mx-auto px-6 py-16 max-w-4xl">
      <h1 className="text-3xl md:text-4xl font-bold mb-3">{title}</h1>
      <p className="text-sm text-muted-foreground mb-8">Last updated: {updated}</p>
      {intro && <div className="text-muted-foreground leading-relaxed mb-10">{intro}</div>}
      <div className="space-y-8">
        {sections.map((s, i) => (
          <div
            key={s.heading}
            className="bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)] rounded-3xl p-7"
          >
            <h2 className="text-lg font-semibold mb-3">
              {i + 1}. {s.heading}
            </h2>
            <div className="text-sm text-muted-foreground leading-relaxed space-y-3">{s.body}</div>
          </div>
        ))}
      </div>
    </section>
  </SiteShell>
);
