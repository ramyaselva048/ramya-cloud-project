import React, { useEffect, useState } from "react";
import {
  FileText,
  FileImage,
  Video,
  Download,
  Trash2,
  Share2,
  MoreVertical,
  ShieldAlert,
  Copy,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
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

function CategoryIcon({ category }) {
  const cls = "h-5 w-5";
  if (category === "image") return <FileImage className={cls} />;
  if (category === "video") return <Video className={cls} />;
  return <FileText className={cls} />;
}

export default function FileCard({ file, onDelete, onChange, onOpen }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const isImage = file.category === "image";

  useEffect(() => {
    let url;
    let cancelled = false;
    if (isImage) {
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
    };
  }, [isImage, file.id]);

  const doDownload = async () => {
    const token = getToken();
    const a = document.createElement("a");
    a.href = `${API}/files/${file.id}/download?auth=${token}`;
    a.download = file.original_filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const doDelete = async () => {
    if (!window.confirm(`Delete ${file.original_filename}?`)) return;
    try {
      await api.delete(`/files/${file.id}`);
      toast.success("File deleted");
      onDelete?.(file.id);
    } catch {
      toast.error("Delete failed");
    }
  };

  const doShare = async () => {
    try {
      const { data } = await api.post(`/files/${file.id}/share`);
      const next = { ...file, is_shared: data.is_shared, share_id: data.share_id };
      onChange?.(next);
      if (data.is_shared) {
        const link = `${window.location.origin}/share/${data.share_id}`;
        await navigator.clipboard.writeText(link).catch(() => {});
        toast.success("Share link copied", { description: link });
      } else {
        toast.message("Sharing disabled");
      }
    } catch {
      toast.error("Share toggle failed");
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
    <div
      data-testid={`file-card-${file.id}`}
      className="group border border-border bg-card hover:border-primary hover:-translate-y-0.5 transition-all animate-fade-up flex flex-col"
    >
      <button
        data-testid={`file-preview-btn-${file.id}`}
        onClick={() => onOpen?.(file)}
        className="relative aspect-[4/3] w-full bg-surface overflow-hidden text-left"
      >
        {isImage && blobUrl ? (
          <img
            src={blobUrl}
            alt={file.original_filename}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <CategoryIcon category={file.category} />
          </div>
        )}

        {file.is_duplicate && (
          <span
            data-testid={`dup-badge-${file.id}`}
            className="absolute top-2 left-2 border border-destructive text-destructive text-[10px] font-mono uppercase tracking-[0.15em] px-2 py-0.5 bg-background/80"
          >
            Duplicate
          </span>
        )}
        {file.is_safe === false && (
          <span className="absolute top-2 right-2 bg-destructive text-destructive-foreground text-[10px] font-mono uppercase tracking-[0.15em] px-2 py-0.5 inline-flex items-center gap-1">
            <ShieldAlert className="h-3 w-3" /> Unsafe
          </span>
        )}
        {file.is_shared && (
          <span className="absolute bottom-2 left-2 bg-foreground text-background text-[10px] font-mono uppercase tracking-[0.15em] px-2 py-0.5">
            Shared
          </span>
        )}
      </button>

      <div className="p-3 border-t border-border flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="truncate text-sm font-medium" title={file.original_filename}>
            {file.original_filename}
          </div>
          <div className="font-mono text-[11px] text-muted-foreground mt-0.5">
            {bytes(file.size)} · {file.category}
          </div>
          {file.ai_tags?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {file.ai_tags.slice(0, 3).map((t) => (
                <span
                  key={t}
                  className="bg-accent-ai text-accent-ai-foreground px-1.5 py-0.5 text-[10px] font-mono"
                >
                  {t}
                </span>
              ))}
              {file.ai_tags.length > 3 && (
                <span className="text-[10px] font-mono text-muted-foreground">
                  +{file.ai_tags.length - 3}
                </span>
              )}
            </div>
          )}
          {file.ai_status === "pending" && file.category === "image" && (
            <div className="mt-2 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
              AI scanning…
            </div>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              data-testid={`file-menu-${file.id}`}
              className="h-8 w-8 inline-flex items-center justify-center border border-transparent hover:border-border"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="sharp-border">
            <DropdownMenuItem onClick={doDownload} data-testid={`file-download-${file.id}`}>
              <Download className="h-4 w-4 mr-2" /> Download
            </DropdownMenuItem>
            <DropdownMenuItem onClick={doShare} data-testid={`file-share-${file.id}`}>
              <Share2 className="h-4 w-4 mr-2" />
              {file.is_shared ? "Disable sharing" : "Create share link"}
            </DropdownMenuItem>
            {file.is_shared && (
              <DropdownMenuItem onClick={copyLink} data-testid={`file-copy-${file.id}`}>
                <Copy className="h-4 w-4 mr-2" /> Copy link
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={doDelete}
              className="text-destructive focus:text-destructive"
              data-testid={`file-delete-${file.id}`}
            >
              <Trash2 className="h-4 w-4 mr-2" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
