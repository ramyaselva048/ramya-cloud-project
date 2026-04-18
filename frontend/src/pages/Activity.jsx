import React, { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import ThemeToggle from "@/components/ThemeToggle";
import api from "@/lib/api";
import { UploadCloud, Trash2, Share2 } from "lucide-react";

function Icon({ type }) {
  const cls = "h-4 w-4";
  if (type === "upload") return <UploadCloud className={cls} />;
  if (type === "delete") return <Trash2 className={cls} />;
  if (type === "share") return <Share2 className={cls} />;
  return null;
}

export default function Activity() {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [a, s] = await Promise.all([api.get("/activity"), api.get("/me/stats")]);
        setItems(a.data);
        setStats(s.data);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar stats={stats} />
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-border px-5 md:px-8 flex items-center justify-between">
          <div className="label-mono">Activity log</div>
          <ThemeToggle />
        </header>
        <div className="p-5 md:p-8">
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight mb-6">
            Recent activity
          </h1>

          {loading ? (
            <div className="font-mono text-xs text-muted-foreground animate-pulse">
              Loading…
            </div>
          ) : items.length === 0 ? (
            <div
              data-testid="activity-empty"
              className="border border-border p-10 text-center text-muted-foreground"
            >
              No activity yet.
            </div>
          ) : (
            <div data-testid="activity-table" className="border border-border">
              <div className="grid grid-cols-[100px_1fr_180px] md:grid-cols-[100px_1fr_200px_220px] bg-surface px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                <div>Type</div>
                <div>File</div>
                <div className="hidden md:block">Details</div>
                <div className="text-right">When</div>
              </div>
              {items.map((it) => (
                <div
                  key={it.id}
                  data-testid={`activity-row-${it.id}`}
                  className="grid grid-cols-[100px_1fr_180px] md:grid-cols-[100px_1fr_200px_220px] items-center px-4 py-3 text-sm border-t border-border"
                >
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.15em]">
                    <Icon type={it.type} />
                    {it.type}
                  </div>
                  <div className="truncate">{it.filename || "—"}</div>
                  <div className="hidden md:block font-mono text-[11px] text-muted-foreground truncate">
                    {it.type === "upload"
                      ? `${((it.meta?.size || 0) / 1024).toFixed(1)} KB · ${it.meta?.category || ""}${
                          it.meta?.duplicate ? " · dup" : ""
                        }`
                      : it.type === "share"
                      ? `share · ${it.meta?.share_id || ""}`
                      : "—"}
                  </div>
                  <div className="text-right font-mono text-[11px] text-muted-foreground">
                    {new Date(it.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
