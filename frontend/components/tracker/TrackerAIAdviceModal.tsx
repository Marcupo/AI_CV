"use client";

import { useState, useCallback, useEffect } from "react";
import { useAppStore } from "@/stores/useAppStore";
import { Sparkles, X, Check, AlertTriangle, Loader2 } from "lucide-react";
import ProposalCardUI from "@/components/profile/proposal/ProposalCardUI";
import type { ProposalCard, ProposalType } from "@/components/profile/proposal/types";
import { normalizeType } from "@/components/profile/proposal/types";
import type { SuggestedChange } from "@/types/cv-generator";

/* ── Helpers — reused merge logic from useProfileChat ──────────────────────── */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function mergeCardIntoProfile(card: ProposalCard, updated: any) {
  const d = card.raw?.data || card.raw || {};
  if (card.type === "skill") {
    if (!updated.skills) updated.skills = [];
    const name = d.name || card.title;
    const cat = d.category || "Compétences Détectées";
    const idx = updated.skills.findIndex((s: any) => (s.category || "").toLowerCase() === cat.toLowerCase());
    if (idx >= 0) {
      const existing = new Set((updated.skills[idx].items || []).map((i: string) => i.toLowerCase()));
      if (!existing.has(name.toLowerCase())) updated.skills[idx].items = [...(updated.skills[idx].items || []), name];
    } else {
      updated.skills.push({ category: cat, items: [name] });
    }
  } else if (card.type === "language") {
    if (!updated.languages) updated.languages = [];
    const langName = d.name || d.language || card.title;
    const level = d.level || d.proficiency || "Intermédiaire";
    const existIdx = updated.languages.findIndex((l: any) => (l.language || l.name || "").toLowerCase() === langName.toLowerCase());
    if (existIdx >= 0) updated.languages[existIdx] = { language: langName, level };
    else updated.languages.push({ language: langName, level });
  } else if (card.type === "experience") {
    if (!updated.experiences) updated.experiences = [];
    const position = d.role || d.position || d.title || card.title;
    const company = d.company || "";
    const exists = updated.experiences.some((e: any) =>
      (e.position || "").toLowerCase() === position.toLowerCase() && (e.company || "").toLowerCase() === company.toLowerCase()
    );
    if (!exists) updated.experiences.push({ company, position, start_date: d.start_date || null, end_date: d.end_date || null, description: d.description || "", tech_stack: d.tech_stack || [] });
  } else if (card.type === "education") {
    if (!updated.education) updated.education = [];
    const degree = d.degree || d.diploma || card.title;
    const exists = updated.education.some((e: any) => (e.degree || "").toLowerCase() === degree.toLowerCase());
    if (!exists) updated.education.push({ school: d.school || d.institution || "", degree, start_date: d.start_date || d.year || null, end_date: d.end_date || null, description: d.description || null });
  } else if (card.type === "project") {
    if (!updated.projects) updated.projects = [];
    const name = d.name || card.title;
    const exists = updated.projects.some((p: any) => (p.name || "").toLowerCase() === name.toLowerCase());
    if (!exists) updated.projects.push({ name, description: d.description || null, technologies: d.technologies || [], url: d.url || null });
  } else if (card.type === "hobby") {
    if (!updated.hobbies) updated.hobbies = [];
    const name = d.name || card.title;
    const exists = updated.hobbies.some((h: any) => (h.name || "").toLowerCase() === name.toLowerCase());
    if (!exists) updated.hobbies.push({ name, description: d.description || null });
  } else if (card.type === "location") {
    if (!updated.career_compass) updated.career_compass = {};
    if (!updated.career_compass.targetLocations) updated.career_compass.targetLocations = [];
    const name = d.name || card.title;
    const exists = updated.career_compass.targetLocations.some((c: string) => c.toLowerCase() === name.toLowerCase());
    if (!exists) updated.career_compass.targetLocations.push(name);
  }
}

/* ── Convert SuggestedChange → ProposalCard ────────────────────────────────── */

function suggestionsToCards(suggestions: SuggestedChange[]): ProposalCard[] {
  return suggestions.map((s, i) => {
    const type: ProposalType = s.type ? normalizeType(s.type) : "skill";
    // data can contain variant-specific fields (language, role, degree, etc.)
    const d = (s.data || {}) as any;
    const title = d.name || d.language || d.role || d.title || d.degree || "Suggestion";
    return {
      id: `tracker-ai-${i}-${Date.now()}`,
      type,
      title,
      description: d.description || "",
      category: d.category,
      raw: s,
      status: "pending" as const,
      emoji: s.emoji,
      action: s.action || "upsert",
    };
  });
}

/* ── Component ─────────────────────────────────────────────────────────────── */

interface TrackerAIAdviceModalProps {
  open: boolean;
  onClose: () => void;
  lang: "fr" | "en";
}

export default function TrackerAIAdviceModal({ open, onClose, lang }: TrackerAIAdviceModalProps) {
  const trackerAnalysis = useAppStore((s) => s.trackerAnalysis);
  const isAnalyzing = useAppStore((s) => s.isAnalyzingTracker);
  const error = useAppStore((s) => s.trackerAnalysisError);

  const [cards, setCards] = useState<ProposalCard[]>([]);

  // Sync cards when analysis arrives
  useEffect(() => {
    if (trackerAnalysis?.suggestions) {
      setCards(suggestionsToCards(trackerAnalysis.suggestions));
    } else {
      setCards([]);
    }
  }, [trackerAnalysis]);

  // ── Accept logic ────────────────────────────────────────────────────────────
  const handleAccept = useCallback(async (cardId: string) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    try {
      const getRes = await fetch(`${API_BASE}/profile`);
      if (!getRes.ok) throw new Error("fetch failed");
      const profile = await getRes.json();
      const updated = structuredClone(profile);
      mergeCardIntoProfile(card, updated);
      const putRes = await fetch(`${API_BASE}/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      if (!putRes.ok) throw new Error(`PUT failed: ${putRes.status}`);
      setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, status: "accepted" as const } : c)));
    } catch (err) {
      console.error("[TrackerAIAdviceModal] accept error:", err);
    }
  }, [cards]);

  const handleReject = useCallback((id: string) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, status: "rejected" as const } : c)));
  }, []);

  if (!open) return null;

  const pending = cards.filter((c) => c.status === "pending");
  const accepted = cards.filter((c) => c.status === "accepted");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-gradient-to-br from-slate-900 via-purple-900/40 to-slate-900 border border-white/10 shadow-2xl shadow-purple-500/10">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-900/80 backdrop-blur-xl rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center">
              <Sparkles className="w-4.5 h-4.5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {lang === "fr" ? "Conseil IA" : "AI Advice"}
              </h2>
              <p className="text-xs text-white/40">
                {lang === "fr" ? "Analyse de vos candidatures" : "Application analysis"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5 text-white/50" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5">
          {/* Loading state */}
          {isAnalyzing && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="w-10 h-10 text-amber-400 animate-spin mb-4" />
              <p className="text-white/60 text-sm">
                {lang === "fr"
                  ? "Analyse de vos candidatures en cours..."
                  : "Analyzing your applications..."}
              </p>
            </div>
          )}

          {/* Error state */}
          {error && !isAnalyzing && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/20">
              <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-red-300">
                  {lang === "fr" ? "Analyse impossible" : "Analysis unavailable"}
                </p>
                <p className="text-xs text-red-300/70 mt-1">{error}</p>
              </div>
            </div>
          )}

          {/* Results */}
          {trackerAnalysis && !isAnalyzing && (
            <>
              {/* Summary */}
              {trackerAnalysis.summary && (
                <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                  <h3 className="text-sm font-semibold text-amber-400 mb-2 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5" />
                    {lang === "fr" ? "Résumé de l'analyse" : "Analysis Summary"}
                  </h3>
                  <p className="text-sm text-white/70 leading-relaxed whitespace-pre-line">
                    {trackerAnalysis.summary}
                  </p>
                </div>
              )}

              {/* Suggestion cards */}
              {cards.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-white/60 mb-3 uppercase tracking-wider">
                    {lang === "fr"
                      ? `Suggestions (${pending.length} en attente, ${accepted.length} acceptées)`
                      : `Suggestions (${pending.length} pending, ${accepted.length} accepted)`}
                  </h3>
                  <div className="space-y-3">
                    {cards
                      .filter((c) => c.status !== "rejected")
                      .map((card) => (
                        <ProposalCardUI
                          key={card.id}
                          card={card}
                          onAccept={() => handleAccept(card.id)}
                          onReject={() => handleReject(card.id)}
                          lang={lang}
                        />
                      ))}
                  </div>
                </div>
              )}

              {/* No suggestions */}
              {cards.length === 0 && (
                <div className="text-center py-8">
                  <Check className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
                  <p className="text-sm text-white/50">
                    {lang === "fr"
                      ? "Votre profil est déjà bien aligné — aucune suggestion."
                      : "Your profile is well-aligned — no suggestions needed."}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
