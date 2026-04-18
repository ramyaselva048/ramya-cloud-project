import React, { useCallback, useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import api, { formatApiErrorDetail } from "@/lib/api";

function bytes(n) {
  if (!n) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(k)), sizes.length - 1);
  return `${(n / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function Dropzone({ onUploaded }) {
  const inputRef = useRef(null);
  const [isOver, setIsOver] = useState(false);
  const [queue, setQueue] = useState([]); // [{name, size, progress, status, error}]

  const pickFiles = () => inputRef.current?.click();

  const uploadOne = useCallback(
    async (file, idx) => {
      const form = new FormData();
      form.append("file", file);
      try {
        const { data } = await api.post("/files/upload", form, {
          headers: { "Content-Type": "multipart/form-data" },
          onUploadProgress: (p) => {
            const pct = Math.round((p.loaded * 100) / (p.total || file.size));
            setQueue((q) =>
              q.map((it, i) => (i === idx ? { ...it, progress: pct } : it))
            );
          },
        });
        setQueue((q) =>
          q.map((it, i) =>
            i === idx ? { ...it, status: "done", progress: 100 } : it
          )
        );
        if (data?.is_duplicate) {
          toast.message("Duplicate detected", {
            description: `${file.name} already exists in your vault.`,
          });
        } else {
          toast.success(`${file.name} uploaded`);
        }
        onUploaded?.(data);
      } catch (e) {
        const msg = formatApiErrorDetail(e.response?.data?.detail) || e.message;
        setQueue((q) =>
          q.map((it, i) => (i === idx ? { ...it, status: "error", error: msg } : it))
        );
        toast.error(`Failed: ${file.name}`, { description: msg });
      }
    },
    [onUploaded]
  );

  const addFiles = useCallback(
    async (files) => {
      const arr = Array.from(files);
      if (!arr.length) return;
      setQueue((q) => [
        ...q,
        ...arr.map((f) => ({
          name: f.name,
          size: f.size,
          progress: 0,
          status: "uploading",
        })),
      ]);
      const startIdx = queue.length;
      // Upload sequentially to be gentle
      for (let i = 0; i < arr.length; i++) {
        // eslint-disable-next-line no-await-in-loop
        await uploadOne(arr[i], startIdx + i);
      }
    },
    [queue.length, uploadOne]
  );

  const onDrop = (e) => {
    e.preventDefault();
    setIsOver(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  return (
    <div data-testid="dropzone-wrapper" className="space-y-3">
      <div
        data-testid="dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          setIsOver(true);
        }}
        onDragLeave={() => setIsOver(false)}
        onDrop={onDrop}
        onClick={pickFiles}
        className={`tracing-beam relative cursor-pointer border border-dashed p-10 sm:p-12 text-center transition-colors ${
          isOver ? "border-primary bg-surface" : "border-border hover:border-primary"
        }`}
      >
        <div className="relative z-10 flex flex-col items-center gap-3">
          <div className="h-12 w-12 bg-foreground text-background flex items-center justify-center">
            <UploadCloud className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-xl font-display font-extrabold">
              Drop files to encrypt & analyse
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Images, videos, documents · up to 50MB · duplicate & safety scan on arrival
            </p>
          </div>
          <button
            data-testid="dropzone-pick-btn"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              pickFiles();
            }}
            className="mt-2 h-10 px-5 bg-foreground text-background font-medium hover:bg-primary transition-colors"
          >
            Choose files
          </button>
        </div>
        <input
          ref={inputRef}
          data-testid="file-input"
          type="file"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      {queue.length > 0 && (
        <div
          data-testid="upload-queue"
          className="border border-border divide-y divide-border"
        >
          {queue.map((it, i) => (
            <div
              key={i}
              className="flex items-center gap-4 px-4 py-3 text-sm"
              data-testid={`upload-queue-item-${i}`}
            >
              <div className="flex-1 min-w-0">
                <div className="truncate">{it.name}</div>
                <div className="font-mono text-[11px] text-muted-foreground">
                  {bytes(it.size)}
                </div>
              </div>
              <div className="w-48 h-1.5 bg-surface relative overflow-hidden">
                <div
                  className={`absolute inset-y-0 left-0 transition-[width] ${
                    it.status === "error" ? "bg-destructive" : "bg-primary"
                  }`}
                  style={{ width: `${it.progress}%` }}
                />
              </div>
              <div className="w-20 text-right font-mono text-xs">
                {it.status === "done"
                  ? "DONE"
                  : it.status === "error"
                  ? "ERROR"
                  : `${it.progress}%`}
              </div>
              {it.status !== "uploading" && (
                <button
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    setQueue((q) => q.filter((_, j) => j !== i))
                  }
                  aria-label="Clear"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
