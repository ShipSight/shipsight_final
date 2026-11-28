import { ShieldCheck, Video, HardDrive, PackageCheck } from "lucide-react";
import { SiteShell } from "@/components/SiteShell";
import { COMPANY } from "@/lib/company";

const values = [
  {
    icon: Video,
    title: "Proof for every order",
    desc: "Every pack is recorded against its order barcode, so a false claim meets real footage.",
  },
  {
    icon: HardDrive,
    title: "Your data stays with you",
    desc: "Recordings save to your own computer, organised by month and mode. We never see your footage.",
  },
  {
    icon: PackageCheck,
    title: "Built for the packing floor",
    desc: "Scan, record, done. No installs, no training, no slowing down dispatch.",
  },
];

const About = () => (
  <SiteShell>
    <section className="container mx-auto px-6 py-16 max-w-4xl">
      <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--glass-medium)] border border-[var(--glass-border)] text-xs font-medium text-muted-foreground mb-6">
        <ShieldCheck className="w-3.5 h-3.5 text-primary" />
        About ShipSight
      </div>
      <h1 className="text-3xl md:text-5xl font-bold mb-6">Packing proof for online sellers</h1>
      <div className="space-y-5 text-muted-foreground leading-relaxed text-lg">
        <p>
          ShipSight is a browser-based video management system for e-commerce sellers. It records a barcode-linked
          video of every order as it is packed, and guided photos of every return as it comes back, so sellers can
          settle "item not received", "wrong item" and "damaged item" disputes with evidence instead of refunds.
        </p>
        <p>
          We built ShipSight for the people who pack and ship: marketplace sellers on Amazon, Flipkart and Meesho,
          D2C brands, returns desks and warehouses. It runs in the browser at the packing station, needs no
          installation, and keeps every recording on the seller's own computer.
        </p>
        <p>
          ShipSight is operated by {COMPANY.operator}, {COMPANY.country} (GSTIN {COMPANY.gstin}).
        </p>
      </div>
      <div className="grid md:grid-cols-3 gap-6 mt-12">
        {values.map((v) => (
          <div
            key={v.title}
            className="bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)] rounded-3xl p-7 shadow-[var(--shadow-lg)]"
          >
            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-5">
              <v.icon className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-lg font-semibold mb-2">{v.title}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{v.desc}</p>
          </div>
        ))}
      </div>
    </section>
  </SiteShell>
);

export default About;
