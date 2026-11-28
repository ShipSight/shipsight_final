import { LegalPage } from "@/components/SiteShell";
import { COMPANY, LEGAL_LAST_UPDATED } from "@/lib/company";

const Delivery = () => (
  <LegalPage
    title="Shipping & Delivery Policy"
    updated={LEGAL_LAST_UPDATED}
    intro={
      <p>
        ShipSight is a software-as-a-service product delivered online. We do not ship any physical goods, and no
        shipping charges apply.
      </p>
    }
    sections={[
      {
        heading: "How the Service is delivered",
        body: (
          <p>
            After your payment is confirmed, your ShipSight subscription is activated and you can sign in at
            vms.shipsight.in using the account details sent to your registered email address. Access is usually
            available within minutes and at the latest within 24 hours of a successful payment.
          </p>
        ),
      },
      {
        heading: "Delivery confirmation",
        body: (
          <p>
            We send a payment receipt and GST invoice to your registered email address. If you have not received your
            access details within 24 hours, email {COMPANY.supportEmail} or call {COMPANY.supportPhone}.
          </p>
        ),
      },
      {
        heading: "Service area",
        body: (
          <p>
            The Service is available online to businesses in India. You need a modern browser (such as recent
            versions of Chrome or Edge), a camera and, optionally, a barcode scanner at the packing station.
          </p>
        ),
      },
    ]}
  />
);

export default Delivery;
