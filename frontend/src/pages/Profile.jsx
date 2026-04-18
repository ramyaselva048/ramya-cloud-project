import React, { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/context/AuthContext";
import api, { formatApiErrorDetail } from "@/lib/api";
import { toast } from "sonner";

export default function Profile() {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/me/stats").then((r) => setStats(r.data)).catch(() => {});
  }, []);

  const changePw = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/auth/change-password", {
        current_password: current,
        new_password: next,
      });
      toast.success("Password updated");
      setCurrent("");
      setNext("");
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail) || "Failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar stats={stats} />
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-border px-5 md:px-8 flex items-center justify-between">
          <div className="label-mono">Account</div>
          <ThemeToggle />
        </header>
        <div className="p-5 md:p-10 max-w-2xl w-full mx-auto">
          <div className="label-mono mb-2">Profile</div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
            {user?.name}
          </h1>
          <div className="font-mono text-xs text-muted-foreground mt-1">{user?.email}</div>

          <div className="mt-8 grid grid-cols-3 gap-4 font-mono text-xs">
            <div className="border border-border p-4">
              <div className="label-mono">Total files</div>
              <div className="font-display font-extrabold text-2xl mt-2">
                {stats?.total_count ?? 0}
              </div>
            </div>
            <div className="border border-border p-4">
              <div className="label-mono">Used</div>
              <div className="font-display font-extrabold text-2xl mt-2">
                {((stats?.total_size || 0) / (1024 * 1024)).toFixed(1)} MB
              </div>
            </div>
            <div className="border border-border p-4">
              <div className="label-mono">Quota</div>
              <div className="font-display font-extrabold text-2xl mt-2">
                {((stats?.quota || 0) / (1024 * 1024 * 1024)).toFixed(0)} GB
              </div>
            </div>
          </div>

          <form
            onSubmit={changePw}
            data-testid="change-password-form"
            className="mt-10 space-y-4 border-t border-border pt-8"
          >
            <div className="label-mono">Change password</div>
            <div>
              <label className="label-mono block mb-1.5">Current password</label>
              <input
                data-testid="current-password-input"
                type="password"
                required
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                className="h-11 w-full border border-border bg-background px-3 outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="label-mono block mb-1.5">New password</label>
              <input
                data-testid="new-password-input"
                type="password"
                required
                minLength={6}
                value={next}
                onChange={(e) => setNext(e.target.value)}
                className="h-11 w-full border border-border bg-background px-3 outline-none focus:border-primary"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                data-testid="save-password-btn"
                type="submit"
                disabled={saving}
                className="h-11 px-5 bg-foreground text-background font-medium hover:bg-primary transition-colors disabled:opacity-60"
              >
                {saving ? "Saving…" : "Update password"}
              </button>
              <button
                type="button"
                data-testid="profile-logout-btn"
                onClick={logout}
                className="h-11 px-5 border border-border hover:border-destructive hover:text-destructive transition-colors"
              >
                Log out
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
