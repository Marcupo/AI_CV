"use client";

import { useState, useEffect, useCallback } from "react";
import { X, Clock, Trash2, Building2, Briefcase, RefreshCw, Inbox } from "lucide-react";
import type { CVHistoryListItem } from "@/types/cv-generator";

interface CVHistoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
  lang: "fr" | "en";
}

// ── Date helper ──────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${hh}:${mm} - ${dd}/${mo}/${yyyy}`;
  } catch {
    return iso;
  }
}

// ── ATS badge ────────────────────────────────────────────────────────────────

function AtsBadge({ score }: { score?: number }) {
  if (score === undefined || score === null) {
    return (
      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/40">
        N/A
      </span>
    );
  }
  const color =
    score >= 80
      ? "bg-green-500/20 text-green-400 border border-green-500/30"
      : score >= 60
      ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30"
      : "bg-red-500/20 text-red-400 border border-red-500/30";
  return (
    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${color}`}>
      ATS {score}
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function CVHistoryPanel({ isOpen, onClose, onSelect, lang }: CVHistoryPanelProps) {
  const [items, setItems] = useState<CVHistoryListItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const t = {
    title: lang === "fr" ? "Historique des CV" : "CV History",
    empty: lang === "fr" ? "Aucun CV généré pour l'instant." : "No CVs generated yet.",
    loadError: lang === "fr" ? "Impossible de charger l'historique." : "Failed to load history.",
    deleteConfirm:
      lang === "fr"
        ? "Supprimer cette entrée et ses fichiers associés ?"
        : "Delete this entry and its associated files?",
    close: lang === "fr" ? "Fermer" : "Close",
    refresh: lang === "fr" ? "Rafraîchir" : "Refresh",
    restore: lang === "fr" ? "Restaurer" : "Restore",
  };

  const fetchHistory = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await fetch("http://localhost:8000/cv-history?limit=50");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: CVHistoryListItem[] = await res.json();
      setItems(data);
    } catch {
      setError(t.loadError);
    } finally {
      setLoadingList(false);
    }
  }, [t.loadError]);

  // Fetch whenever the panel opens
  useEffect(() => {
    if (isOpen) fetchHistory();
  }, [isOpen, fetchHistory]);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation(); // don't trigger onSelect
    if (!window.confirm(t.deleteConfirm)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`http://localhost:8000/cv-history/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      // silent failure — re-fetch to get accurate state
      await fetchHistory();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity duration-300 ${
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        className={`fixed top-0 right-0 h-full w-80 sm:w-96 z-50 flex flex-col
          bg-gradient-to-b from-slate-900/95 to-purple-950/95 backdrop-blur-xl
          border-l border-white/10 shadow-2xl
          transform transition-transform duration-300 ease-in-out
          ${isOpen ? "translate-x-0" : "translate-x-full"}`}
        aria-label={t.title}
        aria-hidden={!isOpen}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-purple-400" />
            <h2 className="text-white font-semibold text-base">{t.title}</h2>
            {items.length > 0 && (
              <span className="text-[10px] bg-purple-500/30 text-purple-300 px-2 py-0.5 rounded-full font-medium">
                {items.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={fetchHistory}
              disabled={loadingList}
              title={t.refresh}
              className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
              aria-label={t.refresh}
            >
              <RefreshCw className={`w-4 h-4 ${loadingList ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={onClose}
              title={t.close}
              className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
          {/* Loading skeleton */}
          {loadingList && items.length === 0 && (
            <div className="space-y-2 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-white/5" />
              ))}
            </div>
          )}

          {/* Error */}
          {error && !loadingList && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-300 text-sm text-center">
              {error}
            </div>
          )}

          {/* Empty state */}
          {!loadingList && !error && items.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-white/30">
              <Inbox className="w-10 h-10" />
              <p className="text-sm text-center">{t.empty}</p>
            </div>
          )}

          {/* List */}
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              disabled={deletingId === item.id}
              className="w-full text-left rounded-xl bg-white/5 hover:bg-white/10 border border-white/8
                hover:border-purple-500/40 transition-all duration-200 group
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500
                disabled:opacity-50 disabled:cursor-wait"
            >
              <div className="p-3.5 flex flex-col gap-2">
                {/* Top row: title + delete */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Briefcase className="w-3.5 h-3.5 text-purple-400 flex-shrink-0 mt-0.5" />
                    <span className="text-white font-medium text-sm leading-tight truncate">
                      {item.job_title}
                    </span>
                  </div>
                  <button
                    onClick={(e) => handleDelete(e, item.id)}
                    disabled={deletingId === item.id}
                    title={lang === "fr" ? "Supprimer" : "Delete"}
                    className="flex-shrink-0 p-1 rounded-md text-white/30 hover:text-red-400 hover:bg-red-500/10
                      opacity-0 group-hover:opacity-100 transition-all duration-150"
                    aria-label={lang === "fr" ? `Supprimer ${item.job_title}` : `Delete ${item.job_title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Company */}
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3 h-3 text-white/30 flex-shrink-0" />
                  <span className="text-white/60 text-xs truncate">{item.company}</span>
                </div>

                {/* Bottom row: date + ATS badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-white/25 flex-shrink-0" />
                    <span className="text-white/40 text-xs font-mono">
                      {formatDate(item.generated_at)}
                    </span>
                  </div>
                  <AtsBadge score={item.ats_score} />
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Footer hint */}
        <div className="px-4 py-3 border-t border-white/8 text-center">
          <p className="text-white/25 text-[11px]">
            {lang === "fr"
              ? "Cliquez sur une entrée pour restaurer le contexte"
              : "Click an entry to restore the context"}
          </p>
        </div>
      </aside>
    </>
  );
}
