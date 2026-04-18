import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Download, Share2, ShieldAlert, ShieldCheck, Copy } from "lucide-react";
import { toast } from "sonner";
import api, { API } from "@/lib/api";
import { getToken } from "@/context/AuthContext";

function bytes(n) {
  if (!n) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(k)), sizes.length - 1);
  return `${(n / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function FilePreviewModal({ file, open, onOpenChange, onChange }) {
  const [blobUrl, setBlobUrl] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let url;
    if (open && file && (file.category === "image" || file.category === "video")) {
      const token = getToken();
      (async () => {
        try {
          const res = await fetch(`${API}/files/${file.id}/download?auth=${token}`);
          if (!res.ok) return;
          const blob = await res.blob();
          url = URL.createObjectURL(blob);
          if (!cancelled) setBlobUrl(url);
        } catch {
          /* ignore */
        }
      })();
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      setBlobUrl(null);
    };
  }, [open, file]);

  if (!file) return null;

  const doDownload = () => {
    const token = getToken();
    const a = document.createElement("a");
    a.href = `${API}/files/${file.id}/download?auth=${token}`;
    a.download = file.original_filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const doShare = async () => {
    try {
      const { data } = await api.post(`/files/${file.id}/share`);
      onChange?.({ ...file, is_shared: data.is_shared, share_id: data.share_id });
      if (data.is_shared) {
        const link = `${window.location.origin}/share/${data.share_id}`;
        await navigator.clipboard.writeText(link).catch(() => {});
        toast.success("Share link copied");
      } else {
        toast.message("Sharing disabled");
      }
    } catch {
      toast.error("Share failed");
    }
  };

  const copyLink = async () => {
    if (file.share_id) {
      const link = `${window.location.origin}/share/${file.share_id}`;
      await navigator.clipboard.writeText(link).catch(() => {});
      toast.success("Link copied");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="file-preview-modal"
        className="max-w-5xl sharp-border p-0 overflow-hidden grid grid-cols-1 md:grid-cols-[1fr_320px] gap-0"
      >
        <DialogTitle className="sr-only">{file.original_filename}</DialogTitle>
        <DialogDescription className="sr-only">File preview</DialogDescription>
        <div className="bg-black min-h-[320px] max-h-[80vh] flex items-center justify-center overflow-hidden">
          {file.category === "image" && blobUrl && (
            <img
              src={blobUrl}
              alt={file.original_filename}
              className="max-h-[80vh] max-w-full object-contain"
            />
          )}
          {file.category === "video" && blobUrl && (
            <video
              src={blobUrl}
              controls
              className="max-h-[80vh] max-w-full"
              data-testid="preview-video"
            />
          )}
          {file.category === "document" && (
            <div className="text-white/80 font-mono text-xs uppercase tracking-[0.2em] p-10 text-center">
              Document preview not available.
              <br />
              Download to view.
            </div>
          )}
        </div>

        <div className="p-6 space-y-5 bg-background overflow-y-auto max-h-[80vh]">
          <div>
            <div className="label-mono">Filename</div>
            <div className="font-display font-extrabold text-lg break-all mt-1">
              {file.original_filename}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 font-mono text-xs">
            <div>
              <div className="label-mono mb-1">Size</div>
              <div>{bytes(file.size)}</div>
            </div>
            <div>
              <div className="label-mono mb-1">Type</div>
              <div className="truncate">{file.content_type}</div>
            </div>
            <div>
              <div className="label-mono mb-1">Category</div>
              <div className="capitalize">{file.category}</div>
            </div>
            <div>
              <div className="label-mono mb-1">Uploaded</div>
              <div>{new Date(file.created_at).toLocaleDateString()}</div>
            </div>
          </div>

          <div>
            <div className="label-mono mb-2">Integrity</div>
            <div className="font-mono text-[10px] break-all text-muted-foreground">
              SHA-256 · {file.sha256}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {file.is_safe === false ? (
              <span className="inline-flex items-center gap-1 bg-destructive text-destructive-foreground px-2 py-1 text-[10px] font-mono uppercase tracking-[0.15em]">
                <ShieldAlert className="h-3 w-3" /> Unsafe
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 border border-border px-2 py-1 text-[10px] font-mono uppercase tracking-[0.15em]">
                <ShieldCheck className="h-3 w-3" /> Safe
              </span>
            )}
            {file.is_duplicate && (
              <span className="border border-destructive text-destructive px-2 py-1 text-[10px] font-mono uppercase tracking-[0.15em]">
                Duplicate
              </span>
            )}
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

          <div className="pt-2 flex flex-col gap-2">
            <button
              data-testid="preview-download-btn"
              onClick={doDownload}
              className="h-10 px-4 bg-foreground text-background hover:bg-primary transition-colors inline-flex items-center justify-center gap-2"
            >
              <Download className="h-4 w-4" /> Download
            </button>
            <button
              data-testid="preview-share-btn"
              onClick={doShare}
              className="h-10 px-4 border border-border hover:border-primary transition-colors inline-flex items-center justify-center gap-2"
            >
              <Share2 className="h-4 w-4" />
              {file.is_shared ? "Disable sharing" : "Create share link"}
            </button>
            {file.is_shared && (
              <button
                onClick={copyLink}
                className="h-10 px-4 border border-border hover:border-primary transition-colors inline-flex items-center justify-center gap-2"
              >
                <Copy className="h-4 w-4" /> Copy link
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
