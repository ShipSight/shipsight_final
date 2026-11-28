import { LegalPage } from "@/components/SiteShell";
import { COMPANY, LEGAL_LAST_UPDATED } from "@/lib/company";

const Refund = () => (
  <LegalPage
    title="Refund & Cancellation Policy"
    updated={LEGAL_LAST_UPDATED}
    intro={
      <p>
        This policy explains how to cancel a ShipSight subscription and when you can get a refund. ShipSight is a
        digital software subscription operated by {COMPANY.operator}; no physical goods are shipped.
      </p>
    }
    sections={[
      {
        heading: "Cancelling your subscription",
        body: (
          <>
            <p>
              You can cancel a monthly or yearly subscription at any time by emailing {COMPANY.supportEmail} from your
              registered email address, or by calling {COMPANY.supportPhone}. We confirm every cancellation by email.
            </p>
            <p>
              After cancellation, your subscription will not renew and you will not be charged again. You keep access
              until the end of the billing period you have already paid for.
            </p>
          </>
        ),
      },
      {
        heading: "7-day refund for first-time subscribers",
        body: (
          <p>
            If you are subscribing to ShipSight for the first time and are not satisfied, you can request a full
            refund within 7 days of your first payment. This applies once per business.
          </p>
        ),
      },
      {
        heading: "Renewals and partial periods",
        body: (
          <p>
            Outside the first-time 7-day window, payments are non-refundable and we do not refund unused days of a
            monthly or yearly period. If you forget to cancel before a renewal, contact us within 48 hours of the
            renewal charge and, if you have not used the Service since the renewal, we will refund that renewal.
          </p>
        ),
      },
      {
        heading: "Duplicate or incorrect charges",
        body: (
          <p>
            If you are charged twice for the same period, or charged an amount different from the one shown at
            checkout, we will refund the extra amount in full once verified.
          </p>
        ),
      },
      {
        heading: "How refunds are paid",
        body: (
          <p>
            Approved refunds are issued to the original payment method through our payment partner, Cashfree
            Payments, within 5 to 7 working days of approval. Your bank or card issuer may take additional time to
            show the credit. Refunds are made in Indian Rupees for the amount actually charged, including GST.
          </p>
        ),
      },
      {
        heading: "How to request a refund",
        body: (
          <p>
            Email {COMPANY.supportEmail} with your registered email address, the payment date and the reason for the
            request. We reply within 2 working days.
          </p>
        ),
      },
    ]}
  />
);

export default Refund;
