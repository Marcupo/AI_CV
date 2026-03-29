"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CircleHelp, ChevronRight, Loader2, AlertTriangle, RefreshCcw } from "lucide-react";
import type { InterrogatorQuestion, UserAnswer } from "@/types/cv-generator";

// ─── Section colours ────────────────────────────────────────────────────────

const SECTION_STYLES: Record<string, { badge: string; border: string }> = {
  skills:    { badge: "bg-blue-500/20 text-blue-300",    border: "border-blue-500/30"   },
  experience:{ badge: "bg-purple-500/20 text-purple-300", border: "border-purple-500/30" },
  education: { badge: "bg-teal-500/20 text-teal-300",    border: "border-teal-500/30"   },
  general:   { badge: "bg-white/10 text-white/60",        border: "border-white/20"      },
};

const SECTION_LABELS: Record<string, { fr: string; en: string }> = {
  skills:     { fr: "Compétences", en: "Skills"     },
  experience: { fr: "Expérience",  en: "Experience" },
  education:  { fr: "Formation",   en: "Education"  },
  general:    { fr: "Général",     en: "General"    },
};

// ─── Per-question answer state ───────────────────────────────────────────────

interface QuestionState {
  has_competence: boolean | null; // null = unanswered
  details: string;
}

// ─── Props ───────────────────────────────────────────────────────────────────

interface InterrogatorModalProps {
  questions: InterrogatorQuestion[];
  lang: "fr" | "en";
  onSubmit: (answers: UserAnswer[]) => void;
  isSubmitting?: boolean;
  /** Non-null when the backend rejected the resume (e.g. session expired → 404). */
  apiError?: string | null;
  /** Called when the user clicks "Fermer et recommencer" on the error banner. */
  onCloseAndReset?: () => void;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function InterrogatorModal({
  questions,
  lang,
  onSubmit,
  isSubmitting = false,
  apiError = null,
  onCloseAndReset,
}: InterrogatorModalProps) {
  // Initialise one entry per question
  const [answers, setAnswers] = useState<Record<string, QuestionState>>(() =>
    Object.fromEntries(
      questions.map((q) => [q.id, { has_competence: null, details: "" }])
    )
  );

  // The submit button is disabled until every question has a Yes/No answer
  const allAnswered = useMemo(
    () => questions.every((q) => answers[q.id]?.has_competence !== null),
    [questions, answers]
  );

  const setCompetence = (id: string, value: boolean) =>
    setAnswers((prev) => ({
      ...prev,
      [id]: { ...prev[id], has_competence: value },
    }));

  const setDetails = (id: string, value: string) =>
    setAnswers((prev) => ({
      ...prev,
      [id]: { ...prev[id], details: value },
    }));

  const handleSubmit = () => {
    const payload: UserAnswer[] = questions.map((q) => ({
      question_id: q.id,
      has_competence: answers[q.id].has_competence as boolean,
      details: answers[q.id].details || undefined,
    }));
    onSubmit(payload);
  };

  // ─── i18n strings ──────────────────────────────────────────────────────────
  const t = {
    title:       lang === "fr" ? "Quelques précisions nécessaires" : "A few clarifications needed",
    subtitle:    lang === "fr"
      ? "L'assistant a besoin de vos réponses pour affiner votre CV."
      : "The assistant needs your answers to refine your CV.",
    yes:         lang === "fr" ? "Oui" : "Yes",
    no:          lang === "fr" ? "Non" : "No",
    detailsHint: lang === "fr" ? "Précisez (niveau, contexte, durée…)" : "Add details (level, context, duration…)",
    submit:      lang === "fr" ? "Continuer la génération" : "Continue generation",
    submitting:  lang === "fr" ? "Génération en cours…" : "Generating…",
    unanswered:  lang === "fr" ? "Répondez à toutes les questions pour continuer." : "Answer all questions to continue.",
    errorTitle: lang === "fr" ? "Session expirée" : "Session expired",
    errorDesc:  lang === "fr"
      ? "Votre session a expiré pour des raisons de sécurité. Vos réponses n'ont pas pu être envoyées. Veuillez relancer la génération du CV."
      : "Your session has expired for security reasons. Your answers could not be submitted. Please restart CV generation.",
    closeAndRestart: lang === "fr" ? "Fermer et recommencer" : "Close and restart",
  };

  return (
    /* ── Backdrop ── */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}
    >
      {/* ── Modal card ── */}
      <div
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
        style={{
          background: "linear-gradient(135deg, rgba(15,10,40,0.98) 0%, rgba(30,15,65,0.98) 100%)",
          border: "1px solid rgba(168,85,247,0.35)",
          boxShadow: "0 0 60px rgba(168,85,247,0.3), 0 25px 50px rgba(0,0,0,0.8)",
        }}
      >
        {/* ── Header ── */}
        <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-white/10">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-purple-500/20 border border-purple-500/40 flex items-center justify-center">
                <CircleHelp className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">{t.title}</h2>
                <p className="text-sm text-white/50 mt-0.5">{t.subtitle}</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Question list (scrollable) ── */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {questions.map((question, index) => {
            const sectionKey = question.target_section ?? "general";
            const style = SECTION_STYLES[sectionKey] ?? SECTION_STYLES.general;
            const sectionLabel =
              (SECTION_LABELS[sectionKey] ?? SECTION_LABELS.general)[lang];
            const state = answers[question.id];
            const answered = state?.has_competence !== null;

            return (
              <div
                key={question.id}
                className={`rounded-xl border p-4 transition-all duration-200 ${style.border} ${
                  answered ? "bg-white/5" : "bg-white/[0.03]"
                }`}
              >
                {/* Section badge + question number */}
                <div className="flex items-center gap-2 mb-3">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${style.badge}`}>
                    {sectionLabel}
                  </span>
                  <span className="text-xs text-white/30">#{index + 1}</span>
                </div>

                {/* Question text */}
                <p className="text-white/90 text-sm leading-relaxed mb-4">
                  {question.text}
                </p>

                {/* Radio buttons */}
                <div className="flex gap-3">
                  {/* Oui */}
                  <button
                    type="button"
                    onClick={() => setCompetence(question.id, true)}
                    className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-purple-500/50 ${
                      state?.has_competence === true
                        ? "bg-green-500/30 border-green-500/60 text-green-300"
                        : "bg-white/5 border-white/15 text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    ✓ {t.yes}
                  </button>

                  {/* Non */}
                  <button
                    type="button"
                    onClick={() => setCompetence(question.id, false)}
                    className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-red-500/50 ${
                      state?.has_competence === false
                        ? "bg-red-500/25 border-red-500/50 text-red-300"
                        : "bg-white/5 border-white/15 text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    ✗ {t.no}
                  </button>
                </div>

                {/* Conditional details textarea (only when "Oui") */}
                {state?.has_competence === true && (
                  <div className="mt-3 animate-in fade-in slide-in-from-top-1 duration-200">
                    <Textarea
                      value={state.details}
                      onChange={(e) => setDetails(question.id, e.target.value)}
                      placeholder={t.detailsHint}
                      className="bg-white/10 border-white/20 text-white placeholder-white/30 text-sm h-20 focus:border-purple-400 resize-none"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── Footer ── */}
        <div className="flex-shrink-0 px-6 pb-6 pt-4 border-t border-white/10">
          {apiError ? (
            /* — API error banner (e.g. session expired server-side) — */
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex flex-col items-center gap-3 text-center">
              <div className="flex items-center gap-2 text-red-300">
                <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                <p className="font-semibold text-sm">{t.errorTitle}</p>
              </div>
              <p className="text-xs text-red-300/80 leading-relaxed">{t.errorDesc}</p>
              <Button
                id="session-expired-restart-btn"
                onClick={onCloseAndReset}
                className="mt-1 w-full bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 font-semibold text-sm gap-2"
              >
                <RefreshCcw className="w-4 h-4" />
                {t.closeAndRestart}
              </Button>
            </div>
          ) : (
            /* — Normal footer — */
            <>
              {!allAnswered && (
                <p className="text-xs text-white/40 text-center mb-3">{t.unanswered}</p>
              )}
              <Button
                id="interrogator-submit-btn"
                onClick={handleSubmit}
                disabled={!allAnswered || isSubmitting}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-semibold py-3 rounded-xl transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                {isSubmitting ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t.submitting}</>
                ) : (
                  <><ChevronRight className="w-4 h-4 mr-2" />{t.submit}</>
                )}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
