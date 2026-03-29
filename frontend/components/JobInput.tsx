"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { FileText, FileUp, Loader2, AlertCircle, Archive, CheckCircle2 } from "lucide-react";
import type { JobDescriptionParseResponse } from "@/lib/types/generator";

interface JobInputProps {
  value: string;
  onChange: (v: string) => void;
  lang: "fr" | "en";
  /** When true, exposes the content as read-only (scrollable + copyable). */
  readOnly?: boolean;
}

type Tab = "text" | "pdf";

const LABELS = {
  fr: {
    title: "Offre d'emploi",
    tabText: "Texte",
    tabPdf: "PDF",
    textPlaceholder: "Collez l'offre d'emploi ici…",
    dropZone: "Glissez-déposez un PDF ici",
    dropZoneOr: "ou",
    browse: "Parcourir…",
    parsing: "Extraction du texte…",
    extractedLabel: "Texte extrait — vérifiez puis modifiez si besoin.",
    errorGeneric: "Erreur lors de la lecture du PDF.",
    warningPrefix: "Avertissement :",
    archiveBadge: "Archive — lecture seule",
  },
  en: {
    title: "Job Posting",
    tabText: "Text",
    tabPdf: "PDF",
    textPlaceholder: "Paste the job posting here…",
    dropZone: "Drag & drop a PDF here",
    dropZoneOr: "or",
    browse: "Browse…",
    parsing: "Extracting text…",
    extractedLabel: "Extracted text — review and edit if needed.",
    errorGeneric: "Error reading the PDF.",
    warningPrefix: "Warning:",
    archiveBadge: "Archive — read only",
  },
} as const;

export default function JobInput({ value, onChange, lang, readOnly = false }: JobInputProps) {
  const l = LABELS[lang];
  const [tab, setTab] = useState<Tab>("text");
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [showImportSuccess, setShowImportSuccess] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const pendingText = sessionStorage.getItem("superapp_pending_job_text");
      if (pendingText && !readOnly) {
        onChange(pendingText);
        sessionStorage.removeItem("superapp_pending_job_text");
        setShowImportSuccess(true);
        setTimeout(() => setShowImportSuccess(false), 5000);
      }
    }
  }, [onChange, readOnly]);

  const parsePdf = useCallback(
    async (file: File) => {
      setIsParsing(true);
      setParseError(null);
      setParseWarnings([]);

      try {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("http://localhost:8000/utils/extract-pdf-text", {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const detail = await res.text();
          throw new Error(detail || l.errorGeneric);
        }

        const data: JobDescriptionParseResponse = await res.json();
        onChange(data.text_content);
        if (data.warnings?.length) setParseWarnings(data.warnings);
        // Switch to text tab so user sees the extracted content
        setTab("text");
      } catch (err) {
        setParseError((err as Error).message || l.errorGeneric);
      } finally {
        setIsParsing(false);
      }
    },
    [l.errorGeneric, onChange]
  );

  /* ── Drag & Drop handlers ── */
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file?.type === "application/pdf") parsePdf(file);
  };
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parsePdf(file);
    // Reset so the same file can be re-selected if needed
    e.target.value = "";
  };

  return (
    <Card className="bg-black/40 backdrop-blur-xl border-white/10">
      <CardHeader className="pb-2">
        <CardTitle className="text-white flex items-center gap-2">
          <FileText className="w-5 h-5 text-purple-400" />
          {l.title}
          {readOnly && (
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Archive className="w-3 h-3" />
              {l.archiveBadge}
            </span>
          )}
        </CardTitle>

        {/* Tab bar — hidden in read-only mode */}
        {!readOnly && (
          <div className="flex gap-1 mt-2 p-1 bg-white/5 rounded-lg w-fit">
            {(["text", "pdf"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                  tab === t
                    ? "bg-purple-600 text-white shadow"
                    : "text-white/50 hover:text-white/80"
                }`}
              >
                {t === "text" ? l.tabText : l.tabPdf}
              </button>
            ))}
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        {/* ── Text tab ── */}
        {tab === "text" && (
          <>
            {showImportSuccess && (
              <div className="flex items-start gap-2 text-emerald-300 text-xs bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3 animate-in fade-in slide-in-from-top-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>
                  {lang === "fr"
                    ? "Texte de l'offre importé avec succès depuis le Chasseur d'Emplois."
                    : "Job posting text successfully imported from Job Hunter."}
                </span>
              </div>
            )}
            {parseWarnings.length > 0 && (
              <div className="flex items-start gap-2 text-yellow-300 text-xs bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-2">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>
                  {l.warningPrefix} {parseWarnings.join(" — ")}
                </span>
              </div>
            )}
            {value && parseWarnings.length === 0 && (
              <p className="text-white/40 text-xs italic">{l.extractedLabel}</p>
            )}
              <div className="relative">
                <Textarea
                  placeholder={l.textPlaceholder}
                  value={value}
                  onChange={readOnly ? undefined : (e) => onChange(e.target.value)}
                  readOnly={readOnly}
                  className={`bg-white/10 border-white/20 text-white placeholder-white/40 h-48 resize-none pb-8 ${
                    readOnly
                      ? "cursor-text select-text opacity-80 focus:border-white/20"
                      : "focus:border-purple-400"
                  }`}
                />
                <div className="absolute bottom-2 right-3 pointer-events-none">
                  <span className="text-[10px] text-white/30 bg-black/20 px-2 py-0.5 rounded-full">{value.length} {lang === "fr" ? "caractères" : "characters"}</span>
                </div>
              </div>
          </>
        )}

        {/* ── PDF tab — hidden entirely in read-only mode ── */}
        {!readOnly && tab === "pdf" && (
          <>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isParsing && inputRef.current?.click()}
              className={`relative flex flex-col items-center justify-center gap-3 h-48 rounded-xl border-2 border-dashed transition-all cursor-pointer select-none ${
                isDragging
                  ? "border-purple-400 bg-purple-500/10"
                  : "border-white/20 hover:border-purple-400/60 hover:bg-white/5"
              }`}
            >
              {isParsing ? (
                <>
                  <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
                  <span className="text-white/60 text-sm">{l.parsing}</span>
                </>
              ) : (
                <>
                  <FileUp
                    className={`w-8 h-8 transition-colors ${
                      isDragging ? "text-purple-400" : "text-white/30"
                    }`}
                  />
                  <div className="text-center">
                    <p className="text-white/60 text-sm">{l.dropZone}</p>
                    <p className="text-white/30 text-xs mt-1">
                      {l.dropZoneOr}{" "}
                      <span className="text-purple-400 underline underline-offset-2">
                        {l.browse}
                      </span>
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Hidden file input */}
            <input
              ref={inputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={handleFileChange}
            />

            {parseError && (
              <div className="flex items-start gap-2 text-red-300 text-xs bg-red-500/10 border border-red-500/20 rounded-lg p-2">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>{parseError}</span>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
