import { Link } from "react-router-dom";
import { LegalPage } from "@/components/SiteShell";
import { COMPANY, LEGAL_LAST_UPDATED } from "@/lib/company";

const Terms = () => (
  <LegalPage
    title="Terms & Conditions"
    updated={LEGAL_LAST_UPDATED}
    intro={
      <p>
        These Terms & Conditions ("Terms") govern your access to and use of ShipSight, including the website at{" "}
        {COMPANY.website}, the video management system at vms.shipsight.in, and any related services (together, the
        "Service"). ShipSight is operated by {COMPANY.operator} (GSTIN {COMPANY.gstin}), {COMPANY.country} ("we", "us",
        "our"). By creating an account, subscribing, or using the Service, you agree to these Terms. If you do not
        agree, do not use the Service.
      </p>
    }
    sections={[
      {
        heading: "The Service",
        body: (
          <p>
            ShipSight is a browser-based packing-video tool for e-commerce sellers. It lets you scan or enter an order
            barcode, record a video of the order being packed (Forward mode), capture guided photos of returned items
            (Reverse mode), and keep an automatic Excel log of each session. Recordings and logs are saved to a folder
            on your own computer that you choose; they are not uploaded to our servers.
          </p>
        ),
      },
      {
        heading: "Eligibility and accounts",
        body: (
          <>
            <p>
              You must be at least 18 years old and able to enter into a binding contract under Indian law to use the
              Service. If you use the Service on behalf of a business, you confirm that you are authorised to bind that
              business to these Terms.
            </p>
            <p>
              You are responsible for keeping your login credentials confidential and for all activity under your
              account. Tell us immediately at {COMPANY.supportEmail} if you suspect unauthorised use. One subscription
              covers one account; sharing an account across separate businesses is not permitted.
            </p>
          </>
        ),
      },
      {
        heading: "Subscriptions, pricing and payment",
        body: (
          <>
            <p>
              Paid access is offered on a monthly or yearly subscription. Current plans and prices are listed on our{" "}
              <Link to="/pricing" className="text-primary hover:underline">Pricing page</Link>. Prices are fixed amounts
              in Indian Rupees (INR) and include applicable GST (currently 18%). Subscriptions renew automatically through
              a UPI AutoPay or card mandate that you approve at checkout; you pay the first period at signup and each later
              period is charged on its renewal date until you cancel. The exact amount is shown to you before you confirm
              payment.
            </p>
            <p>
              Payments are processed by our payment partner, Cashfree Payments. We do not see or store your full card,
              UPI or bank details. A GST-compliant invoice is issued for every payment.
            </p>
            <p>
              Unless you cancel, a subscription renews at the end of each billing period for the same period. We may
              change prices for future billing periods; we will notify you by email at least 15 days before a new price
              applies to your subscription.
            </p>
          </>
        ),
      },
      {
        heading: "Cancellation and refunds",
        body: (
          <p>
            You can cancel at any time. Cancellation, refund eligibility and refund timelines are described in our{" "}
            <Link to="/refund-policy" className="text-primary hover:underline">Refund & Cancellation Policy</Link>, which
            forms part of these Terms.
          </p>
        ),
      },
      {
        heading: "Acceptable use",
        body: (
          <>
            <p>You agree not to:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>use the Service for any unlawful purpose or in violation of any applicable law;</li>
              <li>record people without the notice or consent required by law at your premises;</li>
              <li>attempt to gain unauthorised access to the Service, other accounts, or our systems;</li>
              <li>copy, resell, sublicense, reverse engineer or create derivative works of the Service, except as allowed by law;</li>
              <li>interfere with or disrupt the Service, including by introducing malware or excessive automated requests.</li>
            </ul>
          </>
        ),
      },
      {
        heading: "Your content and data",
        body: (
          <p>
            You own the videos, photos and logs you create with ShipSight. Because they are stored on your own device,
            you are responsible for backing them up and for deciding how long to keep them. We cannot recover recordings
            that are deleted or lost on your device. Our handling of personal data is described in our{" "}
            <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link>.
          </p>
        ),
      },
      {
        heading: "Intellectual property",
        body: (
          <p>
            The Service, including its software, design, logo and the ShipSight name, belongs to us or our licensors.
            A subscription gives you a limited, non-exclusive, non-transferable right to use the Service for your own
            business during the subscription period. No other rights are granted.
          </p>
        ),
      },
      {
        heading: "Availability and changes",
        body: (
          <p>
            We aim to keep the Service available and working well, but we do not guarantee that it will be
            uninterrupted or error-free. The Service depends on your browser, camera, barcode scanner and computer
            meeting reasonable requirements. We may update, improve or change features from time to time.
          </p>
        ),
      },
      {
        heading: "Disclaimer and limitation of liability",
        body: (
          <>
            <p>
              The Service is provided on an "as is" and "as available" basis. ShipSight helps you collect evidence of
              packing and returns, but we do not guarantee the outcome of any claim, dispute or chargeback with a
              marketplace, courier or customer.
            </p>
            <p>
              To the maximum extent permitted by law, we are not liable for any indirect, incidental, special or
              consequential losses, or for loss of profits, revenue, data or goodwill. Our total liability for any
              claim relating to the Service is limited to the amount you paid us for the Service in the 3 months
              before the event giving rise to the claim.
            </p>
          </>
        ),
      },
      {
        heading: "Suspension and termination",
        body: (
          <p>
            We may suspend or terminate your access if you breach these Terms, fail to pay, or use the Service in a way
            that could harm us, other users or third parties. You may stop using the Service and cancel your
            subscription at any time.
          </p>
        ),
      },
      {
        heading: "Governing law and disputes",
        body: (
          <p>
            These Terms are governed by the laws of India. Any dispute will first be raised with us at{" "}
            {COMPANY.supportEmail} so we can try to resolve it informally. If it is not resolved within 30 days, it
            will be subject to the exclusive jurisdiction of the courts at Amritsar, Punjab, India.
          </p>
        ),
      },
      {
        heading: "Changes to these Terms",
        body: (
          <p>
            We may update these Terms from time to time. The "Last updated" date above shows when they last changed.
            For material changes, we will notify subscribers by email before the changes take effect.
          </p>
        ),
      },
      {
        heading: "Contact and grievances",
        body: (
          <p>
            Questions or complaints about these Terms or the Service can be sent to {COMPANY.supportEmail} or{" "}
            {COMPANY.supportPhone} ({COMPANY.supportHours}). We acknowledge grievances within 48 hours and aim to
            resolve them within 30 days.
          </p>
        ),
      },
    ]}
  />
);

export default Terms;
