export type ClipRow = { clipId: string; orderId: string; mode: "forward" | "reverse"; size: number; uploadedAt: number };

// Returns { error: "unauthenticated" } on 401 so the page can ask for a new login.
export type ApiReply = { clips?: ClipRow[]; url?: string; error?: string };

export async function apiGet(params: Record<string, string>): Promise<ApiReply> {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`/api/clips?${qs}`, { credentials: "same-origin", cache: "no-store" });
  const data: ApiReply = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("unauthenticated");
  if (!res.ok) throw new Error(data?.error || "request_failed");
  return data;
}
