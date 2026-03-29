"use client";

import { useState, useRef, useEffect, KeyboardEvent } from "react";
import { X, Ban, Home, Building2, Shuffle, ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/* ─── Types ─── */
export interface CareerCompassData {
  targetPositions: string[];
  acceptedPositions: string[];
  salaryMin: number;
  salaryMax: number;
  salaryPeriod: "annual" | "hourly";
  workMode: "remote" | "hybrid" | "onsite" | "";
  remoteDaysMin: number;
  contractTypes: Record<"cdi" | "cdd" | "freelance", "" | "wanted" | "excluded">;
  targetLocations: string[];
  dealBreakers: string[];
}

export const DEFAULT_CAREER_COMPASS: CareerCompassData = {
  targetPositions: [],
  acceptedPositions: [],
  salaryMin: 0,
  salaryMax: 0,
  salaryPeriod: "annual",
  workMode: "",
  remoteDaysMin: 0,
  contractTypes: { cdi: "", cdd: "", freelance: "" },
  targetLocations: [],
  dealBreakers: [],
};

interface Props {
  data: CareerCompassData;
  onChange: (data: CareerCompassData) => void;
  lang: "fr" | "en";
}

/* ─── Swiss Cantons list ─── */
const SWISS_CANTONS = [
  "Argovie", "Appenzell Rhodes-Extérieures", "Appenzell Rhodes-Intérieures",
  "Bâle-Campagne", "Bâle-Ville", "Berne", "Fribourg", "Genève", "Glaris",
  "Grisons", "Jura", "Lucerne", "Neuchâtel", "Nidwald", "Obwald",
  "Schaffhouse", "Schwyz", "Soleure", "Saint-Gall", "Thurgovie",
  "Tessin", "Uri", "Valais", "Vaud", "Zoug", "Zurich",
];

/* ─── Swiss number formatting helpers ─── */
const formatSwiss = (n: number): string => {
  if (!n) return "";
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u2019"); // ' (apostrophe)
};

const parseSwiss = (s: string): number => {
  // Strip apostrophes / spaces and parse
  return Number(s.replace(/[\u2019' \s]/g, "")) || 0;
};

/* ─── Component ─── */
export default function CareerWidgets({ data, onChange, lang }: Props) {
  const [positionInput, setPositionInput] = useState("");
  const [acceptedInput, setAcceptedInput] = useState("");
  const [cantonInput, setCantonInput] = useState("");
  const [showCantonDropdown, setShowCantonDropdown] = useState(false);
  const cantonDropdownRef = useRef<HTMLDivElement>(null);
  const [dealBreakerInput, setDealBreakerInput] = useState("");
  // Display values for salary inputs (formatted strings)
  const [salaryMinDisplay, setSalaryMinDisplay] = useState(formatSwiss(data.salaryMin));
  const [salaryMaxDisplay, setSalaryMaxDisplay] = useState(formatSwiss(data.salaryMax));

  // Click outside to close canton dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cantonDropdownRef.current && !cantonDropdownRef.current.contains(e.target as Node)) {
        setShowCantonDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const update = <K extends keyof CareerCompassData>(key: K, value: CareerCompassData[K]) => {
    onChange({ ...data, [key]: value });
  };

  /* ── Translations ── */
  const t = lang === "fr" ? {
    sectionPositions: "Ciblage de Poste",
    targetLabel: "Postes Visés",
    targetPlaceholder: "Le job de vos rêves…",
    targetHint: "Entrée pour ajouter",
    acceptedLabel: "Postes Ouverts / Connexes",
    acceptedPlaceholder: "Les alternatives acceptables…",
    sectionSalary: "Rémunération",
    salaryMin: "Minimum Vital",
    salaryMinSub: "Le Deal Breaker",
    salaryMax: "Objectif Cible",
    salaryMaxSub: "Le Bonheur",
    annual: "Annuel",
    hourly: "Taux Horaire",
    sectionWork: "Cadre de Travail",
    remoteFirst: "Remote First",
    remoteSub: "Surtout du télétravail",
    hybrid: "Hybride",
    hybridSub: "Flexible, un mix",
    onsite: "Présentiel",
    onsiteSub: "Au bureau",
    remoteDaysQ: "Combien de jours de télétravail MINIMUM exiges-tu ?",
    remoteDaysSuffix: "j minimum / semaine",
    contractLabel: "Type de contrat",
    sectionCantons: "Lieux & Cantons Ciblés",
    cantonPlaceholder: "Chercher un canton ou taper un lieu…",
    cantonHint: "Sélectionnez un canton ou tapez un lieu libre puis Entrée",
    sectionDeal: "Lignes Rouges",
    dealPlaceholder: "Ex: Secteur Défense, Techno PHP, Pas de parking…",
    dealHint: "Entrée pour ajouter",
  } : {
    sectionPositions: "Position Targeting",
    targetLabel: "Target Roles",
    targetPlaceholder: "Your dream job…",
    targetHint: "Enter to add",
    acceptedLabel: "Open / Adjacent Roles",
    acceptedPlaceholder: "Acceptable alternatives…",
    sectionSalary: "Compensation",
    salaryMin: "Hard Minimum",
    salaryMinSub: "The Deal Breaker",
    salaryMax: "Ideal Target",
    salaryMaxSub: "The Happy Place",
    annual: "Annual",
    hourly: "Hourly Rate",
    sectionWork: "Work Environment",
    remoteFirst: "Remote First",
    remoteSub: "Mostly remote",
    hybrid: "Hybrid",
    hybridSub: "Flexible mix",
    onsite: "On-site",
    onsiteSub: "At the office",
    remoteDaysQ: "How many remote days per week do you require at MINIMUM?",
    remoteDaysSuffix: "days min / week",
    contractLabel: "Contract Type",
    sectionCantons: "Target Locations & Cantons",
    cantonPlaceholder: "Search a canton or type any location…",
    cantonHint: "Select a canton or type a custom location then Enter",
    sectionDeal: "Deal Breakers",
    dealPlaceholder: "e.g. Defense sector, PHP, No parking…",
    dealHint: "Enter to add",
  };

  /* ── Chip helpers ── */
  const addChip = (field: "targetPositions" | "acceptedPositions" | "targetLocations" | "dealBreakers", value: string) => {
    const trimmed = value.trim();
    const arr = (data[field] as string[]) || [];
    if (!trimmed || arr.includes(trimmed)) return;
    update(field, [...arr, trimmed]);
  };
  const removeChip = (field: "targetPositions" | "acceptedPositions" | "targetLocations" | "dealBreakers", index: number) => {
    const arr = [...((data[field] as string[]) || [])];
    arr.splice(index, 1);
    update(field, arr);
  };

  const handleKey = (field: "targetPositions" | "acceptedPositions" | "targetLocations" | "dealBreakers", setter: (v: string) => void, value: string) =>
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") { e.preventDefault(); addChip(field, value); setter(""); }
    };

  /* ── Contract triple-toggle: neutral → wanted → excluded → neutral ── */
  const toggleContract = (ct: "cdi" | "cdd" | "freelance") => {
    const current = data.contractTypes[ct];
    const next = current === "" ? "wanted" : current === "wanted" ? "excluded" : "";
    update("contractTypes", { ...data.contractTypes, [ct]: next });
  };

  /* ── Work modes config ── */
  const workModes = [
    { id: "remote" as const, icon: Home, label: t.remoteFirst, sub: t.remoteSub, color: "emerald" },
    { id: "hybrid" as const, icon: Shuffle, label: t.hybrid, sub: t.hybridSub, color: "blue" },
    { id: "onsite" as const, icon: Building2, label: t.onsite, sub: t.onsiteSub, color: "amber" },
  ];

  // Only show stepper for hybrid mode (remote = 5j auto, onsite = no TT)
  const showRemoteDays = data.workMode === "hybrid";

  /* ── When selecting Remote, auto-set 5 days ── */
  const handleWorkMode = (newMode: "remote" | "hybrid" | "onsite" | "") => {
    if (newMode === "remote") {
      onChange({ ...data, workMode: newMode, remoteDaysMin: 5 });
    } else {
      update("workMode", newMode);
    }
  };

  /* ── Salary helpers ── */
  const step = data.salaryPeriod === "annual" ? 5000 : 5;

  const handleSalaryChange = (field: "salaryMin" | "salaryMax", raw: string, setDisplay: (s: string) => void) => {
    // Allow free typing: strip formatting, keep digits
    const cleaned = raw.replace(/[\u2019' \s]/g, "");
    if (cleaned === "" || /^\d+$/.test(cleaned)) {
      setDisplay(raw);
      update(field, Number(cleaned) || 0);
    }
  };

  const handleSalaryBlur = (field: "salaryMin" | "salaryMax", setDisplay: (s: string) => void) => {
    // Format on blur
    setDisplay(formatSwiss(data[field]));
  };

  const handleSalaryFocus = (field: "salaryMin" | "salaryMax", setDisplay: (s: string) => void) => {
    // Show raw number on focus for easy editing
    const val = data[field];
    setDisplay(val ? String(val) : "");
  };

  const handleSalaryKeyDown = (field: "salaryMin" | "salaryMax", setDisplay: (s: string) => void) =>
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        const newVal = data[field] + step;
        update(field, newVal);
        setDisplay(formatSwiss(newVal));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const newVal = Math.max(0, data[field] - step);
        update(field, newVal);
        setDisplay(formatSwiss(newVal));
      }
    };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-pop-in pb-8">

      {/* ═══════════════════════════════════════ */}
      {/* Section 1: Position Targeting           */}
      {/* ═══════════════════════════════════════ */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10 overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-white text-lg font-bold">{t.sectionPositions}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Target Positions */}
          <div>
            <label className="text-sm font-semibold text-white/80 mb-2 block">{t.targetLabel}</label>
            <div className="flex flex-wrap gap-2 mb-2 min-h-[2rem]">
              {data.targetPositions.map((pos, i) => (
                <span key={i} className="animate-chip-in inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-600/40 to-pink-600/40 text-white text-sm font-medium border border-purple-500/25 shadow-sm shadow-purple-500/10">
                  {pos}
                  <button onClick={() => removeChip("targetPositions", i)} className="text-white/40 hover:text-white transition-colors" aria-label={`Remove ${pos}`}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <input
              value={positionInput}
              onChange={e => setPositionInput(e.target.value)}
              onKeyDown={handleKey("targetPositions", setPositionInput, positionInput)}
              placeholder={t.targetPlaceholder}
              className="w-full bg-white/5 border border-white/10 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/30 outline-none transition-all"
            />
            <p className="text-white/25 text-[10px] mt-1">{t.targetHint}</p>
          </div>

          {/* Accepted Positions */}
          <div>
            <label className="text-sm font-semibold text-white/60 mb-2 block">{t.acceptedLabel}</label>
            <div className="flex flex-wrap gap-2 mb-2 min-h-[2rem]">
              {data.acceptedPositions.map((pos, i) => (
                <span key={i} className="animate-chip-in inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-white/80 text-sm font-medium border border-white/15">
                  {pos}
                  <button onClick={() => removeChip("acceptedPositions", i)} className="text-white/30 hover:text-white transition-colors" aria-label={`Remove ${pos}`}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <input
              value={acceptedInput}
              onChange={e => setAcceptedInput(e.target.value)}
              onKeyDown={handleKey("acceptedPositions", setAcceptedInput, acceptedInput)}
              placeholder={t.acceptedPlaceholder}
              className="w-full bg-white/5 border border-white/10 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/30 outline-none transition-all"
            />
          </div>
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════ */}
      {/* Section 2: Salary                       */}
      {/* ═══════════════════════════════════════ */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10 overflow-hidden">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-white text-lg font-bold">{t.sectionSalary}</CardTitle>
            {/* Period toggle */}
            <div className="flex gap-1 bg-white/5 rounded-lg p-1">
              {([{ id: "annual" as const, label: t.annual }, { id: "hourly" as const, label: t.hourly }]).map(p => (
                <button
                  key={p.id}
                  onClick={() => update("salaryPeriod", p.id)}
                  className={`text-xs px-3 py-1.5 rounded-md font-semibold transition-all ${
                    data.salaryPeriod === p.id
                      ? "bg-emerald-600/30 text-emerald-300 shadow-sm"
                      : "text-white/40 hover:text-white/60"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-6">
            {/* Minimum */}
            <div className="space-y-2">
              <div>
                <label className="text-sm font-semibold text-red-300/80 block">{t.salaryMin}</label>
                <p className="text-[10px] text-white/30">{t.salaryMinSub}</p>
              </div>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  value={salaryMinDisplay}
                  onChange={e => handleSalaryChange("salaryMin", e.target.value, setSalaryMinDisplay)}
                  onBlur={() => handleSalaryBlur("salaryMin", setSalaryMinDisplay)}
                  onFocus={() => handleSalaryFocus("salaryMin", setSalaryMinDisplay)}
                  onKeyDown={handleSalaryKeyDown("salaryMin", setSalaryMinDisplay)}
                  placeholder={data.salaryPeriod === "hourly" ? "45" : "90\u2019000"}
                  className="w-full bg-white/5 border border-white/10 focus:border-red-400 focus:ring-1 focus:ring-red-400/30 rounded-xl pl-4 pr-14 py-3 text-lg text-white font-mono placeholder:text-white/20 outline-none transition-all"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-emerald-400/60 font-bold">CHF</span>
              </div>
            </div>
            {/* Target */}
            <div className="space-y-2">
              <div>
                <label className="text-sm font-semibold text-emerald-300/80 block">{t.salaryMax}</label>
                <p className="text-[10px] text-white/30">{t.salaryMaxSub}</p>
              </div>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  value={salaryMaxDisplay}
                  onChange={e => handleSalaryChange("salaryMax", e.target.value, setSalaryMaxDisplay)}
                  onBlur={() => handleSalaryBlur("salaryMax", setSalaryMaxDisplay)}
                  onFocus={() => handleSalaryFocus("salaryMax", setSalaryMaxDisplay)}
                  onKeyDown={handleSalaryKeyDown("salaryMax", setSalaryMaxDisplay)}
                  placeholder={data.salaryPeriod === "hourly" ? "65" : "120\u2019000"}
                  className="w-full bg-white/5 border border-white/10 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/30 rounded-xl pl-4 pr-14 py-3 text-lg text-white font-mono placeholder:text-white/20 outline-none transition-all"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-emerald-400/60 font-bold">CHF</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════ */}
      {/* Section 3: Work Environment              */}
      {/* ═══════════════════════════════════════ */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10 overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-white text-lg font-bold">{t.sectionWork}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Work Mode Radio Cards */}
          <div className="grid grid-cols-3 gap-3">
            {workModes.map(mode => {
              const isActive = data.workMode === mode.id;
              const Icon = mode.icon;
              const colorMap: Record<string, { active: string; ring: string; icon: string }> = {
                emerald: { active: "bg-emerald-600/20 border-emerald-500/40", ring: "ring-emerald-400/30", icon: "text-emerald-400" },
                blue: { active: "bg-blue-600/20 border-blue-500/40", ring: "ring-blue-400/30", icon: "text-blue-400" },
                amber: { active: "bg-amber-600/20 border-amber-500/40", ring: "ring-amber-400/30", icon: "text-amber-400" },
              };
              const cc = colorMap[mode.color];
              return (
                <button
                  key={mode.id}
                  onClick={() => handleWorkMode(isActive ? "" : mode.id)}
                  className={`relative flex flex-col items-center gap-2 p-5 rounded-2xl border transition-all duration-300 ${
                    isActive
                      ? `${cc.active} ring-2 ${cc.ring} scale-[1.02]`
                      : "bg-white/[0.03] border-white/10 hover:bg-white/[0.06] hover:border-white/20"
                  }`}
                >
                  <Icon className={`w-8 h-8 transition-colors ${isActive ? cc.icon : "text-white/30"}`} />
                  <span className={`text-sm font-bold transition-colors ${isActive ? "text-white" : "text-white/50"}`}>{mode.label}</span>
                  <span className={`text-[10px] transition-colors ${isActive ? "text-white/60" : "text-white/25"}`}>{mode.sub}</span>
                </button>
              );
            })}
          </div>

          {/* Remote days stepper — only for Hybrid */}
          {showRemoteDays && (
            <div className="bg-white/[0.03] rounded-xl px-5 py-4 border border-white/5 animate-pop-in">
              <p className="text-sm text-white/60 mb-3">{t.remoteDaysQ}</p>
              <div className="flex items-center gap-4">
                <div className="flex items-center bg-white/5 rounded-xl border border-white/10 overflow-hidden">
                  <button
                    onClick={() => update("remoteDaysMin", Math.max(0, data.remoteDaysMin - 1))}
                    className="px-3 py-2.5 text-white/50 hover:text-white hover:bg-white/10 transition-all"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                  <span className="w-12 text-center text-xl font-bold text-white tabular-nums">{data.remoteDaysMin}</span>
                  <button
                    onClick={() => update("remoteDaysMin", Math.min(5, data.remoteDaysMin + 1))}
                    className="px-3 py-2.5 text-white/50 hover:text-white hover:bg-white/10 transition-all"
                  >
                    <ChevronUp className="w-5 h-5" />
                  </button>
                </div>
                <span className="text-sm text-white/40">{t.remoteDaysSuffix}</span>
              </div>
            </div>
          )}

          {/* Contract types */}
          <div>
            <label className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-2 block">{t.contractLabel}</label>
            <div className="flex gap-2">
              {(["cdi", "cdd", "freelance"] as const).map(ct => {
                const state = data.contractTypes[ct];
                return (
                  <button
                    key={ct}
                    onClick={() => toggleContract(ct)}
                    className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all border ${
                      state === "wanted"
                        ? "bg-purple-600/25 text-purple-300 border-purple-500/30"
                        : state === "excluded"
                        ? "bg-red-600/25 text-red-300 border-red-500/30"
                        : "bg-white/5 text-white/40 border-white/5 hover:bg-white/10 hover:text-white/60"
                    }`}
                  >
                    {state === "excluded" && "🚫 "}{ct.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════ */}
      {/* Section 4: Target Cantons / Locations     */}
      {/* ═══════════════════════════════════════ */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10 border-l-2 border-l-cyan-500/30 relative z-20">
        <CardHeader className="pb-2">
          <CardTitle className="text-white text-lg font-bold flex items-center gap-2">
            {t.sectionCantons}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2 mb-3 min-h-[2rem]">
            {(data.targetLocations || []).map((canton, i) => (
              <span key={i} className="animate-chip-in inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cyan-600/20 text-cyan-300 text-sm font-medium border border-cyan-500/20">
                📍 {canton}
                <button onClick={() => removeChip("targetLocations", i)} className="text-cyan-400/40 hover:text-cyan-300 transition-colors" aria-label={`Remove ${canton}`}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
          {/* Creatable Combobox */}
          <div className="relative" ref={cantonDropdownRef}>
            <input
              value={cantonInput}
              onChange={e => { setCantonInput(e.target.value); setShowCantonDropdown(true); }}
              onFocus={() => setShowCantonDropdown(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const trimmed = cantonInput.trim();
                  if (trimmed) {
                    addChip("targetLocations", trimmed);
                    setCantonInput("");
                    setShowCantonDropdown(false);
                  }
                } else if (e.key === "Escape") {
                  setShowCantonDropdown(false);
                }
              }}
              placeholder={t.cantonPlaceholder}
              className="w-full bg-white/5 border border-white/10 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/30 outline-none transition-all"
            />
            {showCantonDropdown && (() => {
              const existing = new Set((data.targetLocations || []).map(c => c.toLowerCase()));
              const query = cantonInput.toLowerCase().trim();
              const filtered = SWISS_CANTONS.filter(c =>
                !existing.has(c.toLowerCase()) &&
                (!query || c.toLowerCase().includes(query))
              );
              const showFreeEntry = query && !SWISS_CANTONS.some(c => c.toLowerCase() === query) && !existing.has(query);
              if (filtered.length === 0 && !showFreeEntry) return null;
              return (
                <div className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-xl bg-slate-900/95 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/40 py-1">
                  {showFreeEntry && (
                    <button
                      className="w-full text-left px-4 py-2 text-sm text-cyan-300 hover:bg-cyan-500/15 transition-colors flex items-center gap-2"
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => {
                        addChip("targetLocations", cantonInput.trim());
                        setCantonInput("");
                        setShowCantonDropdown(false);
                      }}
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/20">
                        {lang === "fr" ? "Ajouter" : "Add"}
                      </span>
                      <span className="font-medium">{`"${cantonInput.trim()}"`}</span>
                    </button>
                  )}
                  {filtered.map(canton => (
                    <button
                      key={canton}
                      className="w-full text-left px-4 py-2 text-sm text-white/80 hover:bg-white/10 hover:text-white transition-colors flex items-center gap-2"
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => {
                        addChip("targetLocations", canton);
                        setCantonInput("");
                        setShowCantonDropdown(false);
                      }}
                    >
                      {canton}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
          <p className="text-white/25 text-[10px] mt-1">{t.cantonHint}</p>
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════ */}
      {/* Section 5: Deal Breakers                 */}
      {/* ═══════════════════════════════════════ */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10 overflow-hidden border-l-2 border-l-red-500/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-white text-lg font-bold flex items-center gap-2">
            <Ban className="w-5 h-5 text-red-400/70" />
            {t.sectionDeal}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2 mb-3 min-h-[2rem]">
            {data.dealBreakers.map((db, i) => (
              <span key={i} className="animate-chip-in inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600/20 text-red-300 text-sm font-medium border border-red-500/20">
                {db}
                <button onClick={() => removeChip("dealBreakers", i)} className="text-red-400/40 hover:text-red-300 transition-colors" aria-label={`Remove ${db}`}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
          <input
            value={dealBreakerInput}
            onChange={e => setDealBreakerInput(e.target.value)}
            onKeyDown={handleKey("dealBreakers", setDealBreakerInput, dealBreakerInput)}
            placeholder={t.dealPlaceholder}
            className="w-full bg-white/5 border border-white/10 focus:border-red-500 focus:ring-1 focus:ring-red-500/30 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/30 outline-none transition-all"
          />
          <p className="text-white/25 text-[10px] mt-1">{t.dealHint}</p>
        </CardContent>
      </Card>
    </div>
  );
}
