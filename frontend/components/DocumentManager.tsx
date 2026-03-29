"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Trash2, FileText, Loader2, AlertTriangle, Upload, XCircle, Library, Check } from "lucide-react";

// ─── Upload limits (single source of truth) ───────────────────────────────────
export const UPLOAD_LIMITS = {
  MAX_FILE_SIZE_MB: 2,
  MAX_FILE_SIZE_BYTES: 2 * 1024 * 1024,
  MAX_FILES_TOTAL: 3,
} as const;

// ─── API error shape ──────────────────────────────────────────────────────────
export interface ApiErrorResponse {
  detail: string;
  error_code: "FILE_TOO_LARGE" | "TOO_MANY_FILES" | string;
}

// ─── Internal types ───────────────────────────────────────────────────────────
interface Document {
  id: string;
  filename: string;
  content_preview: string;
}

interface LibraryDoc {
  id: string;
  filename: string;
  mime_type: string;
  uploaded_at: string;
}

interface DocumentManagerProps {
  /** Language controlled by the parent */
  lang: "fr" | "en";
  /** Shows amber "temporary session" banner + skips confirm on Clear All */
  ephemeral?: boolean;
  onDocumentsChange?: () => void;
  onLibrarySelectionChange?: (ids: string[]) => void;
}

// ─── Localisation ─────────────────────────────────────────────────────────────
const L = {
  fr: {
    loading: "Chargement…",
    empty: "Aucun document ajouté",
    ephemerealBanner: (max: number) =>
      `Temporaires — effacés à chaque session. Max ${max} fichiers - ${UPLOAD_LIMITS.MAX_FILE_SIZE_MB} Mo chacun.`,
    slotsFull: (max: number) => `Limite atteinte (${max}/${max})`,
    slotsAvailable: (used: number, max: number) => `${used} / ${max} document${used > 1 ? "s" : ""}`,
    uploadBtn: "Ajouter un document",
    uploading: "Envoi…",
    clearAll: "Tout supprimer",
    deleteTitle: "Supprimer ce document",
    confirmDelete: "Supprimer ce document ?",
    errTooLarge: (name: string, mb: number) =>
      `"${name}" dépasse la limite de ${mb} Mo. Réduisez la taille du fichier.`,
    errTooMany: (max: number) =>
      `Vous avez atteint la limite de ${max} documents. Supprimez-en un d'abord.`,
    errUpload: "Erreur lors de l'envoi. Réessayez.",
    errDelete: "Échec de la suppression.",
    errClear: "Échec de la suppression des documents.",
    dropHint: ".txt · .md · .pdf • max 2 Mo",
    libraryTitle: "Importer depuis la bibliothèque",
    libraryEmpty: "Aucun document dans la bibliothèque.",
    libraryImport: "Importer la sélection",
    libraryImporting: "Importation…",
  },
  en: {
    loading: "Loading…",
    empty: "No document added",
    ephemerealBanner: (max: number) =>
      `Temporary — cleared each session. Max ${max} files - ${UPLOAD_LIMITS.MAX_FILE_SIZE_MB} MB each.`,
    slotsFull: (max: number) => `Limit reached (${max}/${max})`,
    slotsAvailable: (used: number, max: number) => `${used} / ${max} document${used > 1 ? "s" : ""}`,
    uploadBtn: "Add a document",
    uploading: "Uploading…",
    clearAll: "Clear All",
    deleteTitle: "Delete this document",
    confirmDelete: "Delete this document?",
    errTooLarge: (name: string, mb: number) =>
      `"${name}" exceeds the ${mb} MB limit. Please reduce the file size.`,
    errTooMany: (max: number) =>
      `You've reached the ${max}-document limit. Delete one first.`,
    errUpload: "Upload failed. Please try again.",
    errDelete: "Failed to delete document.",
    errClear: "Failed to clear documents.",
    dropHint: ".txt · .md · .pdf • max 2 MB",
    libraryTitle: "Import from Library",
    libraryEmpty: "No documents in the library.",
    libraryImport: "Import selected",
    libraryImporting: "Importing…",
  },
} as const;

// ─── Component ────────────────────────────────────────────────────────────────
export function DocumentManager({
  lang,
  ephemeral = false,
  onDocumentsChange,
  onLibrarySelectionChange,
}: DocumentManagerProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const l = L[lang];
  const { MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB, MAX_FILES_TOTAL } = UPLOAD_LIMITS;

  // ── Library bridge state ───────────────────────────────────────────────
  const [libraryDocs, setLibraryDocs] = useState<LibraryDoc[]>([]);
  const [selectedLibIds, setSelectedLibIds] = useState<Set<string>>(new Set());
  const [bridging, setBridging] = useState(false);
  const [loadingLibrary, setLoadingLibrary] = useState(true);

  useEffect(() => {
    loadDocuments();
    loadLibraryDocs();
  }, []);

  // ── Data fetching ────────────────────────────────────────────────────────
  const loadDocuments = async () => {
    try {
      const res = await fetch("http://localhost:8000/documents");
      const data = await res.json();
      setDocuments(data.documents || []);
    } catch {
      // Silently fail — backend may be starting
    } finally {
      setLoading(false);
    }
  };

  const loadLibraryDocs = async () => {
    try {
      setLoadingLibrary(true);
      const res = await fetch("http://localhost:8000/profile/library");
      if (res.ok) {
        const data = await res.json();
        const docs = data.documents || [];
        setLibraryDocs(docs);
        
        // Auto-select up to the max limit
        const toSelect = new Set<string>();
        let count = 0;
        for (const d of docs) {
          if (count < MAX_FILES_TOTAL) {
            toSelect.add(d.id);
            count++;
          }
        }
        setSelectedLibIds(toSelect);
        onLibrarySelectionChange?.(Array.from(toSelect));
      }
    } catch {
      // silent
    } finally {
      setLoadingLibrary(false);
    }
  };

  // ── Upload ───────────────────────────────────────────────────────────────
  const handleFiles = async (files: File[]) => {
    setError(null);

    // Client-side validation — run BEFORE any network call
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setError(l.errTooLarge(file.name, MAX_FILE_SIZE_MB));
        return;
      }
    }
    if (documents.length + files.length > MAX_FILES_TOTAL) {
      setError(l.errTooMany(MAX_FILES_TOTAL));
      return;
    }

    setUploading(true);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("files", file);
        const res = await fetch("http://localhost:8000/documents", {
          method: "POST",
          body: formData,
        });
        if (!res.ok) {
          // Gracefully parse backend validation error
          try {
            const apiErr: ApiErrorResponse = await res.json();
            setError(apiErr.detail ?? l.errUpload);
          } catch {
            setError(l.errUpload);
          }
          return;
        }
      }
      await loadDocuments();
      onDocumentsChange?.();
    } catch {
      setError(l.errUpload);
    } finally {
      setUploading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length) handleFiles(files);
    e.target.value = ""; // Reset so same file can be re-selected
  };

  // ── Delete ───────────────────────────────────────────────────────────────
  const handleDelete = async (documentId: string) => {
    if (!confirm(l.confirmDelete)) return;
    setDeleting(documentId);
    try {
      const res = await fetch(`http://localhost:8000/documents/${documentId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await loadDocuments();
        onDocumentsChange?.();
      } else {
        setError(l.errDelete);
      }
    } catch {
      setError(l.errDelete);
    } finally {
      setDeleting(null);
    }
  };

  const handleClearAll = async () => {
    // Skip confirm in ephemeral mode (banner already set expectations)
    if (!ephemeral && !confirm(`${l.clearAll}?`)) return;
    try {
      const res = await fetch("http://localhost:8000/documents", { method: "DELETE" });
      if (res.ok) {
        setDocuments([]);
        setError(null);
        onDocumentsChange?.();
      } else {
        setError(l.errClear);
      }
    } catch {
      setError(l.errClear);
    }
  };

  const toggleLibSelection = (id: string) => {
    setSelectedLibIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      onLibrarySelectionChange?.(Array.from(next));
      return next;
    });
  };

  const handleBridgeImport = async () => {
    if (selectedLibIds.size === 0) return;
    setError(null);
    setBridging(true);
    try {
      const res = await fetch("http://localhost:8000/documents/bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document_ids: Array.from(selectedLibIds) }),
      });
      if (!res.ok) {
        try {
          const err = await res.json();
          const detail = typeof err.detail === "string" ? err.detail : err.detail?.message ?? l.errUpload;
          setError(detail);
        } catch {
          setError(l.errUpload);
        }
        return;
      }
      setSelectedLibIds(new Set());
      await loadDocuments();
      onDocumentsChange?.();
    } catch {
      setError(l.errUpload);
    } finally {
      setBridging(false);
    }
  };

  // ── Derived ──────────────────────────────────────────────────────────────
  const slotsUsed = documents.length;
  const slotsFull = slotsUsed >= MAX_FILES_TOTAL;
  const remainingSlots = MAX_FILES_TOTAL - slotsUsed;

  // ── Render ───────────────────────────────────────────────────────────────
  if (loading || loadingLibrary) {
    return (
      <div className="flex items-center justify-center p-4 text-white/60">
        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
        {l.loading}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ── Inline error ── */}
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

      {/* ── Library Documents (Primary) ── */}
      {libraryDocs.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-white/80 flex items-center gap-2 mb-3">
            <Library className="w-4 h-4 text-purple-400" />
            {l.libraryTitle}
          </h3>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {libraryDocs.map((doc) => {
              const isSelected = selectedLibIds.has(doc.id);
              const totalSelected = selectedLibIds.size + documents.length; // items mapped to documents
              const disabled = !isSelected && totalSelected >= MAX_FILES_TOTAL;
              
              const extensionMatch = doc.filename.match(/\.([a-z0-9]+)$/i);
              const extension = extensionMatch ? extensionMatch[1].toUpperCase() : 'DOC';

              return (
                <label
                  key={doc.id}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 cursor-pointer transition-colors border ${
                    disabled
                      ? "opacity-50 cursor-not-allowed border-transparent bg-white/5"
                      : isSelected
                      ? "bg-purple-500/10 border-purple-500/30 shadow-sm"
                      : "bg-white/5 hover:bg-white/10 border-transparent"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={disabled}
                    onChange={() => toggleLibSelection(doc.id)}
                    className="sr-only"
                  />
                  <div
                    className={`w-4 h-4 rounded-[4px] border flex items-center justify-center flex-shrink-0 transition-colors ${
                      isSelected
                        ? "bg-purple-500 border-purple-500"
                        : "border-white/30 bg-black/20"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <span className="text-sm text-white/90 truncate font-medium">
                      {doc.filename}
                    </span>
                    <span className="px-1.5 py-0.5 rounded pl-1 bg-white/10 text-white/50 text-[9px] font-bold tracking-wider">
                      {extension}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Separator ── */}
      {libraryDocs.length > 0 && (
        <div className="flex items-center gap-4 py-1 opacity-40">
          <div className="h-[1px] flex-1 bg-white/20"></div>
          <span className="text-xs font-semibold uppercase tracking-widest text-white/60">ou</span>
          <div className="h-[1px] flex-1 bg-white/20"></div>
        </div>
      )}

      {/* ── Temporary Section (Secondary) ── */}
      <div className="space-y-3 p-4 rounded-xl bg-black/20 border border-white/5 relative mt-4">
        {/* Warning Badge (reduced) */}
        {ephemeral && (
           <div className="absolute -top-2.5 right-3 bg-amber-500/10 border border-amber-500/20 text-amber-400/80 px-2 py-0.5 rounded text-[10px] flex items-center gap-1 backdrop-blur-md">
             <AlertTriangle className="w-3 h-3" />
             Temporaire
           </div>
        )}

        <div className="flex items-center justify-between pb-1">
          <span className={`text-xs font-medium ${slotsFull ? "text-amber-400" : "text-white/40"}`}>
            {slotsFull ? l.slotsFull(MAX_FILES_TOTAL) : l.slotsAvailable(slotsUsed, MAX_FILES_TOTAL)}
          </span>
          {documents.length > 0 && (
            <Button variant="ghost" size="sm" onClick={handleClearAll} className="h-6 px-2 text-[10px] text-red-400 hover:text-red-300 hover:bg-red-500/10">
              {l.clearAll}
            </Button>
          )}
        </div>

        {/* Temporary Files */}
        {documents.length > 0 && (
          <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
            {documents.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between bg-white/5 rounded-lg p-2 group hover:bg-white/10 transition-colors">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-white/50 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-white/70 text-xs font-medium truncate">{doc.filename}</div>
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(doc.id)} disabled={deleting === doc.id} className="h-6 w-6 p-0 hover:bg-red-500/20 hover:text-red-400" title={l.deleteTitle}>
                  {deleting === doc.id ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Trash2 className="w-2.5 h-2.5" />}
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Upload Zone */}
        {!slotsFull && (
          <>
            <label htmlFor="doc-upload" className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed py-3 transition-all ${uploading ? "border-purple-500/40 bg-purple-500/5 cursor-not-allowed" : "border-white/10 hover:border-white/30 hover:bg-white/5"}`}>
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
                  <span className="text-[10px] text-white/50">{l.uploading}</span>
                </>
              ) : (
                <div className="flex items-center gap-2 text-white/50">
                  <Upload className="h-3.5 w-3.5" />
                  <span className="text-xs font-medium">{l.uploadBtn}</span>
                </div>
              )}
            </label>
            <input ref={inputRef} id="doc-upload" type="file" accept=".txt,.md,.pdf" multiple disabled={uploading} onChange={handleInputChange} className="hidden" />
          </>
        )}
      </div>
    </div>
  );
}
