// Single source of truth for business details shown on public pages
// (footer, contact, legal and pricing). Payment gateways check that these
// match the KYC documents, so change them here, not page by page.

export const COMPANY = {
  brand: "ShipSight",
  operator: "A.S. International",
  gstin: "03ASEPS5089D1ZP",
  supportEmail: "support@shipsight.in",
  supportPhone: "+91 94266 63000",
  supportPhoneHref: "tel:+919426663000",
  website: "https://shipsight.in",
  country: "India",
  supportHours: "Monday to Saturday, 10:00 AM to 6:00 PM IST",
} as const;

// Fixed INR prices. Totals include 18% GST. Must match the plans in api/subscribe.ts and in Cashfree.
export const PRICING = {
  currency: "INR",
  monthlyBase: 4649,
  monthlyTotal: 5486,
  yearlyBase: 46490,
  yearlyTotal: 54858,
  gstRate: 18,
} as const;

export const formatInr = (n: number) => `\u20b9${n.toLocaleString("en-IN")}`;

export const LEGAL_LAST_UPDATED = "29 November 2026";
