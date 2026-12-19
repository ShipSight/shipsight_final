import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Copy, Download, FileImage, RotateCcw } from "lucide-react";
import { apiGet } from "@/lib/clipsApi";
import {
  API_TIMEOUT_MS,
  DisputeError,
  ISSUES,
  MARKETPLACES,
  buildClaimText,
  extractFrames,
  fetchClipBlob,
  formatUploaded,
  modeLabel,
  renderEvidenceSheet,
  sellerDisplayName,
  sheetFileName,
  withTimeout,
  type DisputeClip,
  type IssueValue,
  type Marketplace,
} from "@/lib/disputePack";

type Busy = "video" | "sheet" | null;

const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const errorText = (e: unknown, fallback: string) => {
  if (e instanceof DisputeError) return e.message;
  if (e instanceof Error && e.message === "unauthenticated") return "Session expired. Log in again.";
  return fallback;
};

type Props = {
  clip: DisputeClip;
  onClose: () => void;
};

const DisputePackDialog = ({ clip, onClose }: Props) => {
  const [marketplace, setMarketplace] = useState<Marketplace>("Amazon");
  const [issue, setIssue] = useState<IssueValue>("damaged");
  const [orderIdInput, setOrderIdInput] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const sellerName = useMemo(() => sellerDisplayName(), []);

  // Claim text follows the fields until the user edits it. After that it is never overwritten.
  const orderId = orderIdInput.trim();
  const generated = useMemo(
    () => buildClaimText({ clip, orderId, marketplace, issue, notes, sellerName }),
    [clip, orderId, marketplace, issue, notes, sellerName],
  );
  const [claim, setClaim] = useState(generated);
  const [claimEdited, setClaimEdited] = useState(false);
  const [editBase, setEditBase] = useState("");

  useEffect(() => {
    if (!claimEdited) setClaim(generated);
  }, [generated, claimEdited]);

  const fieldsChangedSinceEdit = claimEdited && generated !== editBase;

  const onClaimChange = (value: string) => {
    if (!claimEdited) {
      setEditBase(generated);
      setClaimEdited(true);
    }
    setClaim(value);
  };

  const resetClaim = () => {
    setClaimEdited(false);
    setClaim(generated);
  };

  const copyClaim = async () => {
    try {
      await navigator.clipboard.writeText(claim);
      toast.success("Claim text copied");
    } catch {
      toast.error("Could not copy. Select the text and copy it manually.");
    }
  };

  // Output A: same presigned download path the Clips page uses.
  const downloadVideo = async () => {
    setBusy("video");
    try {
      const data = await withTimeout(apiGet({ play: clip.clipId, download: "1" }), API_TIMEOUT_MS, "Timed out.");
      if (!data.url) throw new DisputeError("Could not start the download.");
      const a = document.createElement("a");
      a.href = data.url;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      toast.error(errorText(e, "Could not start the download."));
    } finally {
      setBusy(null);
    }
  };

  // Output B: evidence sheet PNG drawn on a canvas from four frames of the clip.
  const makeSheet = async () => {
    setBusy("sheet");
    try {
      const data = await withTimeout(apiGet({ play: clip.clipId }), API_TIMEOUT_MS, "Timed out loading the clip.");
      if (!data.url) throw new DisputeError("Could not load this clip.");
      const blob = await fetchClipBlob(data.url);
      const frames = await extractFrames(blob);
      const png = await renderEvidenceSheet({ clip, orderId, marketplace, issue, sellerName }, frames);
      saveBlob(png, sheetFileName(clip.orderId, marketplace));
      toast.success("Evidence sheet downloaded");
    } catch (e) {
      toast.error(errorText(e, "Could not create the evidence sheet."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)]">
        <DialogHeader>
          <DialogTitle>Dispute pack</DialogTitle>
          <DialogDescription>Prepare the video, an evidence sheet and claim text for one AWB.</DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-[var(--glass-light)] border border-[var(--glass-border)] p-4 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">AWB</dt>
            <dd className="font-mono font-semibold break-all">{clip.orderId}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Mode</dt>
            <dd>{modeLabel(clip.mode)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Uploaded</dt>
            <dd>{formatUploaded(clip.uploadedAt)}</dd>
          </div>
        </dl>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="dp-marketplace">Marketplace</Label>
            <Select value={marketplace} onValueChange={(v) => setMarketplace(v as Marketplace)}>
              <SelectTrigger id="dp-marketplace" className="h-11 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MARKETPLACES.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="dp-issue">Issue</Label>
            <Select value={issue} onValueChange={(v) => setIssue(v as IssueValue)}>
              <SelectTrigger id="dp-issue" className="h-11 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ISSUES.map((i) => (
                  <SelectItem key={i.value} value={i.value}>
                    {i.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="dp-order-id">Order ID (optional)</Label>
            <Input
              id="dp-order-id"
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value)}
              maxLength={40}
              placeholder="Marketplace order ID"
              className="h-11 rounded-xl bg-[var(--glass-light)] border-[var(--glass-border)]"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dp-notes">Notes (optional)</Label>
            <Input
              id="dp-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
              placeholder="Anything to add"
              className="h-11 rounded-xl bg-[var(--glass-light)] border-[var(--glass-border)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            variant="glass-white"
            className="h-11"
            disabled={busy !== null}
            onClick={downloadVideo}
            aria-label={`Download video for AWB ${clip.orderId}`}
          >
            <Download className="w-4 h-4 mr-2" /> {busy === "video" ? "Starting download..." : "Download video"}
          </Button>
          <Button
            variant="glass-white"
            className="h-11"
            disabled={busy !== null}
            onClick={makeSheet}
            aria-label={`Create evidence sheet PNG for AWB ${clip.orderId}`}
          >
            <FileImage className="w-4 h-4 mr-2" /> {busy === "sheet" ? "Creating sheet..." : "Evidence sheet (PNG)"}
          </Button>
        </div>
        {busy === "sheet" && (
          <p className="text-xs text-muted-foreground -mt-2">Downloading the clip and reading frames. This can take a little while.</p>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="dp-claim">Claim text</Label>
            <div className="flex gap-2">
              <Button variant="ghost" className="h-9 px-3" onClick={resetClaim} disabled={!claimEdited && !fieldsChangedSinceEdit}>
                <RotateCcw className="w-4 h-4 mr-2" /> Reset text
              </Button>
              <Button variant="ghost" className="h-9 px-3" onClick={copyClaim}>
                <Copy className="w-4 h-4 mr-2" /> Copy
              </Button>
            </div>
          </div>
          <Textarea
            id="dp-claim"
            value={claim}
            onChange={(e) => onClaimChange(e.target.value)}
            className="min-h-[220px] rounded-xl bg-[var(--glass-light)] border-[var(--glass-border)] font-mono text-xs"
          />
          {fieldsChangedSinceEdit && (
            <p className="text-xs text-muted-foreground" role="status">
              You edited this text, so changes to the fields were not applied. Use Reset text to regenerate it.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DisputePackDialog;
