import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Vault, LayoutGrid, Activity, User, LogOut } from "lucide-react";

function bytes(n) {
  if (!n) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(k)), sizes.length - 1);
  return `${(n / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function Sidebar({ stats }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const pct =
    stats && stats.quota ? Math.min(100, (stats.total_size / stats.quota) * 100) : 0;

  const linkCls = ({ isActive }) =>
    `flex items-center gap-3 px-4 h-11 text-sm border-l-2 transition-colors ${
      isActive
        ? "border-primary bg-surface text-foreground"
        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-surface"
    }`;

  return (
    <aside
      data-testid="sidebar"
      className="hidden md:flex md:w-64 flex-col border-r border-border bg-background"
    >
      <div
        className="flex items-center gap-2 h-16 px-5 border-b border-border cursor-pointer"
        onClick={() => navigate("/")}
        data-testid="sidebar-brand"
      >
        <div className="h-8 w-8 bg-foreground text-background flex items-center justify-center">
          <Vault className="h-4 w-4" strokeWidth={2} />
        </div>
        <div className="leading-tight">
          <div className="font-display font-extrabold text-sm tracking-tight">SecureVault</div>
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            AI · v1
          </div>
        </div>
      </div>

      <nav className="flex-1 py-4">
        <div className="px-5 pb-3 label-mono">Workspace</div>
        <NavLink to="/" end className={linkCls} data-testid="nav-dashboard">
          <LayoutGrid className="h-4 w-4" /> Dashboard
        </NavLink>
        <NavLink to="/activity" className={linkCls} data-testid="nav-activity">
          <Activity className="h-4 w-4" /> Activity
        </NavLink>
        <NavLink to="/profile" className={linkCls} data-testid="nav-profile">
          <User className="h-4 w-4" /> Profile
        </NavLink>
      </nav>

      <div className="border-t border-border p-5 space-y-4">
        <div>
          <div className="label-mono mb-2">Storage</div>
          <div
            data-testid="storage-meter"
            className="h-1.5 w-full bg-surface relative overflow-hidden"
          >
            <div
              className="absolute inset-y-0 left-0 bg-primary"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-xs">
            <span>{bytes(stats?.total_size || 0)}</span>
            <span className="text-muted-foreground">/ {bytes(stats?.quota || 0)}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-9 w-9 bg-foreground text-background flex items-center justify-center font-display font-extrabold text-sm">
            {(user?.name || user?.email || "?").slice(0, 1).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm truncate" data-testid="sidebar-username">
              {user?.name}
            </div>
            <div className="text-xs text-muted-foreground truncate">{user?.email}</div>
          </div>
          <button
            data-testid="sidebar-logout"
            onClick={logout}
            className="h-9 w-9 inline-flex items-center justify-center border border-border hover:border-destructive hover:text-destructive transition-colors"
            aria-label="Logout"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

export { bytes };
