import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { ArrowLeft, Play, Download, Search, CloudOff, RefreshCw, Film, Trash2, FileText } from "lucide-react";
import logoUrl from "../../logo.png";
import { apiGet, type ClipRow } from "@/lib/clipsApi";
import DisputePackDialog from "@/components/DisputePackDialog";

const formatSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "-";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const formatDate = (ms: number) => (ms ? new Date(ms).toLocaleString() : "-");

const Clips = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [clips, setClips] = useState<ClipRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [playing, setPlaying] = useState<{ clip: ClipRow; url: string } | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ClipRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [packClip, setPackClip] = useState<ClipRow | null>(null);

  // Debounce the search box so each keystroke does not hit the API.
  useEffect(() => {
    const t = setTimeout(() => setTerm(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params: Record<string, string> = { limit: "50" };
    if (term) params.q = term;
    apiGet(params)
      .then((data) => {
        if (!cancelled) setClips(Array.isArray(data?.clips) ? data.clips : []);
      })
      .catch((e) => {
        if (!cancelled) {
          setClips([]);
          setError(e?.message === "unauthenticated" ? "unauthenticated" : "Could not load cloud clips.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [term, reloadKey]);

  const openPlayer = async (clip: ClipRow) => {
    setBusyId(clip.clipId);
    setPlayError(null);
    try {
      const data = await apiGet({ play: clip.clipId });
      setPlaying({ clip, url: data.url });
    } catch (e) {
      setPlayError(e instanceof Error && e.message === "unauthenticated" ? "Session expired. Log in again." : "Could not open this clip.");
    } finally {
      setBusyId(null);
    }
  };

  const download = async (clip: ClipRow) => {
    setBusyId(clip.clipId);
    try {
      const data = await apiGet({ play: clip.clipId, download: "1" });
      const a = document.createElement("a");
      a.href = data.url;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setPlayError("Could not start the download.");
    } finally {
      setBusyId(null);
    }
  };

  const deleteClip = async (clip: ClipRow) => {
    setDeletingId(clip.clipId);
    try {
      const res = await fetch("/api/clips", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", clipId: clip.clipId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok !== true) throw new Error(data?.error || "request_failed");
      setClips((prev) => prev.filter((c) => c.clipId !== clip.clipId));
      toast.success("Clip deleted");
    } catch {
      toast.error("Could not delete this clip.");
    } finally {
      setDeletingId(null);
    }
  };

  const sessionExpired = error === "unauthenticated";

  return (
    <div className="min-h-screen bg-[hsl(var(--background))] text-foreground">
      <header className="border-b border-[var(--glass-border)] bg-[var(--glass-light)] backdrop-blur-2xl sticky top-0 z-50">
        <div className="container mx-auto px-8 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)] shadow-[var(--shadow-lg)] flex items-center justify-center">
                <img src={logoUrl} alt="ShipSight Logo" className="w-8 h-8 object-contain" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                  Cloud clips
                </h1>
                <p className="text-xs text-muted-foreground font-medium">Search uploaded recordings by AWB</p>
              </div>
            </div>
            <Button variant="glass-white" onClick={() => navigate("/dashboard")} className="h-11 px-6">
              <ArrowLeft className="w-4 h-4 mr-2" /> Dashboard
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-8 py-10 max-w-4xl">
        <div className="bg-[var(--glass-medium)] backdrop-blur-3xl border border-[var(--glass-border)] rounded-3xl p-6 shadow-[var(--shadow-glow)]">
          <div className="relative mb-6">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Exact AWB, e.g. 100234"
              aria-label="Search by AWB"
              className="h-12 pl-11 rounded-2xl bg-[var(--glass-light)] border-[var(--glass-border)]"
            />
          </div>

          {playError && (
            <p className="text-sm text-destructive mb-4" role="alert">
              {playError}
            </p>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-muted-foreground">Loading clips...</div>
          ) : sessionExpired ? (
            <div className="py-16 text-center">
              <CloudOff className="w-10 h-10 mx-auto text-muted-foreground/40 mb-4" />
              <p className="text-sm text-muted-foreground">Your session expired. Log in again to see cloud clips.</p>
              <Button variant="glass-white" className="mt-6 h-11 px-6" onClick={() => navigate("/vms")}>
                Go to login
              </Button>
            </div>
          ) : error ? (
            <div className="py-16 text-center">
              <CloudOff className="w-10 h-10 mx-auto text-muted-foreground/40 mb-4" />
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button variant="glass-white" className="mt-6 h-11 px-6" onClick={() => setReloadKey((k) => k + 1)}>
                <RefreshCw className="w-4 h-4 mr-2" /> Try again
              </Button>
            </div>
          ) : clips.length === 0 ? (
            <div className="py-16 text-center">
              <div className="p-4 rounded-2xl bg-[var(--glass-light)] border border-[var(--glass-border)] inline-block mb-4">
                <Film className="w-10 h-10 text-muted-foreground/40" />
              </div>
              <p className="text-sm text-muted-foreground">
                {term ? `No clips found for AWB "${term}"` : "No cloud clips yet"}
              </p>
              <p className="text-xs text-muted-foreground/60 mt-1">
                {term ? "Search is exact and case-insensitive" : "Clips appear here after they finish uploading"}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--glass-border)]">
              {clips.map((clip) => (
                <li key={clip.clipId} className="py-4 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="font-mono font-semibold truncate">{clip.orderId}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      <span className="capitalize">{clip.mode}</span> · {formatDate(clip.uploadedAt)} · {formatSize(clip.size)}
                    </div>
                  </div>
                  <Button
                    variant="glass-white"
                    className="h-10 px-4"
                    disabled={busyId === clip.clipId}
                    onClick={() => openPlayer(clip)}
                    aria-label={`Play clip for AWB ${clip.orderId}`}
                  >
                    <Play className="w-4 h-4 mr-2" /> Play
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-10 px-3"
                    disabled={busyId === clip.clipId}
                    onClick={() => download(clip)}
                    aria-label={`Download clip for AWB ${clip.orderId}`}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-10 px-3"
                    disabled={busyId === clip.clipId || deletingId === clip.clipId}
                    onClick={() => setPackClip(clip)}
                    aria-label={`Dispute pack for AWB ${clip.orderId}`}
                    title="Dispute pack"
                  >
                    <FileText className="w-4 h-4 sm:mr-2" />
                    <span className="hidden sm:inline">Dispute pack</span>
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-10 px-3"
                    disabled={busyId === clip.clipId || deletingId === clip.clipId}
                    onClick={() => setPendingDelete(clip)}
                    aria-label="Delete clip"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>

      {packClip && <DisputePackDialog key={packClip.clipId} clip={packClip} onClose={() => setPackClip(null)} />}

      <Dialog open={!!playing} onOpenChange={(open) => { if (!open) setPlaying(null); }}>
        <DialogContent className="max-w-3xl bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)]">
          <DialogHeader>
            <DialogTitle>
              AWB {playing?.clip.orderId} · <span className="capitalize">{playing?.clip.mode}</span>
            </DialogTitle>
          </DialogHeader>
          {playing && (
            <div className="space-y-4">
              <video key={playing.url} controls autoPlay src={playing.url} className="w-full rounded-2xl bg-black" />
              <div className="flex justify-end">
                <Button variant="glass-white" className="h-10 px-4" onClick={() => download(playing.clip)}>
                  <Download className="w-4 h-4 mr-2" /> Download
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <AlertDialogContent className="bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this clip?</AlertDialogTitle>
            <AlertDialogDescription>
              AWB {pendingDelete?.orderId} will be permanently deleted from cloud storage. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => {
                if (pendingDelete) deleteClip(pendingDelete);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Clips;
