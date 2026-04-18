import React, { useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Dropzone from "@/components/Dropzone";
import FileCard from "@/components/FileCard";
import FilePreviewModal from "@/components/FilePreviewModal";
import ThemeToggle from "@/components/ThemeToggle";
import api from "@/lib/api";
import { Search, LayoutGrid, List, RefreshCw, FileBox, User as UserIcon } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

const EMPTY_IMG =
  "https://static.prod-images.emergentagent.com/jobs/dd4d4b75-6812-4c65-a8e2-cc427b209c49/images/e3f52e757cc4f28835ea75dc20b88748cb5ef1addf1f64d01919ee61a5141561.png";

export default function Dashboard() {
  const [files, setFiles] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [view, setView] = useState("grid");
  const [selected, setSelected] = useState(null);
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [fRes, sRes] = await Promise.all([
        api.get("/files", { params: { category, q: q || undefined } }),
        api.get("/me/stats"),
      ]);
      setFiles(fRes.data);
      setStats(sRes.data);
    } finally {
      setLoading(false);
    }
  }, [category, q]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Poll every 6s for pending AI results when there are any
  useEffect(() => {
    const hasPending = files.some((f) => f.ai_status === "pending");
    if (!hasPending) return;
    const t = setInterval(loadAll, 6000);
    return () => clearInterval(t);
  }, [files, loadAll]);

  const categories = useMemo(
    () => [
      { key: "all", label: "All", icon: FileBox },
      { key: "image", label: "Images" },
      { key: "video", label: "Videos" },
      { key: "document", label: "Documents" },
    ],
    []
  );

  const onUploaded = () => loadAll();
  const onDelete = (id) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    api.get("/me/stats").then((r) => setStats(r.data)).catch(() => {});
  };
  const onChange = (next) => {
    setFiles((prev) => prev.map((f) => (f.id === next.id ? next : f)));
    if (selected?.id === next.id) setSelected(next);
  };

  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar stats={stats} />

      <main className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-border px-5 md:px-8 flex items-center gap-3">
          <div className="md:hidden h-9 w-9 bg-foreground text-background flex items-center justify-center font-display font-extrabold">
            SV
          </div>
          <div className="flex-1 flex items-center gap-2">
            <div className="relative w-full max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                data-testid="search-input"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search files, tags…"
                className="h-9 w-full border border-border bg-background pl-9 pr-3 outline-none focus:border-primary transition-colors font-mono text-xs"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              data-testid="refresh-button"
              onClick={loadAll}
              className="h-9 w-9 inline-flex items-center justify-center border border-border hover:border-primary transition-colors"
              aria-label="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <ThemeToggle />
            <div className="md:hidden flex items-center gap-1">
              <NavLink
                to="/profile"
                className="h-9 w-9 inline-flex items-center justify-center border border-border"
                data-testid="mobile-profile-link"
              >
                <UserIcon className="h-4 w-4" />
              </NavLink>
              <button
                onClick={logout}
                data-testid="mobile-logout"
                className="h-9 px-3 text-xs font-mono uppercase tracking-[0.15em] border border-border hover:border-destructive hover:text-destructive"
              >
                Out
              </button>
            </div>
          </div>
        </header>

        <div className="p-5 md:p-8 space-y-6">
          <div className="flex items-end justify-between flex-wrap gap-4">
            <div>
              <div className="label-mono mb-1">Vault · {user?.email}</div>
              <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
                Your encrypted library
              </h1>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs">
              <div className="px-3 h-9 border border-border inline-flex items-center gap-2">
                <span className="text-muted-foreground">FILES</span>
                <span className="font-bold" data-testid="stat-total-count">
                  {stats?.total_count ?? 0}
                </span>
              </div>
              <div className="px-3 h-9 border border-border inline-flex items-center gap-2">
                <span className="text-muted-foreground">IMG</span>
                <span className="font-bold">{stats?.by_category?.image?.count ?? 0}</span>
              </div>
              <div className="px-3 h-9 border border-border inline-flex items-center gap-2">
                <span className="text-muted-foreground">VID</span>
                <span className="font-bold">{stats?.by_category?.video?.count ?? 0}</span>
              </div>
              <div className="px-3 h-9 border border-border inline-flex items-center gap-2">
                <span className="text-muted-foreground">DOC</span>
                <span className="font-bold">{stats?.by_category?.document?.count ?? 0}</span>
              </div>
            </div>
          </div>

          <Dropzone onUploaded={onUploaded} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={category} onValueChange={setCategory} className="w-auto">
              <TabsList className="sharp-border bg-surface h-10 p-1 rounded-none">
                {categories.map((c) => (
                  <TabsTrigger
                    key={c.key}
                    value={c.key}
                    data-testid={`tab-${c.key}`}
                    className="rounded-none data-[state=active]:bg-background data-[state=active]:shadow-none h-8 px-4 font-mono text-[11px] uppercase tracking-[0.15em]"
                  >
                    {c.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            <div className="flex items-center border border-border">
              <button
                data-testid="view-grid-btn"
                onClick={() => setView("grid")}
                className={`h-9 w-9 inline-flex items-center justify-center ${
                  view === "grid" ? "bg-foreground text-background" : ""
                }`}
                aria-label="Grid"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                data-testid="view-list-btn"
                onClick={() => setView("list")}
                className={`h-9 w-9 inline-flex items-center justify-center ${
                  view === "list" ? "bg-foreground text-background" : ""
                }`}
                aria-label="List"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>

          {loading && files.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="border border-border bg-surface aspect-[4/3] animate-pulse"
                />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div
              data-testid="empty-state"
              className="border border-border p-10 text-center flex flex-col items-center gap-4"
            >
              <img src={EMPTY_IMG} alt="" className="h-40 object-contain" />
              <div>
                <h3 className="font-display font-extrabold text-xl">Nothing here yet</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Drop files above to start building your intelligent vault.
                </p>
              </div>
            </div>
          ) : view === "grid" ? (
            <div
              data-testid="file-grid"
              className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4"
            >
              {files.map((f) => (
                <FileCard
                  key={f.id}
                  file={f}
                  onDelete={onDelete}
                  onChange={onChange}
                  onOpen={(file) => {
                    setSelected(file);
                    setOpen(true);
                  }}
                />
              ))}
            </div>
          ) : (
            <div
              data-testid="file-list"
              className="border border-border divide-y divide-border"
            >
              <div className="grid grid-cols-[1fr_120px_140px_120px] px-4 py-2 bg-surface font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                <div>Name</div>
                <div>Category</div>
                <div>Size</div>
                <div className="text-right">Uploaded</div>
              </div>
              {files.map((f) => (
                <button
                  key={f.id}
                  data-testid={`file-row-${f.id}`}
                  onClick={() => {
                    setSelected(f);
                    setOpen(true);
                  }}
                  className="grid grid-cols-[1fr_120px_140px_120px] items-center px-4 py-3 text-sm hover:bg-surface text-left w-full"
                >
                  <div className="truncate flex items-center gap-3">
                    <span className="h-2 w-2 bg-primary inline-block" />
                    <span className="truncate">{f.original_filename}</span>
                    {f.is_duplicate && (
                      <span className="border border-destructive text-destructive text-[9px] font-mono uppercase tracking-[0.15em] px-1.5 py-0.5">
                        dup
                      </span>
                    )}
                    {f.is_safe === false && (
                      <span className="bg-destructive text-destructive-foreground text-[9px] font-mono uppercase tracking-[0.15em] px-1.5 py-0.5">
                        unsafe
                      </span>
                    )}
                  </div>
                  <div className="capitalize text-muted-foreground">{f.category}</div>
                  <div className="font-mono text-xs">{(f.size / 1024).toFixed(1)} KB</div>
                  <div className="text-right font-mono text-xs text-muted-foreground">
                    {new Date(f.created_at).toLocaleDateString()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <FilePreviewModal
          file={selected}
          open={open}
          onOpenChange={setOpen}
          onChange={onChange}
        />
      </main>
    </div>
  );
}
