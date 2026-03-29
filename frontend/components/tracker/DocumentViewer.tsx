"use client";

import { useState, useMemo } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import {
  Download,
  FileText,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertTriangle,
  File,
  Inbox,
} from "lucide-react";

// Configure pdf.js worker from CDN
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/* ── Props ──────────────────────────────────────────────────────────────── */

interface Props {
  cvHistoryId: string | null;
  documentsSent: string[];
  lang: "fr" | "en";
}

/* ── Component ──────────────────────────────────────────────────────────── */

export default function DocumentViewer({ cvHistoryId, documentsSent, lang }: Props) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadError, setLoadError] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<string | null>(null);

  const t = {
    noDocs:
      lang === "fr"
        ? "Aucun document associé à cette candidature."
        : "No documents linked to this application.",
    cvGenerated: lang === "fr" ? "CV Généré" : "Generated CV",
    download: lang === "fr" ? "Télécharger" : "Download",
    loadError:
      lang === "fr"
        ? "Impossible de charger le PDF. Vérifiez que le backend est en ligne."
        : "Unable to load the PDF. Ensure the backend is running.",
    page: lang === "fr" ? "Page" : "Page",
    of: lang === "fr" ? "sur" : "of",
    attachedDocs: lang === "fr" ? "Documents envoyés" : "Sent Documents",
  };

  // Build the list of available documents
  const docEntries = useMemo(() => {
    const entries: { label: string; url: string; downloadUrl: string }[] = [];

    if (cvHistoryId) {
      entries.push({
        label: t.cvGenerated,
        url: `${API_BASE}/cv/${cvHistoryId}/pdf`,
        downloadUrl: `${API_BASE}/cv/${cvHistoryId}/pdf`,
      });
    }

    documentsSent.forEach((docPath, idx) => {
      // Attempt to extract a readable filename from the path
      const filename = docPath.split(/[\\/]/).pop() || `Document ${idx + 1}`;
      entries.push({
        label: filename,
        url: docPath, // may be a relative or absolute backend path
        downloadUrl: docPath,
      });
    });

    return entries;
  }, [cvHistoryId, documentsSent, t.cvGenerated]);

  // Auto-select first document on mount
  const activeUrl = selectedDoc ?? (docEntries.length > 0 ? docEntries[0].url : null);
  const activeEntry = docEntries.find((d) => d.url === activeUrl);

  /* ── No documents ──────────────────────────────────────────────────── */

  if (docEntries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-4">
          <Inbox className="w-7 h-7 text-white/20" />
        </div>
        <p className="text-white/40 text-sm">{t.noDocs}</p>
      </div>
    );
  }

  /* ── Document list (if more than one) ──────────────────────────────── */

  return (
    <div className="space-y-4">
      {/* Document selector (only shown when multiple docs) */}
      {docEntries.length > 1 && (
        <div>
          <p className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-2">
            {t.attachedDocs}
          </p>
          <div className="space-y-1">
            {docEntries.map((doc) => (
              <button
                key={doc.url}
                onClick={() => {
                  setSelectedDoc(doc.url);
                  setCurrentPage(1);
                  setNumPages(null);
                  setLoadError(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-left transition-all ${
                  doc.url === activeUrl
                    ? "bg-purple-500/15 text-purple-300 border border-purple-500/30"
                    : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
                }`}
              >
                <File className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{doc.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Download button */}
      {activeEntry && (
        <a
          href={activeEntry.downloadUrl}
          download
          className="flex items-center justify-center gap-2 w-full py-2 rounded-xl text-xs font-semibold
                     bg-gradient-to-r from-purple-600/60 to-pink-600/60 hover:from-purple-600/80 hover:to-pink-600/80
                     text-white border border-purple-500/20 transition-all"
        >
          <Download className="w-3.5 h-3.5" />
          {t.download} — {activeEntry.label}
        </a>
      )}

      {/* PDF Viewer */}
      {activeUrl && (
        <div className="rounded-xl overflow-hidden border border-white/10 bg-white/5">
          {loadError ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <AlertTriangle className="w-8 h-8 text-amber-400 mb-3" />
              <p className="text-white/50 text-sm">{t.loadError}</p>
            </div>
          ) : (
            <>
              <Document
                file={activeUrl}
                onLoadSuccess={({ numPages: n }) => {
                  setNumPages(n);
                  setLoadError(false);
                }}
                onLoadError={() => setLoadError(true)}
                loading={
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
                  </div>
                }
                className="flex flex-col items-center"
              >
                <Page
                  pageNumber={currentPage}
                  width={420}
                  renderAnnotationLayer={false}
                  className="shadow-lg"
                />
              </Document>

              {/* Pagination */}
              {numPages && numPages > 1 && (
                <div className="flex items-center justify-center gap-3 py-3 border-t border-white/10">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-white/50 tabular-nums">
                    {t.page} {currentPage} {t.of} {numPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                    disabled={currentPage >= numPages}
                    className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
