"use client";

import { useState, useEffect, useRef } from "react";
import {
  FileText,
  Loader2,
  Upload,
  Trash2,
  Download,
  XCircle,
  Library,
} from "lucide-react";

interface DocumentMetadata {
  id: string;
  filename: string;
  mime_type: string;
  uploaded_at: string;
}

interface DocScannerWidgetProps {
  lang: "fr" | "en";
}

const UPLOAD_LIMITS = {
  MAX_FILE_SIZE_MB: 2,
  MAX_FILE_SIZE_BYTES: 2 * 1024 * 1024,
} as const;

const ACCEPTED_EXTENSIONS = ".pdf,.png,.jpg,.jpeg,.txt";

const L = {
  fr: {
    title: "Bibliothèque de Documents",
    description:
      "Stockez vos certificats, contrats et autres documents de manière permanente.",
    empty: "Aucun document — ajoutez-en ci-dessous.",
    uploadBtn: "Ajouter un document",
    uploading: "Envoi…",
    deleteTitle: "Supprimer",
    confirmDelete: "Supprimer ce document ?",
    dropHint: ".pdf · .png · .jpg · .txt • max 2 Mo",
    errTooLarge: (name: string, mb: number) =>
      `"${name}" dépasse la limite de ${mb} Mo.`,
    errBadType: "Type de fichier non autorisé.",
    errUpload: "Erreur lors de l'envoi. Réessayez.",
    errDelete: "Échec de la suppression.",
    count: (n: number) => `${n} document${n > 1 ? "s" : ""}`,
  },
  en: {
    title: "Document Library",
    description:
      "Permanently store your certificates, contracts, and other documents.",
    empty: "No documents — add one below.",
    uploadBtn: "Add a document",
    uploading: "Uploading…",
    deleteTitle: "Delete",
    confirmDelete: "Delete this document?",
    dropHint: ".pdf · .png · .jpg · .txt • max 2 MB",
    errTooLarge: (name: string, mb: number) =>
      `"${name}" exceeds the ${mb} MB limit.`,
    errBadType: "Unsupported file type.",
    errUpload: "Upload failed. Please try again.",
    errDelete: "Failed to delete document.",
    count: (n: number) => `${n} document${n > 1 ? "s" : ""}`,
  },
} as const;

function mimeIcon(mimeType: string) {
  if (mimeType.startsWith("image/")) return "🖼️";
  if (mimeType === "application/pdf") return "📄";
  return "📝";
}

function formatDate(iso: string, lang: "fr" | "en") {
  try {
    return new Date(iso).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "";
  }
}

export default function DocScannerWidget({ lang }: DocScannerWidgetProps) {
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const l = L[lang];

  useEffect(() => {
    loadDocuments();
  }, []);

  const loadDocuments = async () => {
    try {
      const res = await fetch("http://localhost:8000/profile/library");
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
      }
    } catch {
      // Backend may be starting
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);

    const file = files[0];

    // Client-side size check
    if (file.size > UPLOAD_LIMITS.MAX_FILE_SIZE_BYTES) {
      setError(l.errTooLarge(file.name, UPLOAD_LIMITS.MAX_FILE_SIZE_MB));
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("http://localhost:8000/profile/library", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        try {
          const err = await res.json();
          setError(err.detail ?? l.errUpload);
        } catch {
          setError(l.errUpload);
        }
        return;
      }
      const data = await res.json();
      if (data.duplicate) {
        // Highlight the existing document briefly
        await loadDocuments();
        setHighlightId(data.id);
        setTimeout(() => setHighlightId(null), 3000);
      } else {
        await loadDocuments();
      }
    } catch {
      setError(l.errUpload);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(l.confirmDelete)) return;
    setDeleting(id);
    try {
      const res = await fetch(`http://localhost:8000/profile/library/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
      } else {
        setError(l.errDelete);
      }
    } catch {
      setError(l.errDelete);
    } finally {
      setDeleting(null);
    }
  };

  const handleDownload = (id: string, filename: string) => {
    const a = document.createElement("a");
    a.href = `http://localhost:8000/profile/library/${id}/download`;
    a.download = filename;
    a.click();
  };

  if (loading) {
    return (
      <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl p-5 flex items-center justify-center min-h-[120px]">
        <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
      </div>
    );
  }

  return (
    <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl p-5 space-y-4 relative overflow-hidden">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600/30 to-pink-600/30 border border-white/10 flex items-center justify-center flex-shrink-0">
          <Library className="w-5 h-5 text-purple-300" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-white/90 font-bold text-sm">{l.title}</h3>
          <p className="text-white/40 text-xs leading-relaxed mt-0.5">
            {l.description}
          </p>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2">
          <XCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-red-400" />
          <p className="flex-1 text-xs text-red-300">{error}</p>
          <button
            onClick={() => setError(null)}
            className="text-red-400/60 hover:text-red-400 transition-colors"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {/* Document list */}
      {documents.length === 0 ? (
        <p className="text-center py-3 text-white/30 text-xs">{l.empty}</p>
      ) : (
        <>
          <p className="text-white/50 text-xs font-medium">
            {l.count(documents.length)}
          </p>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className={`flex items-center gap-2 bg-white/5 rounded-lg px-2.5 py-2 group hover:bg-white/10 transition-all ${
                  highlightId === doc.id
                    ? "ring-2 ring-amber-400/60 bg-amber-500/10 animate-pulse"
                    : ""
                }`}
              >
                <span className="text-sm flex-shrink-0">
                  {mimeIcon(doc.mime_type)}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-white/80 text-xs font-medium truncate">
                    {doc.filename}
                  </p>
                  <p className="text-white/30 text-[10px]">
                    {formatDate(doc.uploaded_at, lang)}
                  </p>
                </div>
                <button
                  onClick={() => handleDownload(doc.id, doc.filename)}
                  className="p-1 rounded hover:bg-white/10 text-white/30 hover:text-purple-400 transition-colors"
                  title="Download"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(doc.id)}
                  disabled={deleting === doc.id}
                  className="p-1 rounded hover:bg-red-500/20 text-white/30 hover:text-red-400 transition-colors"
                  title={l.deleteTitle}
                >
                  {deleting === doc.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Upload zone */}
      <label
        htmlFor="library-upload"
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed py-3 transition-all ${
          uploading
            ? "border-purple-500/40 bg-purple-500/5 cursor-not-allowed"
            : "border-white/15 hover:border-purple-400/60 hover:bg-white/5"
        }`}
      >
        {uploading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
            <span className="text-[11px] text-white/50">{l.uploading}</span>
          </>
        ) : (
          <>
            <Upload className="h-4 w-4 text-white/30" />
            <span className="text-xs text-white/60">{l.uploadBtn}</span>
            <span className="text-[10px] text-white/25">{l.dropHint}</span>
          </>
        )}
      </label>
      <input
        ref={inputRef}
        id="library-upload"
        type="file"
        accept={ACCEPTED_EXTENSIONS}
        disabled={uploading}
        onChange={(e) => handleUpload(e.target.files)}
        className="hidden"
      />
    </div>
  );
}
