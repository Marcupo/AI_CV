import {
  Wrench, Languages, Briefcase, GraduationCap,
  FolderKanban, Heart, MapPin,
} from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Message {
  role: "user" | "assistant";
  content: string;
  quickReplies?: string[];
  isError?: boolean;
  failedMessage?: string;
  isSystem?: boolean;
}

export type ProposalType =
  | "skill"
  | "language"
  | "experience"
  | "education"
  | "project"
  | "hobby"
  | "location";

export interface ProposalCard {
  id: string;
  type: ProposalType;
  title: string;
  description: string;
  category?: string;
  raw: any;
  status: "pending" | "accepted" | "rejected" | "animating-out";
  justUpdated?: boolean;
  emoji?: string;
  action?: "upsert" | "delete";
}

export interface ProfileAIAssistantProps {
  lang: "fr" | "en";
  onProfileUpdated?: () => void;
}

// ─── Config ──────────────────────────────────────────────────────────────────

export const TYPE_CONFIG: Record<
  ProposalType,
  { icon: any; label: string; labelFr: string; color: string; bg: string }
> = {
  skill:      { icon: Wrench,        label: "Skill",      labelFr: "Compétence",       color: "text-amber-400",   bg: "bg-amber-500/10" },
  language:   { icon: Languages,     label: "Language",   labelFr: "Langue",            color: "text-blue-400",    bg: "bg-blue-500/10" },
  experience: { icon: Briefcase,     label: "Experience", labelFr: "Expérience",        color: "text-purple-400",  bg: "bg-purple-500/10" },
  education:  { icon: GraduationCap, label: "Education",  labelFr: "Formation",         color: "text-emerald-400", bg: "bg-emerald-500/10" },
  project:    { icon: FolderKanban,  label: "Project",    labelFr: "Projet",            color: "text-pink-400",    bg: "bg-pink-500/10" },
  hobby:      { icon: Heart,         label: "Interest",   labelFr: "Centre d'intérêt", color: "text-rose-400",    bg: "bg-rose-500/10" },
  location:   { icon: MapPin,        label: "Location",   labelFr: "Lieu",              color: "text-cyan-400",    bg: "bg-cyan-500/10" },
};

// ─── Pure helpers ─────────────────────────────────────────────────────────────

export function detectQuickReplies(text: string, lang: "fr" | "en"): string[] | undefined {
  const lc = text.toLowerCase();
  if (!text.includes("?")) return undefined;
  const patterns = lang === "fr"
    ? ["est-ce que", "as-tu", "avais-tu", "utilises-tu", "maîtrises-tu", "connais-tu", "c'est correct"]
    : ["do you", "did you", "have you", "are you", "is that correct", "would you say"];
  if (patterns.some((p) => lc.includes(p))) {
    return lang === "fr"
      ? ["👍 Oui", "👎 Non", "🔄 Plus ou moins"]
      : ["👍 Yes", "👎 No", "🔄 Sort of"];
  }
  return undefined;
}

export function playSuccessSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.3);
  } catch {}
}

export function sanitizeLanguageLevel(raw: string): string {
  if (!raw) return "Intermédiaire";
  const lc = raw.toLowerCase().trim();
  if (lc.includes("native") || lc.includes("natif") || lc.includes("maternel") || lc.includes("mother tongue") || lc.includes("langue maternelle")) {
    return "Natif";
  }
  const cefrMatch = raw.match(/\b([ABC][12])\b/i);
  if (cefrMatch) return cefrMatch[1].toUpperCase();
  if (lc.includes("fluent") || lc.includes("courant")) return "C2";
  if (lc.includes("intermediate") || lc.includes("intermédiaire")) return "B1";
  if (lc.includes("beginner") || lc.includes("débutant")) return "A1";
  return raw;
}

export function normalizeType(raw: string): ProposalType {
  const t = (raw || "").toLowerCase().trim();
  const map: Record<string, ProposalType> = {
    skill: "skill", skills: "skill", compétence: "skill", competence: "skill",
    language: "language", languages: "language", langue: "language",
    experience: "experience", experiences: "experience", expérience: "experience",
    education: "education", educations: "education", formation: "education",
    project: "project", projects: "project", projet: "project",
    hobby: "hobby", hobbies: "hobby", interest: "hobby", interests: "hobby",
    "centre d'intérêt": "hobby", loisir: "hobby", loisirs: "hobby",
    location: "location", locations: "location", lieu: "location", lieux: "location",
    canton: "location", cantons: "location",
    preference: "skill",
  };
  return map[t] || "skill";
}

export function inferProposalType(skill: any): ProposalType {
  if (skill.type) return normalizeType(skill.type);
  const n = (skill.name || skill.category || "").toLowerCase();
  if (["langue", "language", "anglais", "français", "espagnol", "allemand", "portugais", "serbe", "english", "french", "spanish", "german"].some(k => n.includes(k))) return "language";
  if (["expérience", "experience", "emploi", "poste", "job"].some(k => n.includes(k))) return "experience";
  if (["formation", "education", "diplôme", "master", "licence", "bachelor", "bts", "bac"].some(k => n.includes(k))) return "education";
  if (["projet", "project", "app", "application"].some(k => n.includes(k))) return "project";
  if (["hobby", "hobbies", "interest", "loisir", "sport", "football", "cuisine", "musique", "cinéma", "voyage", "lecture"].some(k => n.includes(k))) return "hobby";
  return "skill";
}

