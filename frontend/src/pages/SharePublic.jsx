import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Download, Vault, ShieldCheck } from "lucide-react";
import { API } from "@/lib/api";

function bytes(n) {
  if (!n) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(k)), sizes.length - 1);
  return `${(n / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function SharePublic() {
  const { shareId } = useParams();
  const [file, setFile] = useState(null);
  const [blobUrl, setBlobUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(`${API}/share/${shareId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("Not found");
        return r.json();
      })
      .then(async (meta) => {
        setFile(meta);
        if (meta.category === "image" || meta.category === "video") {
          const res = await fetch(`${API}/share/${shareId}/download`);
          if (res.ok) {
            const blob = await res.blob();
            setBlobUrl(URL.createObjectURL(blob));
          }
        }
      })
      .catch(() => setError("Share link not found or revoked."));
  }, [shareId]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="h-16 border-b border-border px-5 md:px-8 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2" data-testid="share-home-link">
          <div className="h-8 w-8 bg-foreground text-background flex items-center justify-center">
            <Vault className="h-4 w-4" />
          </div>
          <span className="font-display font-extrabold">SecureVault AI</span>
        </Link>
        <span className="label-mono">Public share</span>
      </header>
      <main className="flex-1 p-5 md:p-10 max-w-4xl w-full mx-auto">
        {error && (
          <div data-testid="share-error" className="border border-destructive text-destructive p-6">
            {error}
          </div>
        )}
        {!error && !file && (
          <div className="font-mono text-xs text-muted-foreground animate-pulse">
            Loading…
          </div>
        )}
        {file && (
          <div
            data-testid="share-file"
            className="border border-border grid grid-cols-1 md:grid-cols-[1fr_320px]"
          >
            <div className="bg-black min-h-[320px] max-h-[75vh] flex items-center justify-center overflow-hidden">
              {file.category === "image" && blobUrl && (
                <img src={blobUrl} alt={file.original_filename} className="max-h-[75vh] max-w-full object-contain" />
              )}
              {file.category === "video" && blobUrl && (
                <video src={blobUrl} controls className="max-h-[75vh] max-w-full" />
              )}
              {file.category === "document" && (
                <div className="text-white/80 font-mono text-xs uppercase tracking-[0.2em] p-10 text-center">
                  Document preview disabled for shared files.
                  <br />
                  Download to view.
                </div>
              )}
            </div>
            <div className="p-6 space-y-4">
              <div>
                <div className="label-mono">Filename</div>
                <div className="font-display font-extrabold text-lg mt-1 break-all">
                  {file.original_filename}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                <div>
                  <div className="label-mono mb-1">Size</div>
                  <div>{bytes(file.size)}</div>
                </div>
                <div>
                  <div className="label-mono mb-1">Type</div>
                  <div className="truncate">{file.content_type}</div>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 border border-border px-2 py-1 text-[10px] font-mono uppercase tracking-[0.15em]">
                <ShieldCheck className="h-3 w-3" /> Read-only
              </div>
              {file.ai_tags?.length > 0 && (
                <div>
                  <div className="label-mono mb-2">AI Tags</div>
                  <div className="flex flex-wrap gap-1.5">
                    {file.ai_tags.map((t) => (
                      <span
                        key={t}
                        className="bg-accent-ai text-accent-ai-foreground px-2 py-0.5 text-[11px] font-mono"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <a
                data-testid="share-download-btn"
                href={`${API}/share/${shareId}/download`}
                className="h-10 px-4 bg-foreground text-background hover:bg-primary inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="h-4 w-4" /> Download
              </a>
            </div>
          </div>
        )}
      </main>
      <footer className="border-t border-border px-5 md:px-8 py-4 font-mono text-[11px] text-muted-foreground flex items-center justify-between">
        <span>SecureVault AI · encrypted at rest</span>
        <Link to="/signup" className="hover:text-foreground" data-testid="share-signup-link">
          Create your vault →
        </Link>
      </footer>
    </div>
  );
}
