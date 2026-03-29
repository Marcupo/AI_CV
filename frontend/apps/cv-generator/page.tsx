"use client";

import { useState, useEffect, useCallback } from "react";
import { useAppStore } from "@/stores/useAppStore";
import type { ApplicationCreate } from "@/types/application-tracker";
import { useAgentStream } from "@/hooks/useAgentStream";
import HorizontalAgentStepper from "@/components/HorizontalAgentStepper";
import { toast } from "sonner";
import type { ProposalCard, ProposalType } from "@/components/profile/proposal/types";
import { normalizeType, inferProposalType } from "@/components/profile/proposal/types";
import ProposalCardUI from "@/components/profile/proposal/ProposalCardUI";
import { mergeCardIntoProfile, removeCardFromProfile } from "@/components/profile/useProfileChat";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function CVGenerator() {
  const activeRagDocuments = useAppStore((s) => s.activeRagDocuments);
  const skills = useAppStore((s) => s.skills);
  const interviews = useAppStore((s) => s.interviews);
  const setSseClientId = useAppStore((s) => s.setSseClientId);
  const resetAgentStatuses = useAppStore((s) => s.resetAgentStatuses);

  const [jobPosting, setJobPosting] = useState("");
  const [coverLetter, setCoverLetter] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCvUrl, setGeneratedCvUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [proposals, setProposals] = useState<ProposalCard[]>([]);
  const [trackerData, setTrackerData] = useState<{
    cvHistoryId: string;
    jobTitle: string;
    company: string;
    pdfPath: string | null;
  } | null>(null);
  const [trackerAdded, setTrackerAdded] = useState(false);
  const [trackerAdding, setTrackerAdding] = useState(false);
  const addApplication = useAppStore((s) => s.addApplication);

  // ── SSE stream listener (reacts to sseClientId in the store) ──────────────
  useAgentStream();

  // ── Language sync ──────────────────────────────────────────────────────────
  useEffect(() => {
    const saved = localStorage.getItem("app-language");
    if (saved === "en" || saved === "fr") setLang(saved);

    const handler = (e: CustomEvent<"fr" | "en">) => setLang(e.detail);
    window.addEventListener("language-change", handler as EventListener);
    return () =>
      window.removeEventListener("language-change", handler as EventListener);
  }, []);

  // ── CV Generation ──────────────────────────────────────────────────────────
  const handleGenerate = useCallback(async () => {
    if (!jobPosting.trim()) {
      setError(
        lang === "fr"
          ? "Veuillez saisir la description de l'offre d'emploi."
          : "Please enter the job description."
      );
      return;
    }

    setError(null);
    setGeneratedCvUrl(null);
    setProposals([]);
    setTrackerData(null);
    setTrackerAdded(false);
    setIsGenerating(true);

    // 1. Reset stepper state
    resetAgentStatuses();

    // 2. Generate a fresh client_id and arm the SSE stream BEFORE the fetch
    const clientId = crypto.randomUUID();
    setSseClientId(clientId);

    try {
      const res = await fetch(`${API_BASE_URL}/generate-cv`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_description: jobPosting,
          client_id: clientId,
          generate_cover_letter: coverLetter,
        }),
      });

      if (!res.ok) {
        let detail = "Server error";
        try {
          const body = await res.json();
          detail = body?.detail ?? detail;
        } catch {}
        throw new Error(detail);
      }

      const result = await res.json();

      if (result.pdf_path) {
        setGeneratedCvUrl(`${API_BASE_URL}/${result.pdf_path}`);

        // Store tracker data for static button
        if (result.cv_history_id) {
          setTrackerData({
            cvHistoryId: result.cv_history_id,
            jobTitle: result.job_title || "",
            company: result.company || "",
            pdfPath: result.pdf_path || null,
          });
          setTrackerAdded(false);
        }

        // Handle Suggestions (Feedback Loop)
        if (result.extracted_suggestions && result.extracted_suggestions.length > 0) {
          const FALLBACK_TITLES: Record<string, { fr: string; en: string }> = {
            skill:      { fr: "Nouvelle compétence", en: "New skill" },
            language:   { fr: "Nouvelle langue",     en: "New language" },
            experience: { fr: "Nouvelle expérience", en: "New experience" },
            education:  { fr: "Nouvelle formation",  en: "New education" },
            project:    { fr: "Nouveau projet",      en: "New project" },
            hobby:      { fr: "Nouveau loisir",      en: "New hobby" },
            location:   { fr: "Nouveau lieu",        en: "New location" },
          };
          const newP: ProposalCard[] = [];
          for (const s of result.extracted_suggestions) {
            const type: ProposalType = s.type ? normalizeType(s.type) : inferProposalType(s);
            const d = s.data || s;
            const title = d.name || d.language || d.role || d.title || d.degree || d.diploma ||
              s.name || s.category || (FALLBACK_TITLES[type]?.[lang] ?? "Suggestion");
            const desc = d.description || (d.items ? d.items.join(", ") : "");
            newP.push({
              id: Math.random().toString(36).substring(2, 9),
              type, title, description: desc,
              category: d.category || s.category,
              raw: s, status: "pending",
              emoji: s.emoji || d.emoji || undefined,
              action: s.action || "upsert",
            });
          }
          setProposals(newP);
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unknown error";
      setError(
        lang === "fr"
          ? `Échec de la génération : ${msg}`
          : `Generation failed: ${msg}`
      );
    } finally {
      setIsGenerating(false);
      // Close the SSE stream by clearing the client id
      setSseClientId(null);
    }
  }, [jobPosting, coverLetter, lang, resetAgentStatuses, setSseClientId]);

  // ── Soft Cancel ────────────────────────────────────────────────────────────
  const handleCancel = useCallback(() => {
    // 1. Close SSE connection (triggers useAgentStream cleanup → es.close())
    setSseClientId(null);
    // 2. Reset all stepper state to default
    resetAgentStatuses();
    // 3. Reset local generation state
    setIsGenerating(false);
    setError(null);
  }, [setSseClientId, resetAgentStatuses]);

  // ── Suggestions Handlers ───────────────────────────────────────────────────
  const handleAcceptSuggestion = async (cardId: string) => {
    const card = proposals.find(p => p.id === cardId);
    if (!card) return;

    try {
      const d = card.raw?.data || card.raw || {};
      
      if (card.action !== "delete") {
        if (card.type === "skill") {
          const name = d.name || card.title;
          if (name && !skills.includes(name)) {
            useAppStore.getState().updateSkills([...useAppStore.getState().skills, name]);
          }
        } else if (card.type === "location") {
          const name = d.name || card.title;
          const currentPrefs = useAppStore.getState().preferences;
          if (name && (!currentPrefs.targetLocations || !currentPrefs.targetLocations.includes(name))) {
            useAppStore.getState().updatePreferences({
              targetLocations: [...(currentPrefs.targetLocations || []), name]
            });
          }
        }
      }

      useAppStore.getState().setHasUnsavedChanges(true);

      setProposals(prev => prev.map(p => p.id === cardId ? { ...p, status: "accepted" as const } : p));
      toast.success(lang === "fr" ? "Profil mis à jour" : "Profile updated");
    } catch (e) {
      toast.error(lang === "fr" ? "Erreur lors de l'application" : "Error applying change");
    }
  };

  const handleRejectSuggestion = (cardId: string) => {
    setProposals(prev => prev.map(p => p.id === cardId ? { ...p, status: "rejected" as const } : p));
  };

  // ── Tracker Handler ────────────────────────────────────────────────────────
  const handleAddToTracker = async () => {
    if (!trackerData) return;
    setTrackerAdding(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const payload: ApplicationCreate = {
        job_title: trackerData.jobTitle,
        company: trackerData.company,
        status: "sans_reponse",
        application_date: today,
        documents_sent: trackerData.pdfPath ? [trackerData.pdfPath] : [],
        cv_history_id: trackerData.cvHistoryId,
      };
      await addApplication(payload);
      setTrackerAdded(true);
      toast.success(
        lang === "fr"
          ? "Candidature ajoutée au Tracker avec succès !"
          : "Application successfully added to Tracker!"
      );
    } catch (err) {
      console.error("[CVGenerator] addApplication error:", err);
      toast.error(
        lang === "fr"
          ? "Erreur lors de l'ajout au Tracker."
          : "Error adding application to Tracker."
      );
    } finally {
      setTrackerAdding(false);
    }
  };

  // ─── UI ────────────────────────────────────────────────────────────────────
  return (
    <div className="p-6 max-w-3xl mx-auto space-y-8">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {lang === "fr" ? "Générateur de CV" : "CV Generator"}
        </h1>
        <p className="text-sm text-white/50 mt-1">
          {lang === "fr"
            ? "Collez l'offre d'emploi ci-dessous et cliquez sur Générer."
            : "Paste the job posting below and click Generate."}
        </p>
      </div>

      {/* ── Job Posting Input ───────────────────────────────────────────────── */}
      <div className="space-y-2">
        <label className="block text-sm font-medium text-white/70">
          {lang === "fr" ? "Description de l'offre" : "Job Description"}
        </label>
        <textarea
          value={jobPosting}
          onChange={(e) => setJobPosting(e.target.value)}
          disabled={isGenerating}
          rows={8}
          placeholder={
            lang === "fr"
              ? "Nous recherchons un développeur full-stack…"
              : "We are looking for a full-stack developer…"
          }
          className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/25 focus:outline-none focus:ring-2 focus:ring-violet-500/50 resize-none disabled:opacity-50 transition"
        />
      </div>

      {/* ── Options ────────────────────────────────────────────────────────── */}
      <label className="flex items-center gap-3 cursor-pointer group">
        <div
          onClick={() => setCoverLetter((v) => !v)}
          className={`w-9 h-5 rounded-full transition-colors duration-200 flex items-center px-0.5 ${
            coverLetter ? "bg-violet-600" : "bg-white/15"
          }`}
        >
          <span
            className={`w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
              coverLetter ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </div>
        <span className="text-sm text-white/70 group-hover:text-white/90 transition-colors">
          {lang === "fr"
            ? "Générer la lettre de motivation associée"
            : "Generate associated cover letter"}
        </span>
      </label>

      {/* ── Error banner ───────────────────────────────────────────────────── */}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* ── SSE Agent Stepper (only while generating) ──────────────────────── */}
      {isGenerating && (
        <div className="rounded-2xl border border-white/8 bg-white/4 backdrop-blur-sm px-5 py-5 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/40 mb-3">
            {lang === "fr" ? "Pipeline en cours" : "Pipeline running"}
          </p>
          <HorizontalAgentStepper lang={lang} />
          <div className="flex justify-end pt-2">
            <button
              onClick={handleCancel}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-red-500/30 text-red-400 text-sm font-medium bg-transparent hover:bg-red-500/10 transition-colors active:scale-95"
            >
              <span>✕</span>
              {lang === "fr" ? "Annuler la génération" : "Cancel generation"}
            </button>
          </div>
        </div>
      )}

      {/* ── Generate Button ─────────────────────────────────────────────────── */}
      <button
        onClick={handleGenerate}
        disabled={isGenerating || !jobPosting.trim()}
        className="w-full sm:w-auto flex items-center gap-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-xl shadow-lg shadow-violet-900/30 transition-all duration-200 active:scale-95"
      >
        {isGenerating ? (
          <>
            <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
            </svg>
            {lang === "fr" ? "Génération en cours…" : "Generating…"}
          </>
        ) : (
          <>
            <span>✨</span>
            {lang === "fr" ? "Générer le CV" : "Generate CV"}
          </>
        )}
      </button>

      {/* ── Result ─────────────────────────────────────────────────────────── */}
      {generatedCvUrl && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-5 flex items-center gap-4">
          <span className="text-2xl">📄</span>
          <div className="flex-1 space-y-2">
            <p className="font-medium text-emerald-300">
              {lang === "fr" ? "CV généré avec succès" : "CV generated successfully"}
            </p>
            <a
              href={generatedCvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-emerald-400 underline underline-offset-2 hover:text-emerald-300 transition-colors"
            >
              {lang === "fr" ? "Télécharger le PDF" : "Download PDF"}
            </a>
            {trackerData && (
              <div className="pt-1">
                <button
                  onClick={handleAddToTracker}
                  disabled={trackerAdded || trackerAdding}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    trackerAdded
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-default"
                      : "bg-blue-600/80 hover:bg-blue-600 text-white border border-blue-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
                  }`}
                >
                  {trackerAdded
                    ? (lang === "fr" ? "Ajouté au suivi ✓" : "Added to tracker ✓")
                    : trackerAdding
                      ? (lang === "fr" ? "Ajout..." : "Adding...")
                      : (lang === "fr" ? "Ajouter au suivi des candidatures" : "Add to Application Tracker")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Extracted Suggestions (Feedback Loop) ───────────────────────────── */}
      {proposals.length > 0 && (
        <div className="space-y-4 pt-6 mt-6 border-t border-white/10">
          <h2 className="text-lg font-semibold text-white/90 flex items-center gap-2">
            <span>💡</span>
            {lang === "fr" ? "Optimisations de profil détectées" : "Detected profile optimizations"}
          </h2>
          <div className="grid grid-cols-1 gap-4">
            {proposals.filter(p => p.status === "pending").map(p => (
              <ProposalCardUI
                key={p.id}
                card={p}
                lang={lang}
                onAccept={() => handleAcceptSuggestion(p.id)}
                onReject={() => handleRejectSuggestion(p.id)}
              />
            ))}
          </div>
          {proposals.filter(p => p.status === "accepted").length > 0 && (
            <p className="text-sm font-medium text-emerald-400">
              {lang === "fr" ? "Profil mis à jour avec les nouveaux éléments" : "Profile updated with new elements"}
            </p>
          )}
        </div>
      )}

      {/* ── Context summary ─────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-white/8 bg-white/4 p-4 space-y-1 text-xs text-white/40">
        <p className="font-semibold text-white/60 mb-2">
          {lang === "fr" ? "Contexte utilisé" : "Context used"}
        </p>
        <p>📁 {lang === "fr" ? "Documents" : "Documents"}: {activeRagDocuments.length}</p>
        <p>🛠 {lang === "fr" ? "Compétences" : "Skills"}: {skills.length > 0 ? skills.join(", ") : "—"}</p>
        <p>💬 {lang === "fr" ? "Entretiens" : "Interviews"}: {interviews.length}</p>
      </div>
    </div>
  );
}