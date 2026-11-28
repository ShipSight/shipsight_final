import { Mail, Phone, Clock, Building2 } from "lucide-react";
import { SiteShell } from "@/components/SiteShell";
import { COMPANY } from "@/lib/company";

const Contact = () => {
  const items = [
    {
      icon: Mail,
      label: "Email",
      value: COMPANY.supportEmail,
      href: `mailto:${COMPANY.supportEmail}`,
    },
    {
      icon: Phone,
      label: "Phone",
      value: COMPANY.supportPhone,
      href: COMPANY.supportPhoneHref,
    },
    { icon: Clock, label: "Support hours", value: COMPANY.supportHours },
    {
      icon: Building2,
      label: "Business",
      value: `${COMPANY.operator}, ${COMPANY.country} · GSTIN ${COMPANY.gstin}`,
    },
  ];
  return (
    <SiteShell>
      <section className="container mx-auto px-6 py-16 max-w-3xl">
        <h1 className="text-3xl md:text-5xl font-bold mb-4">Contact Us</h1>
        <p className="text-muted-foreground text-lg mb-10">
          Questions about ShipSight, billing, refunds or your account? Reach us using the details below. We reply to
          emails within 1 working day.
        </p>
        <div className="grid sm:grid-cols-2 gap-5">
          {items.map((it) => (
            <div
              key={it.label}
              className="bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)] rounded-3xl p-6"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <it.icon className="w-5 h-5 text-primary" />
                </div>
                <span className="text-sm text-muted-foreground">{it.label}</span>
              </div>
              {it.href ? (
                <a href={it.href} className="text-base font-semibold hover:text-primary transition-colors break-words">
                  {it.value}
                </a>
              ) : (
                <p className="text-base font-semibold break-words">{it.value}</p>
              )}
            </div>
          ))}
        </div>
      </section>
    </SiteShell>
  );
};

export default Contact;
