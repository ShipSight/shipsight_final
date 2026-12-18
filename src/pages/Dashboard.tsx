import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut, Camera, User, PackageCheck, PackageX, LifeBuoy, Phone, Mail, QrCode, Video, HardDrive, FileArchive, KeyRound, CloudUpload } from "lucide-react";
import logoUrl from "../../logo.png";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

interface DashboardProps {
  onLogout?: () => void;
}

const Dashboard = ({ onLogout }: DashboardProps) => {
  const navigate = useNavigate();
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const user = useMemo(() => {
    try {
      const raw = localStorage.getItem("shipsight_user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);
  // New accounts must replace their starting password before using the app.
  const [forcePw, setForcePw] = useState<boolean>(!!user?.mustChange);
  const [pwOpen, setPwOpen] = useState<boolean>(!!user?.mustChange);
  const handlePwOpenChange = (open: boolean) => {
    if (!open && forcePw) return; // can't dismiss until the password is changed
    setPwOpen(open);
  };

  const handleLogoutClick = () => {
    onLogout?.();
    navigate("/", { replace: true });
  };

  const submitChangePassword = async () => {
    if (!user?.email) return;
    if (newPw.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPw !== confirmPw) {
      toast.error("New passwords do not match.");
      return;
    }
    if (newPw === currentPw) {
      toast.error("Choose a new password, different from the current one.");
      return;
    }
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "change-password", oldPassword: currentPw, newPassword: newPw }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        if (forcePw) {
          setForcePw(false);
          try {
            localStorage.setItem("shipsight_user", JSON.stringify({ ...user, mustChange: false }));
          } catch {}
        }
        setPwOpen(false);
        setCurrentPw("");
        setNewPw("");
        setConfirmPw("");
        toast.success("Password updated");
      } else if (d.error === "same_password") {
        toast.error("Choose a new password, different from the current one.");
      } else if (d.error === "wrong_password") {
        toast.error("Current password is incorrect.");
      } else if (d.error === "unauthenticated") {
        toast.error("Your session expired. Please log in again.");
      } else {
        toast.error("Could not update password. Please try again.");
      }
    } catch {
      toast.error("Could not reach the server.");
    }
  };

  return (
    <>
    <div className="min-h-screen bg-[hsl(var(--background))] text-foreground overflow-hidden">
      {/* Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-br from-[#0a0f1e] via-[#0d1117] to-[#050810]" />
      </div>

      <div className="relative z-10">
        {/* Header */}
        <header className="border-b border-[var(--glass-border)] bg-[var(--glass-light)] backdrop-blur-2xl sticky top-0 z-50">
          <div className="container mx-auto px-8 py-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)] shadow-[var(--shadow-lg)] flex items-center justify-center">
                  <img src={logoUrl} alt="ShipSight Logo" className="w-8 h-8 object-contain" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                    ShipSight
                  </h1>
                  <p className="text-xs text-muted-foreground font-medium">
                    Main Dashboard
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Button variant="glass-white" onClick={handleLogoutClick} className="h-11 px-6">
                  <LogOut className="w-4 h-4 mr-2" /> Logout
                </Button>
              </div>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="container mx-auto px-8 py-10 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Account & Support (Combined) */}
          <div className="bg-[var(--glass-medium)] backdrop-blur-3xl border border-[var(--glass-border)] rounded-3xl p-8 shadow-[var(--shadow-glow)] hover:bg-[var(--glass-hover)] transition-all duration-300 flex flex-col h-full">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 rounded-xl bg-primary/10 border border-primary/20">
                <User className="w-5 h-5 text-primary" />
              </div>
              <h2 className="text-lg font-semibold">Account & Support</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div className="rounded-2xl bg-[var(--glass-light)] border border-[var(--glass-border)] p-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1"><User className="w-3.5 h-3.5" /> <span>Name</span></div>
                <div className="text-sm text-foreground font-medium truncate">{user?.displayName ?? "—"}</div>
              </div>
              <div className="rounded-2xl bg-[var(--glass-light)] border border-[var(--glass-border)] p-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1"><Mail className="w-3.5 h-3.5" /> <span>Email</span></div>
                <div className="text-sm text-foreground font-medium truncate">{user?.email ?? "—"}</div>
              </div>
              <div className="rounded-2xl bg-[var(--glass-light)] border border-[var(--glass-border)] p-4 sm:col-span-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1"><User className="w-3.5 h-3.5" /> <span>Username</span></div>
                <div className="text-sm text-foreground font-medium truncate">{user?.username ?? "—"}</div>
              </div>
              <div className="sm:col-span-2">
                <Button variant="glass-white" className="w-full h-11 px-6 text-sm font-semibold" onClick={() => setPwOpen(true)}>
                  <KeyRound className="w-4 h-4 mr-2" /> Change Password
                </Button>
              </div>
            </div>
            <div className="rounded-2xl bg-[var(--glass-light)] border border-[var(--glass-border)] p-6 mt-auto">
              <div className="flex items-center gap-2 mb-3">
                <div className="p-2 rounded-xl bg-primary/10 border border-primary/20">
                  <LifeBuoy className="w-4 h-4 text-primary" />
                </div>
                <h3 className="text-sm font-semibold">Technical Support</h3>
              </div>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-primary" /> <span className="text-foreground font-medium">+91 942-666-3000</span></p>
                <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-primary" /> <span className="text-foreground font-medium">+1 (734)-288-8659</span></p>
                <p className="flex items-center gap-2"><Mail className="w-4 h-4 text-primary" /> <span className="text-foreground font-medium">support@shipsight.in</span></p>
              </div>
            </div>
          </div>

          {/* VMS Access */}
          <div className="bg-[var(--glass-medium)] backdrop-blur-3xl border border-[var(--glass-border)] rounded-3xl p-8 shadow-[var(--shadow-glow)] hover:bg-[var(--glass-hover)] transition-all duration-300 flex flex-col h-full">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 rounded-xl bg-primary/10 border border-primary/20">
                <Camera className="w-5 h-5 text-primary" />
              </div>
              <h2 className="text-lg font-semibold">Video Management System (VMS)</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-4">Control camera, scan barcodes, and record high‑quality videos with folder organization and logs.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 text-sm text-muted-foreground">
              <div className="flex items-center gap-2"><QrCode className="w-4 h-4 text-primary" /><span>Barcode scanning</span></div>
              <div className="flex items-center gap-2"><Video className="w-4 h-4 text-primary" /><span>Full HD recording</span></div>
              <div className="flex items-center gap-2"><HardDrive className="w-4 h-4 text-primary" /><span>Forward/Reverse folders</span></div>
              <div className="flex items-center gap-2"><FileArchive className="w-4 h-4 text-primary" /><span>Reverse photos ZIP</span></div>
            </div>
            <div className="mt-auto">
              <Button variant="glass-white" className="w-full h-12 px-6 text-base font-semibold hover:bg-[var(--glass-hover)]" onClick={() => navigate("/rec")}>Open VMS</Button>
              <Button variant="glass-white" className="w-full h-12 px-6 text-base font-semibold hover:bg-[var(--glass-hover)] mt-3" onClick={() => navigate("/clips")}>
                <CloudUpload className="w-4 h-4 mr-2" /> Cloud clips
              </Button>
            </div>
          </div>


          {/* Quick Actions removed per request */}
        </main>
      </div>
    </div>

    <Dialog open={pwOpen} onOpenChange={handlePwOpenChange}>
      <DialogContent
        className={`bg-[var(--glass-medium)] backdrop-blur-2xl border border-[var(--glass-border)]${forcePw ? " [&>button]:hidden" : ""}`}
        onEscapeKeyDown={(e) => { if (forcePw) e.preventDefault(); }}
        onPointerDownOutside={(e) => { if (forcePw) e.preventDefault(); }}
        onInteractOutside={(e) => { if (forcePw) e.preventDefault(); }}
      >
        <DialogHeader>
          <DialogTitle>{forcePw ? "Set a new password" : "Change Password"}</DialogTitle>
          {forcePw && (
            <p className="text-sm text-muted-foreground">
              Welcome to ShipSight. For your security, replace the password you were given before you continue.
            </p>
          )}
        </DialogHeader>
        <div className="space-y-3">
          <input
            type="password"
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
            placeholder={forcePw ? "Password you were given" : "Current password"}
            className="w-full px-4 py-3 rounded-xl bg-[var(--glass-light)] border border-[var(--glass-border)]"
          />
          <input
            type="password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            placeholder="New password"
            className="w-full px-4 py-3 rounded-xl bg-[var(--glass-light)] border border-[var(--glass-border)]"
          />
          <input
            type="password"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="Confirm new password"
            className="w-full px-4 py-3 rounded-xl bg-[var(--glass-light)] border border-[var(--glass-border)]"
          />
        </div>
        <DialogFooter className="gap-2">
          {forcePw && (
            <Button variant="ghost" onClick={handleLogoutClick}>Log out</Button>
          )}
          <Button variant="glass-white" onClick={submitChangePassword}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default Dashboard;
