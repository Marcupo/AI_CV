"use client";

import { useState } from "react";

// ─── Props ────────────────────────────────────────────────────────────────────

interface AtsRawScannerProps {
  rawText: string;
  lang: "fr" | "en";
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function countLines(text: string) {
  return text.split("\n").length;
}

function countWords(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AtsRawScanner({ rawText, lang }: AtsRawScannerProps) {
  const [copied, setCopied] = useState(false);

  const lines = countLines(rawText);
  const words = countWords(rawText);
  const chars = rawText.length;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard not available
    }
  };

  // Labels
  const lbl = {
    title:    lang === "fr" ? "Texte Brut — Vue ATS"    : "Raw Text — ATS View",
    subtitle: lang === "fr"
      ? "Ce que le robot voit réellement lorsqu'il parse votre PDF."
      : "What the ATS robot actually sees when it parses your PDF.",
    copyBtn:  lang === "fr" ? (copied ? "Copié !" : "Copier") : (copied ? "Copied!" : "Copy"),
    lines:    lang === "fr" ? "lignes"  : "lines",
    words:    lang === "fr" ? "mots"    : "words",
    chars:    lang === "fr" ? "carac."  : "chars",
    // Educational callouts
    callout1Title: lang === "fr" ? "Pourquoi ce texte ?" : "Why this text?",
    callout1Body: lang === "fr"
      ? "Les ATS (Applicant Tracking Systems) ne lisent pas votre magnifique mise en page. Ils extraient le texte brut et le comparent à des mots-clés. Si votre texte ici est illisible ou vide, l'ATS échouera à vous évaluer."
      : "ATS software doesn't read your beautiful layout. It extracts raw text and matches it against keywords. If this text is garbled or empty, the ATS will fail to evaluate you.",
    callout2Title: lang === "fr" ? "Ce qui compte" : "What matters",
    callout2Body: lang === "fr"
      ? "Un texte propre, linéaire et sans caractères parasites = un ATS heureux. Évitez les tableaux complexes, les colonnes multi-flex et les entêtes/pieds de page surchargés."
      : "Clean, linear text with no stray characters = a happy ATS. Avoid complex tables, multi-column layouts, and heavy headers/footers.",
  };

  return (
    <div className="space-y-4">
      {/* ── Educational banner ───────────────────────────────────────── */}
      <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/40 p-4 space-y-3">
        <div className="flex items-start gap-3">
          <span className="text-2xl flex-shrink-0">🔬</span>
          <div>
            <p className="text-emerald-300 font-semibold text-sm">{lbl.callout1Title}</p>
            <p className="text-emerald-100/60 text-xs leading-relaxed mt-0.5">{lbl.callout1Body}</p>
          </div>
        </div>
        <div className="border-t border-emerald-500/10 pt-3 flex items-start gap-3">
          <span className="text-2xl flex-shrink-0">💡</span>
          <div>
            <p className="text-emerald-300 font-semibold text-sm">{lbl.callout2Title}</p>
            <p className="text-emerald-100/60 text-xs leading-relaxed mt-0.5">{lbl.callout2Body}</p>
          </div>
        </div>
      </div>

      {/* ── Terminal card ─────────────────────────────────────────────── */}
      <div className="rounded-xl overflow-hidden border border-emerald-900/60 shadow-xl shadow-black/40">
        {/* Terminal title bar */}
        <div className="flex items-center justify-between bg-[#0d1117] border-b border-emerald-900/40 px-4 py-2.5">
          {/* Traffic lights */}
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-500/70" />
            <span className="w-3 h-3 rounded-full bg-yellow-400/70" />
            <span className="w-3 h-3 rounded-full bg-green-500/70" />
            <span className="ml-3 text-emerald-500/60 text-xs font-mono">
              {lbl.title}
            </span>
          </div>

          {/* Stats + copy */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-[10px] text-emerald-700 font-mono">
              <span>{lines} {lbl.lines}</span>
              <span className="opacity-40">·</span>
              <span>{words} {lbl.words}</span>
              <span className="opacity-40">·</span>
              <span>{chars} {lbl.chars}</span>
            </div>
            <button
              onClick={handleCopy}
              className="text-[10px] font-mono px-2.5 py-1 rounded border border-emerald-700/40 text-emerald-500 hover:bg-emerald-900/30 transition-colors"
            >
              {lbl.copyBtn}
            </button>
          </div>
        </div>

        {/* Code area */}
        <div
          className="bg-[#0a0f14] overflow-y-auto max-h-[500px] p-4 font-mono text-xs leading-5 scrollbar-thin scrollbar-thumb-emerald-900/60 scrollbar-track-transparent"
          style={{ fontFamily: "'Fira Code', 'Cascadia Code', 'Consolas', monospace" }}
        >
          {rawText.trim() ? (
            <pre className="whitespace-pre-wrap break-words text-emerald-100/80">
              <code>{rawText}</code>
            </pre>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
              <span className="text-4xl opacity-20">📭</span>
              <p className="text-emerald-700 text-xs italic">
                {lang === "fr"
                  ? "Aucun texte extrait — le PDF est peut-être une image scannée."
                  : "No text extracted — the PDF may be a scanned image."}
              </p>
            </div>
          )}
        </div>

        {/* ── Telemetry Badge ───────────────────────────────────────────── */}
        {rawText.trim() && !rawText.trim().startsWith("[ERREUR") && (
          <div className="bg-[#0d1117] border-t border-emerald-900/40 px-4 py-2.5 flex items-center gap-2">
            <span className="text-[10px]">🟢</span>
            <span className="text-[11px] text-emerald-600/60 font-mono">
              {lang === "fr" 
                ? "Statut : Flux de données ATS synchronisé. Extraction brute réussie." 
                : "Status: ATS data stream synchronized. Raw extraction successful."}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
