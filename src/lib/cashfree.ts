// Loads Cashfree's JS SDK on demand and opens the hosted subscription checkout.
// The SDK only needs the session id created by /api/subscribe; no keys ever reach the browser.

const SDK_URL = "https://sdk.cashfree.com/js/v3/cashfree.js";

type CashfreeFactory = (opts: { mode: "sandbox" | "production" }) => {
  subscriptionsCheckout: (opts: {
    subsSessionId: string;
    redirectTarget?: "_self" | "_blank" | "_top" | "_modal";
  }) => Promise<{ error?: { message?: string } }>;
};

declare global {
  interface Window {
    Cashfree?: CashfreeFactory;
  }
}

let sdkPromise: Promise<CashfreeFactory> | null = null;

function loadSdk(): Promise<CashfreeFactory> {
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SDK_URL;
    s.async = true;
    s.onload = () => (window.Cashfree ? resolve(window.Cashfree) : reject(new Error("Payment library failed to load.")));
    s.onerror = () => {
      sdkPromise = null;
      reject(new Error("Could not load the payment page. Check your connection and try again."));
    };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

export async function openSubscriptionCheckout(sessionId: string, mode: "sandbox" | "production") {
  const factory = await loadSdk();
  const cashfree = factory({ mode });
  const result = await cashfree.subscriptionsCheckout({ subsSessionId: sessionId, redirectTarget: "_self" });
  if (result?.error) throw new Error(result.error.message || "Checkout could not be opened.");
}
