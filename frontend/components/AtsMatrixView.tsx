"use client";

import { useState } from "react";
import type { GatekeeperValidation, KeywordMatch, KnockOutCheck } from "@/types/cv-generator";
import AtsRawScanner from "@/components/AtsRawScanner";

// ─── Importance helpers ───────────────────────────────────────────────────────

const IMPORTANCE_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

function safeImportance(item: KeywordMatch): "high" | "medium" | "low" {
  return item.importance ?? "medium";
}

function safeFrequency(item: KeywordMatch): number {
  return item.frequency ?? 0;
}

/** Sort keywords: high → medium → low, then alphabetically within group */
function sortByImportance(items: KeywordMatch[]): KeywordMatch[] {
  return [...items].sort((a, b) => {
    const ia = IMPORTANCE_ORDER[safeImportance(a)] ?? 1;
    const ib = IMPORTANCE_ORDER[safeImportance(b)] ?? 1;
    if (ia !== ib) return ia - ib;
    return a.keyword.localeCompare(b.keyword);
  });
}

// ─── Importance Section Config ────────────────────────────────────────────────

const IMPORTANCE_SECTIONS = {
  high: {
    icon: "🔴",
    label: { fr: "Critique", en: "Critical" },
    headerStyle: "text-red-400",
    countBg: "bg-red-500/15 border-red-500/25 text-red-400",
  },
  medium: {
    icon: "🟡",
    label: { fr: "Recommandé", en: "Recommended" },
    headerStyle: "text-yellow-400",
    countBg: "bg-yellow-500/15 border-yellow-500/25 text-yellow-400",
  },
  low: {
    icon: "⚪",
    label: { fr: "Optionnel", en: "Nice to Have" },
    headerStyle: "text-white/40",
    countBg: "bg-white/5 border-white/15 text-white/40",
  },
} as const;

// ─── Circular Gauge ───────────────────────────────────────────────────────────

interface GaugeProps {
  score: number; // 0-100
}

function CircularGauge({ score }: GaugeProps) {
  const radius = 52;
  const stroke = 9;
  const normalised = radius - stroke / 2;
  const circumference = 2 * Math.PI * normalised;
  const offset = circumference - (score / 100) * circumference;

  const color =
    score >= 80
      ? "#22c55e" // green-500
      : score >= 55
      ? "#eab308" // yellow-500
      : "#ef4444"; // red-500

  const trackColor = "rgba(255,255,255,0.08)";

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg
        width={radius * 2 + stroke}
        height={radius * 2 + stroke}
        style={{ transform: "rotate(-90deg)" }}
      >
        {/* Track */}
        <circle
          cx={radius + stroke / 2}
          cy={radius + stroke / 2}
          r={normalised}
          fill="none"
          stroke={trackColor}
          strokeWidth={stroke}
        />
        {/* Progress arc */}
        <circle
          cx={radius + stroke / 2}
          cy={radius + stroke / 2}
          r={normalised}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(.4,0,.2,1)" }}
        />
      </svg>
      {/* Score text in the centre */}
      <div className="absolute flex flex-col items-center leading-none">
        <span
          className="text-2xl font-extrabold tabular-nums"
          style={{ color }}
        >
          {score}
        </span>
        <span className="text-[10px] text-white/40 font-medium tracking-widest uppercase mt-0.5">
          /100
        </span>
      </div>
    </div>
  );
}

// ─── Readability Badge ────────────────────────────────────────────────────────

const READABILITY_CONFIG = {
  high: {
    label: { fr: "Lisibilité Élevée", en: "High Readability" },
    bg: "bg-green-500/15 border-green-500/30",
    text: "text-green-400",
    icon: "✦",
  },
  medium: {
    label: { fr: "Lisibilité Moyenne", en: "Medium Readability" },
    bg: "bg-yellow-500/15 border-yellow-500/30",
    text: "text-yellow-400",
    icon: "◆",
  },
  low: {
    label: { fr: "Lisibilité Faible", en: "Low Readability" },
    bg: "bg-red-500/15 border-red-500/30",
    text: "text-red-400",
    icon: "▼",
  },
} as const;

interface ReadabilityBadgeProps {
  level: "high" | "medium" | "low";
  lang: "fr" | "en";
}

function ReadabilityBadge({ level, lang }: ReadabilityBadgeProps) {
  const cfg = READABILITY_CONFIG[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${cfg.bg} ${cfg.text}`}
    >
      <span>{cfg.icon}</span>
      {cfg.label[lang]}
    </span>
  );
}

// ─── Keyword Chip (Importance-Aware) ──────────────────────────────────────────

interface KeywordChipProps {
  match: KeywordMatch;
}

function KeywordChip({ match }: KeywordChipProps) {
  const isHard = match.category === "hard_skill";
  const found = match.is_found;
  const imp = safeImportance(match);
  const freq = safeFrequency(match);

  // ── Importance-driven colour coding ────────────────────────────────────────
  const importanceStyles = {
    high: {
      found: "bg-green-500/15 border-green-500/30 text-green-300",
      missing: "bg-red-500/20 border-red-500/40 text-red-300",
      accent: "border-l-2 border-l-red-500",
    },
    medium: {
      found: "bg-green-500/10 border-green-500/25 text-green-300",
      missing: "bg-red-500/10 border-red-500/25 text-red-300",
      accent: "",
    },
    low: {
      found: "bg-green-500/5 border-green-500/15 text-green-300/70",
      missing: "bg-orange-500/8 border-orange-500/20 text-orange-300/70",
      accent: "",
    },
  };

  const style = importanceStyles[imp];
  const baseStyle = found ? style.found : style.missing;

  const tagStyle = isHard
    ? "bg-sky-500/20 text-sky-400 font-mono text-[9px] tracking-tight"
    : "bg-violet-500/20 text-violet-400 italic text-[9px]";

  // Critical pulse: missing high-importance keyword with 0 frequency
  const criticalPulse = !found && imp === "high" ? "animate-pulse" : "";

  return (
    <div
      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${baseStyle} ${style.accent} ${criticalPulse} text-xs transition-all`}
      title={match.context}
    >
      <span className="font-medium leading-tight">{match.keyword}</span>
      <div className="flex items-center gap-1 flex-shrink-0">
        {/* Frequency badge — only for found keywords or critical missing */}
        {(found || imp === "high") && (
          <span
            className={`px-1.5 py-0.5 rounded-sm text-[9px] font-bold tabular-nums ${
              freq === 0
                ? "bg-red-500/25 text-red-400"
                : "bg-white/10 text-white/60"
            }`}
          >
            ×{freq}
          </span>
        )}
        {/* Category tag */}
        <span className={`px-1.5 py-0.5 rounded-sm ${tagStyle}`}>
          {isHard ? "⚙ tech" : "✦ soft"}
        </span>
      </div>
    </div>
  );
}

// ─── Grouped Keyword Column ───────────────────────────────────────────────────

interface GroupedKeywordColumnProps {
  items: KeywordMatch[];
  lang: "fr" | "en";
  emptyMessage: string;
}

function GroupedKeywordColumn({ items, lang, emptyMessage }: GroupedKeywordColumnProps) {
  if (items.length === 0) {
    return <p className="text-white/30 text-xs italic">{emptyMessage}</p>;
  }

  const sorted = sortByImportance(items);
  const groups: Record<string, KeywordMatch[]> = { high: [], medium: [], low: [] };
  sorted.forEach((item) => {
    const imp = safeImportance(item);
    groups[imp].push(item);
  });

  return (
    <div className="space-y-3 max-h-80 overflow-y-auto pr-1 scrollbar-thin">
      {(["high", "medium", "low"] as const).map((level) => {
        const group = groups[level];
        if (group.length === 0) return null;
        const cfg = IMPORTANCE_SECTIONS[level];

        return (
          <div key={level}>
            {/* Group sub-header */}
            <div className={`flex items-center gap-1.5 mb-1.5`}>
              <span className="text-[10px]">{cfg.icon}</span>
              <span className={`text-[10px] font-semibold uppercase tracking-wider ${cfg.headerStyle}`}>
                {cfg.label[lang]}
              </span>
              <span className={`ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${cfg.countBg}`}>
                {group.length}
              </span>
            </div>
            {/* Chips */}
            <div className="space-y-1.5">
              {group.map((match, i) => (
                <KeywordChip key={`${level}-${i}`} match={match} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── KnockOut Checklist ───────────────────────────────────────────────────────

const CRITERION_META: Record<
  KnockOutCheck["criterion_type"],
  { icon: string; label: { fr: string; en: string } }
> = {
  location:         { icon: "📍", label: { fr: "Localisation",         en: "Location"          } },
  contract_type:    { icon: "📄", label: { fr: "Type de contrat",       en: "Contract Type"     } },
  experience_years: { icon: "🗓️", label: { fr: "Années d'expérience",  en: "Years of Exp."     } },
  language:         { icon: "🗣️", label: { fr: "Langue requise",        en: "Required Language" } },
  education_level:  { icon: "🎓", label: { fr: "Niveau de formation",   en: "Education Level"   } },
  work_permit:      { icon: "🪪", label: { fr: "Permis de travail",     en: "Work Permit"       } },
};

interface KnockOutChecklistProps {
  checks: KnockOutCheck[];
  lang: "fr" | "en";
}

function KnockOutChecklist({ checks, lang }: KnockOutChecklistProps) {
  const failCount = checks.filter((c) => c.status === "fail").length;
  const hasFailures = failCount > 0;

  // Banner config
  const bannerStyle = hasFailures
    ? "bg-red-500/10 border-red-500/30"
    : "bg-green-500/10 border-green-500/25";
  const bannerIcon = hasFailures ? "🚫" : "✅";
  const bannerText = hasFailures
    ? lang === "fr"
      ? `${failCount} critère${failCount > 1 ? "s" : ""} éliminatoire${failCount > 1 ? "s" : ""} non rempli${failCount > 1 ? "s" : ""}`
      : `${failCount} knock-out criterion${failCount > 1 ? "a" : ""} failed`
    : lang === "fr"
    ? "Tous les critères éliminatoires sont remplis"
    : "All knock-out criteria passed";
  const bannerTextColor = hasFailures ? "text-red-300" : "text-green-300";

  return (
    <div className="rounded-2xl border border-white/10 overflow-hidden">
      {/* Section header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white/[0.04] border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="text-base">🚧</span>
          <span className="text-white font-semibold text-sm">
            {lang === "fr" ? "Critères Éliminatoires" : "Knock-Out Checks"}
          </span>
        </div>
        {/* Summary badge */}
        <span
          className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${bannerStyle} ${bannerTextColor}`}
        >
          {bannerIcon} {bannerText}
        </span>
      </div>

      {/* Rows */}
      <div className="divide-y divide-white/[0.06]">
        {checks.map((check, i) => {
          const meta = CRITERION_META[check.criterion_type];

          const statusIcon =
            check.status === "pass"
              ? "✓"
              : check.status === "fail"
              ? "✗"
              : "?";

          const statusStyle =
            check.status === "pass"
              ? "text-green-400 bg-green-500/15 border-green-500/30"
              : check.status === "fail"
              ? "text-red-400 bg-red-500/15 border-red-500/30"
              : "text-white/40 bg-white/5 border-white/15";

          const rowHighlight =
            check.status === "fail" ? "bg-red-500/[0.04]" : "";

          return (
            <div
              key={i}
              className={`flex items-start gap-3 px-4 py-3 ${rowHighlight}`}
            >
              {/* Status badge */}
              <span
                className={`mt-0.5 flex-shrink-0 w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold ${statusStyle}`}
              >
                {statusIcon}
              </span>

              {/* Criterion info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-sm">{meta.icon}</span>
                  <span className="text-white/60 text-[10px] font-semibold uppercase tracking-wider">
                    {meta.label[lang]}
                  </span>
                </div>
                <p className="text-white/85 text-xs leading-snug">
                  {check.requirement_text}
                </p>
                {check.user_profile_value && (
                  <p className="text-white/40 text-[10px] mt-0.5 italic">
                    {lang === "fr" ? "Votre profil : " : "Your profile: "}
                    <span className="text-white/60 not-italic font-medium">
                      {check.user_profile_value}
                    </span>
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface AtsMatrixViewProps {
  gatekeeperValidation: GatekeeperValidation | null;
  lang: "fr" | "en";
  /**
   * True when the validation was loaded from a history archive.
   * Used to pick the correct empty state for the Raw Text tab:
   * - archive  → «generated before PDF extraction existed»
   * - !archive → «extraction failed on this generation»
   */
  isArchive?: boolean;
}

export default function AtsMatrixView({
  gatekeeperValidation,
  lang,
  isArchive = false,
}: AtsMatrixViewProps) {
  // ── Internal sub-tab state ────────────────────────────────────────────────
  const [robotTab, setRobotTab] = useState<"matrix" | "raw">("matrix");

  // ── Empty state ──────────────────────────────────────────────────────────
  if (!gatekeeperValidation) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center select-none">
        <span className="text-5xl opacity-20">🤖</span>
        <p className="text-white/30 text-sm italic">
          {lang === "fr"
            ? "Générez un CV pour voir l'analyse ATS ici."
            : "Generate a CV to see the ATS analysis here."}
        </p>
      </div>
    );
  }

  const {
    overall_score,
    passed,
    knock_out_checks,
    keyword_matrix,
    ats_readability,
    feedback_summary,
    raw_pdf_text,
  } = gatekeeperValidation;

  const validated = keyword_matrix.filter((k) => k.is_found);
  const missing = keyword_matrix.filter((k) => !k.is_found);

  // Knock-out penalty info
  const koFailCount = knock_out_checks?.filter((c) => c.status === "fail").length ?? 0;

  const hasRawText = !!raw_pdf_text?.trim();

  // Label strings
  const lbl = {
    atsScore:      lang === "fr" ? "Score ATS"                   : "ATS Score",
    validatedTitle:lang === "fr" ? "Mots-clés Validés"           : "Validated Keywords",
    missingTitle:  lang === "fr" ? "Mots-clés Manquants"         : "Missing Keywords",
    feedbackTitle: lang === "fr" ? "Synthèse du Gatekeeper"      : "Gatekeeper Summary",
    noValidated:   lang === "fr" ? "Aucun mot-clé détecté."      : "No keywords detected.",
    noMissing:     lang === "fr" ? "Tous les mots-clés sont présents ! 🎉" : "All keywords present! 🎉",
    hardSkill:     lang === "fr" ? "Compétence Technique"        : "Hard Skill",
    softSkill:     lang === "fr" ? "Savoir-être"                 : "Soft Skill",
    tabMatrix:     lang === "fr" ? "Matrice ATS"  : "ATS Matrix",
    tabRaw:        lang === "fr" ? "Texte Brut"   : "Raw Text",
    // Empty state — legacy archive (pre-extraction feature)
    archiveEmptyTitle: lang === "fr" ? "Texte brut non capturé" : "Raw text not captured",
    archiveEmptyDesc:  lang === "fr"
      ? "Cette analyse a été générée avant l'activation de l'extraction PDF. Le score ATS, les mots-clés et les critères éliminatoires restent valides."
      : "This analysis was generated before PDF extraction was enabled. The ATS score, keywords, and knock-out checks remain fully valid.",
    archiveEmptyHint:  lang === "fr" ? "Régénérez une analyse pour capturer le texte brut." : "Re-generate an analysis to capture raw text.",
    // Empty state — fresh extraction failure
    failEmptyTitle: lang === "fr" ? "Extraction du texte échouée" : "Text extraction failed",
    failEmptyDesc:  lang === "fr"
      ? "Le moteur n'a pas pu extraire le texte brut de votre PDF lors de cette génération (PDF image ou protégé). Les autres métriques ATS restent fiables."
      : "The engine could not extract raw text from your PDF this generation (image-based or protected PDF). All other ATS metrics remain reliable.",
    failEmptyHint:  lang === "fr" ? "Essayez avec un PDF natif (texte sélectionnable) pour obtenir ce rapport." : "Try with a native (text-selectable) PDF to get this report.",
    // Penalty / passed labels
    koPenalty: lang === "fr"
      ? `⚠ ${koFailCount} critère${koFailCount > 1 ? "s" : ""} éliminatoire${koFailCount > 1 ? "s" : ""} — score pénalisé`
      : `⚠ ${koFailCount} knock-out${koFailCount > 1 ? "s" : ""} failed — score penalised`,
    passedLabel: lang === "fr" ? "RÉUSSI" : "PASSED",
    failedLabel: lang === "fr" ? "ÉCHOUÉ" : "FAILED",
  };

  return (
    <div className="space-y-5">
      {/* ── Sub-tab switcher ──────────────────────────────────────────────── */}
      <div className="flex gap-1 p-1 rounded-xl bg-black/30 border border-white/10">
        <button
          onClick={() => setRobotTab("matrix")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
            robotTab === "matrix"
              ? "bg-purple-600/80 text-white shadow-lg shadow-purple-900/40"
              : "text-white/50 hover:text-white/80 hover:bg-white/5"
          }`}
        >
          <span>🤖</span> {lbl.tabMatrix}
        </button>
        <button
          onClick={() => setRobotTab("raw")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
            robotTab === "raw"
              ? "bg-emerald-700/80 text-white shadow-lg shadow-emerald-900/40"
              : "text-white/50 hover:text-white/80 hover:bg-white/5"
          }`}
        >
          <span>📄</span> {lbl.tabRaw}
          {!hasRawText && (
            <span className="text-[9px] opacity-60 ml-1 bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded-full">
              {lang === "fr" ? "archive" : "legacy"}
            </span>
          )}
        </button>
      </div>

      {/* ── Raw text tab ─────────────────────────────────────────────────── */}
      {robotTab === "raw" && (
        hasRawText
          ? <AtsRawScanner rawText={raw_pdf_text} lang={lang} />
          : isArchive
            /* ── Legacy archive: extraction didn't exist yet ─────────────── */
            ? (
              <div className="flex flex-col items-center justify-center gap-4 py-14 px-6 rounded-2xl border border-white/10 bg-white/[0.02] text-center">
                <span className="text-5xl opacity-30">📦</span>
                <div className="space-y-2 max-w-xs">
                  <p className="text-white/70 font-semibold text-sm">{lbl.archiveEmptyTitle}</p>
                  <p className="text-white/40 text-xs leading-relaxed">{lbl.archiveEmptyDesc}</p>
                </div>
                <p className="text-amber-400/60 text-[11px] italic">{lbl.archiveEmptyHint}</p>
              </div>
            )
            /* ── Fresh generation: extraction attempted but returned empty ─ */
            : (
              <div className="flex flex-col items-center justify-center gap-4 py-14 px-6 rounded-2xl border border-orange-500/20 bg-orange-500/[0.04] text-center">
                <span className="text-5xl opacity-40">⚠️</span>
                <div className="space-y-2 max-w-xs">
                  <p className="text-orange-300/80 font-semibold text-sm">{lbl.failEmptyTitle}</p>
                  <p className="text-white/40 text-xs leading-relaxed">{lbl.failEmptyDesc}</p>
                </div>
                <p className="text-orange-400/50 text-[11px] italic">{lbl.failEmptyHint}</p>
              </div>
            )
      )}

      {/* ── Matrix tab ───────────────────────────────────────────────────── */}
      {robotTab === "matrix" && (
        <>
          {/* Score header */}
          <div className="flex items-center gap-5 p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <CircularGauge score={overall_score} />
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-white font-bold text-base leading-tight">{lbl.atsScore}</p>
                {/* Passed / Failed badge */}
                {passed !== undefined && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      passed
                        ? "bg-green-500/15 border-green-500/30 text-green-400"
                        : "bg-red-500/15 border-red-500/30 text-red-400"
                    }`}
                  >
                    {passed ? `✅ ${lbl.passedLabel}` : `❌ ${lbl.failedLabel}`}
                  </span>
                )}
              </div>
              <ReadabilityBadge level={ats_readability} lang={lang} />
              <div className="flex gap-3 mt-1">
                <span className="flex items-center gap-1 text-[10px] text-sky-400">
                  <span className="font-mono bg-sky-500/20 px-1 py-0.5 rounded-sm text-[9px]">⚙ tech</span>
                  {lbl.hardSkill}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-violet-400">
                  <span className="italic bg-violet-500/20 px-1 py-0.5 rounded-sm text-[9px]">✦ soft</span>
                  {lbl.softSkill}
                </span>
              </div>
              {/* Knock-out penalty note */}
              {koFailCount > 0 && (
                <p className="text-red-400/80 text-[11px] font-medium mt-1 animate-pulse">
                  {lbl.koPenalty}
                </p>
              )}
            </div>
          </div>

          {/* KnockOut Checklist */}
          {knock_out_checks && knock_out_checks.length > 0 && (
            <KnockOutChecklist checks={knock_out_checks} lang={lang} />
          )}

          {/* Feedback summary */}
          {feedback_summary && (
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <p className="text-white/50 text-[10px] uppercase font-semibold tracking-widest mb-1">
                {lbl.feedbackTitle}
              </p>
              <p className="text-white/75 text-sm italic leading-relaxed">
                {feedback_summary}
              </p>
            </div>
          )}

          {/* Keyword matrix — grouped by importance */}
          <div className="grid grid-cols-2 gap-3">
            {/* Validated column */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 mb-3">
                <span className="text-green-400 text-sm">🟢</span>
                <span className="text-white font-semibold text-sm">{lbl.validatedTitle}</span>
                <span className="ml-auto text-green-400 text-xs font-bold bg-green-500/15 border border-green-500/25 rounded-full px-2 py-0.5">
                  {validated.length}
                </span>
              </div>
              <GroupedKeywordColumn
                items={validated}
                lang={lang}
                emptyMessage={lbl.noValidated}
              />
            </div>

            {/* Missing column */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 mb-3">
                <span className="text-red-400 text-sm">🔴</span>
                <span className="text-white font-semibold text-sm">{lbl.missingTitle}</span>
                <span className="ml-auto text-red-400 text-xs font-bold bg-red-500/15 border border-red-500/25 rounded-full px-2 py-0.5">
                  {missing.length}
                </span>
              </div>
              <GroupedKeywordColumn
                items={missing}
                lang={lang}
                emptyMessage={lbl.noMissing}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
