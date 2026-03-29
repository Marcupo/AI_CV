"use client";

import { useState, useCallback, useRef } from "react";
import { Upload, Mail, Loader2 } from "lucide-react";

interface Props {
  appId: string;
  isUploading: boolean;
  onUpload: (appId: string, file: File) => Promise<void>;
  lang: "fr" | "en";
}

export default function EmailDropzone({ appId, isUploading, onUpload, lang }: Props) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const t = {
    dropHere: lang === "fr" ? "Glissez un fichier .eml ici" : "Drop a .eml file here",
    orClick: lang === "fr" ? "ou cliquez pour parcourir" : "or click to browse",
    invalidFile: lang === "fr" ? "Seuls les fichiers .eml sont acceptés" : "Only .eml files are accepted",
    uploading: lang === "fr" ? "Import en cours…" : "Uploading…",
  };

  const validateAndUpload = useCallback(
    async (file: File) => {
      setError(null);
      if (!file.name.toLowerCase().endsWith(".eml")) {
        setError(t.invalidFile);
        return;
      }
      try {
        await onUpload(appId, file);
      } catch {
        setError(lang === "fr" ? "Erreur lors de l'import" : "Upload failed");
      }
    },
    [appId, onUpload, t.invalidFile, lang]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) validateAndUpload(file);
    },
    [validateAndUpload]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) validateAndUpload(file);
      e.target.value = ""; // reset for re-upload
    },
    [validateAndUpload]
  );

  return (
    <div className="mb-4">
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => inputRef.current?.click()}
        className={`
          relative flex flex-col items-center justify-center gap-2 p-5
          rounded-xl border-2 border-dashed cursor-pointer
          transition-all duration-200
          ${
            isDragOver
              ? "border-purple-400 bg-purple-500/10 scale-[1.01]"
              : "border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/5"
          }
          ${isUploading ? "pointer-events-none opacity-60" : ""}
        `}
      >
        {isUploading ? (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="relative">
              <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
              <div className="absolute inset-0 blur-lg bg-purple-500/20 animate-pulse" />
            </div>
            <span className="text-xs font-semibold text-purple-300/80 uppercase tracking-widest animate-pulse">{t.uploading}</span>
          </div>
        ) : (
          <>
            <div
              className={`p-3 rounded-2xl transition-all duration-300 shadow-inner ${
                isDragOver ? "bg-purple-500/30 scale-110 shadow-purple-500/20" : "bg-white/5 group-hover:bg-white/10"
              }`}
            >
              {isDragOver ? (
                <Mail className="w-6 h-6 text-purple-400 animate-bounce" />
              ) : (
                <Upload className="w-6 h-6 text-white/20 group-hover:text-white/40 group-hover:scale-110 transition-all" />
              )}
            </div>
            <div className="text-center space-y-1">
              <p className="text-xs font-bold text-white/60 tracking-tight group-hover:text-white/80 transition-colors uppercase">{t.dropHere}</p>
              <p className="text-[10px] text-white/20 group-hover:text-white/40 transition-colors">{t.orClick}</p>
            </div>
          </>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".eml"
          onChange={handleFileInput}
          className="hidden"
        />
      </div>

      {error && (
        <p className="mt-1.5 text-xs text-red-400/80 text-center">{error}</p>
      )}
    </div>
  );
}
