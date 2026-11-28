import { LegalPage } from "@/components/SiteShell";
import { COMPANY, LEGAL_LAST_UPDATED } from "@/lib/company";

const Privacy = () => (
  <LegalPage
    title="Privacy Policy"
    updated={LEGAL_LAST_UPDATED}
    intro={
      <p>
        This Privacy Policy explains what information ShipSight collects, how we use it, and the choices you have.
        ShipSight is operated by {COMPANY.operator}, {COMPANY.country}. It applies to {COMPANY.website},
        vms.shipsight.in and related services.
      </p>
    }
    sections={[
      {
        heading: "Your recordings stay on your device",
        body: (
          <p>
            Packing videos, return photos and the session Excel log are written directly to a folder on your own
            computer that you choose in the browser. They are not uploaded to ShipSight servers, and we cannot view
            them. Order IDs and barcodes you scan are used to name and log these files on your device.
          </p>
        ),
      },
      {
        heading: "Information we collect",
        body: (
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <span className="text-foreground">Account information:</span> your name or business name, email
              address, username and a securely hashed password.
            </li>
            <li>
              <span className="text-foreground">Billing information:</span> plan, payment status, amounts, invoice
              details and your GSTIN if you provide one. Card, UPI and bank details are collected and processed by our
              payment partner Cashfree Payments, not by us.
            </li>
            <li>
              <span className="text-foreground">Support communications:</span> messages you send us by email or
              phone.
            </li>
            <li>
              <span className="text-foreground">Usage and device data:</span> anonymous page-view and performance
              metrics collected through Vercel Analytics and Speed Insights, such as pages visited, browser type and
              approximate region. We do not use this data to track you across other websites.
            </li>
            <li>
              <span className="text-foreground">Browser storage:</span> the VMS stores session and preference data
              (for example, which user is signed in) in your browser's local storage so the app works.
            </li>
          </ul>
        ),
      },
      {
        heading: "How we use information",
        body: (
          <ul className="list-disc pl-5 space-y-1">
            <li>to create and secure your account and let you sign in;</li>
            <li>to process subscription payments and issue GST invoices;</li>
            <li>to provide customer support and send service-related emails (for example, billing or security notices);</li>
            <li>to understand how the website is used and improve the Service;</li>
            <li>to comply with legal, tax and accounting obligations and to prevent fraud or misuse.</li>
          </ul>
        ),
      },
      {
        heading: "Sharing",
        body: (
          <>
            <p>We do not sell your personal data. We share it only with:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Cashfree Payments, to process payments;</li>
              <li>Vercel, which hosts the website and application;</li>
              <li>tax authorities, auditors or law enforcement when required by law.</li>
            </ul>
          </>
        ),
      },
      {
        heading: "Data retention",
        body: (
          <p>
            We keep account information while your account is active. Billing and invoice records are kept for as long
            as Indian tax and accounting law requires. You can ask us to delete your account at any time; we will
            delete or anonymise data we are not legally required to keep.
          </p>
        ),
      },
      {
        heading: "Security",
        body: (
          <p>
            Connections to the Service use HTTPS, access to account data is restricted, and payment data is handled
            by a PCI-DSS-compliant payment partner. No method of transmission or storage is completely secure, but we work
            to protect your information and will notify you if a breach affects your data as required by law.
          </p>
        ),
      },
      {
        heading: "Your rights",
        body: (
          <p>
            Subject to applicable law, including India's Digital Personal Data Protection Act, 2023, you can ask to
            access, correct or delete your personal data, or withdraw consent for optional processing. Email{" "}
            {COMPANY.supportEmail} and we will respond within 30 days.
          </p>
        ),
      },
      {
        heading: "Children",
        body: <p>The Service is meant for businesses and is not directed at anyone under 18.</p>,
      },
      {
        heading: "Changes to this policy",
        body: (
          <p>
            We may update this policy from time to time. The "Last updated" date above shows when it last changed, and
            we will notify subscribers by email of material changes.
          </p>
        ),
      },
      {
        heading: "Contact and grievance officer",
        body: (
          <p>
            For privacy questions or complaints, contact our grievance team at {COMPANY.supportEmail} or{" "}
            {COMPANY.supportPhone}. We acknowledge complaints within 48 hours.
          </p>
        ),
      },
    ]}
  />
);

export default Privacy;
