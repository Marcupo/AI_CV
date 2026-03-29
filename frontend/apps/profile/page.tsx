"use client";

import { useState, useEffect, useCallback } from "react";
import { useAppStore } from "@/stores/useAppStore";
import { useAutoSave } from "@/hooks/useAutoSave";

// ─── Sticky Bar ──────────────────────────────────────────────────────────────

function StickyBar({ saveStatus }: { saveStatus: ReturnType<typeof useAutoSave>["saveStatus"] }) {
  if (saveStatus === "idle") return null;

  const config = {
    pending: {
      dot: "bg-amber-400 animate-pulse",
      text: "Modifications détectées...",
      textColor: "text-white/70",
      bg: "bg-amber-500/10 border-amber-500/20",
    },
    saving: {
      dot: null, // spinner instead
      text: "Sauvegarde en cours...",
      textColor: "text-white/50",
      bg: "bg-white/5 border-white/10",
    },
    saved: {
      dot: "bg-emerald-400",
      text: "Profil à jour",
      textColor: "text-emerald-300",
      bg: "bg-emerald-500/10 border-emerald-500/20",
    },
    error: {
      dot: "bg-red-400",
      text: "Échec de la sauvegarde",
      textColor: "text-red-300",
      bg: "bg-red-500/10 border-red-500/20",
    },
  }[saveStatus];

  return (
    <div
      className={`fixed top-4 right-4 z-50 flex items-center gap-2.5 rounded-full border px-4 py-2 text-sm shadow-lg backdrop-blur-md transition-all duration-300 ${config.bg}`}
    >
      {saveStatus === "saving" ? (
        <svg
          className="w-3.5 h-3.5 animate-spin text-white/40 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z"
          />
        </svg>
      ) : (
        <span className={`w-2 h-2 rounded-full shrink-0 ${config.dot}`} />
      )}
      <span className={`font-medium ${config.textColor}`}>{config.text}</span>
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ProfileArchitect() {
  const skills = useAppStore((s) => s.skills);
  const interviews = useAppStore((s) => s.interviews);
  const preferences = useAppStore((s) => s.preferences);
  const updateSkills = useAppStore((s) => s.updateSkills);
  const setHasUnsavedChanges = useAppStore((s) => s.setHasUnsavedChanges);

  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [newSkill, setNewSkill] = useState("");

  // ── Language sync ──────────────────────────────────────────────────────────
  useEffect(() => {
    const saved = localStorage.getItem("app-language");
    if (saved === "en" || saved === "fr") setLang(saved);
    const handler = (e: CustomEvent<"fr" | "en">) => setLang(e.detail);
    window.addEventListener("language-change", handler as EventListener);
    return () => window.removeEventListener("language-change", handler as EventListener);
  }, []);

  // ── Build the profile payload to PUT (stable reference via useCallback) ────
  const getProfilePayload = useCallback(
    () => ({
      skills,
      interviews,
      preferences,
    }),
    [skills, interviews, preferences]
  );

  // ── Auto-save ──────────────────────────────────────────────────────────────
  const { saveStatus } = useAutoSave(getProfilePayload);

  // ── Skill management (demo interaction that marks dirty state) ─────────────
  const handleAddSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed || skills.includes(trimmed)) return;
    updateSkills([...skills, trimmed]);
    setNewSkill("");
  };

  const handleRemoveSkill = (skill: string) => {
    updateSkills(skills.filter((s) => s !== skill));
  };

  return (
    <>
      {/* ── Auto-save indicator (fixed pill, top-right) ──────────────────── */}
      <StickyBar saveStatus={saveStatus} />

      <div className="p-6 max-w-3xl mx-auto space-y-8">
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {lang === "fr" ? "Architecte de Profil" : "Profile Architect"}
          </h1>
          <p className="text-sm text-white/50 mt-1">
            {lang === "fr"
              ? "Les modifications sont sauvegardées automatiquement après 3 secondes d'inactivité."
              : "Changes are auto-saved 3 seconds after the last modification."}
          </p>
        </div>

        {/* ── Skills section (interactive demo of auto-save) ───────────────── */}
        <section className="space-y-4">
          <h2 className="text-base font-semibold text-white/80">
            {lang === "fr" ? "Compétences" : "Skills"}
          </h2>

          {/* Add skill */}
          <div className="flex gap-2">
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddSkill()}
              placeholder={lang === "fr" ? "Ajouter une compétence…" : "Add a skill…"}
              className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-white/25 focus:outline-none focus:ring-2 focus:ring-violet-500/50 transition"
            />
            <button
              onClick={handleAddSkill}
              className="rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-4 py-2.5 transition-colors active:scale-95"
            >
              {lang === "fr" ? "Ajouter" : "Add"}
            </button>
          </div>

          {/* Skills list */}
          {skills.length === 0 ? (
            <p className="text-sm text-white/30 italic">
              {lang === "fr" ? "Aucune compétence enregistrée." : "No skills yet."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/8 px-3 py-1 text-sm text-white/80"
                >
                  {skill}
                  <button
                    onClick={() => handleRemoveSkill(skill)}
                    className="text-white/30 hover:text-red-400 transition-colors leading-none"
                    aria-label={`Remove ${skill}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* ── Interviews summary ───────────────────────────────────────────── */}
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white/80">
            {lang === "fr" ? "Réponses STAR enregistrées" : "STAR answers recorded"}
          </h2>
          {interviews.length === 0 ? (
            <p className="text-sm text-white/30 italic">
              {lang === "fr" ? "Aucune réponse enregistrée." : "No answers recorded yet."}
            </p>
          ) : (
            <div className="space-y-2">
              {interviews.map((iv, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-white/8 bg-white/4 px-4 py-3 text-sm"
                >
                  <p className="text-white/60 font-medium truncate">{iv.question}</p>
                  <p className="text-white/40 text-xs mt-0.5 truncate">{iv.answer}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Manual save trigger (debug/testing) ──── */}
        <button
          onClick={() => setHasUnsavedChanges(true)}
          className="text-xs text-white/20 hover:text-white/50 transition-colors"
        >
          [debug] Marquer comme modifié
        </button>
      </div>
    </>
  );
}