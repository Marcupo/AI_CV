"use client";

import { Check, X, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { TYPE_CONFIG } from "./types";
import type { ProposalCard } from "./types";

// ─── JSX rendering helpers (must live in .tsx) ───────────────────────────────

export function renderMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part}</span>;
  });
}

function renderCardContent(card: ProposalCard, lang: "fr" | "en") {
  const d = card.raw?.data || card.raw || {};
  const isDelete = card.action === "delete";
  switch (card.type) {
    case "language":
      return (
        <div className="flex items-center gap-2">
          <span className={cn("text-sm font-bold", isDelete ? "text-red-300 line-through" : "text-white")}>{d.name || d.language || card.title}</span>
          {(d.level || d.proficiency) && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 whitespace-nowrap truncate max-w-[120px]">
              {d.level || d.proficiency}
            </span>
          )}
        </div>
      );
    case "experience":
      return (
        <div>
          <span className={cn("text-sm font-bold", isDelete ? "text-red-300 line-through" : "text-white")}>{d.role || d.title || card.title}</span>
          {d.company && <span className="text-xs text-white/50"> @ {d.company}</span>}
          {d.description && <p className="text-xs text-white/40 mt-0.5 line-clamp-1">{d.description}</p>}
        </div>
      );
    case "education":
      return (
        <div>
          <span className={cn("text-sm font-bold", isDelete ? "text-red-300 line-through" : "text-white")}>{d.degree || d.diploma || card.title}</span>
          {(d.school || d.institution) && <span className="text-xs text-white/50"> — {d.school || d.institution}</span>}
        </div>
      );
    case "project":
      return (
        <div>
          <span className={cn("text-sm font-bold", isDelete ? "text-red-300 line-through" : "text-white")}>{d.name || card.title}</span>
          {d.description && <p className="text-xs text-white/40 mt-0.5 line-clamp-1">{d.description}</p>}
          {d.context && <p className="text-[11px] text-white/35 italic mt-0.5 line-clamp-1">{d.context}</p>}
        </div>
      );
    case "location":
      return (
        <div>
          {(d.category || card.category) && (
            <span className="text-[10px] text-white/40 font-medium mb-0.5 block">{d.category || card.category}</span>
          )}
          <span className={cn("inline-flex items-center text-sm font-bold", isDelete ? "text-red-300 line-through" : "text-white")}>{d.name || card.title}</span>
          {d.context && <p className="text-[11px] text-white/35 italic mt-0.5 line-clamp-1">{d.context}</p>}
        </div>
      );
    case "hobby":
      return (
        <div>
          <span className={cn("text-sm font-bold", isDelete ? "text-red-300 line-through" : "text-white")}>{d.name || card.title}</span>
          {d.description && <p className="text-xs text-white/40 mt-0.5 line-clamp-1">{d.description}</p>}
        </div>
      );
    case "skill":
    default:
      return (
        <div>
          {(d.category || card.category) && (
            <span className="text-[10px] text-white/40 font-medium mb-0.5 block">{d.category || card.category}</span>
          )}
          <span className={cn("inline-flex items-center text-sm font-bold", isDelete ? "text-red-300 line-through" : "text-white")}>{d.name || card.title}</span>
          {d.context && <p className="text-[11px] text-white/35 italic mt-0.5 line-clamp-1">Via {d.context}</p>}
        </div>
      );
  }
}

interface ProposalCardUIProps {
  card: ProposalCard;
  onAccept: () => void;
  onReject: () => void;
  lang: "fr" | "en";
}

export default function ProposalCardUI({ card, onAccept, onReject, lang }: ProposalCardUIProps) {
  const cfg = TYPE_CONFIG[card.type] || TYPE_CONFIG.skill;
  const Icon = cfg.icon;
  const isDelete = card.action === "delete";

  return (
    <div className={cn(
      "group relative rounded-xl p-4 transition-all duration-300 border",
      card.status === "pending" && !isDelete && "bg-gradient-to-br from-white/[0.08] to-white/[0.03] border-white/15 shadow-lg shadow-purple-500/5 hover:shadow-purple-500/10 hover:border-white/25 hover:from-white/[0.12]",
      card.status === "pending" && isDelete && "bg-gradient-to-br from-red-500/[0.08] to-red-900/[0.05] border-red-500/25 shadow-lg shadow-red-500/5 hover:shadow-red-500/10 hover:border-red-400/35 hover:from-red-500/[0.12]",
      card.status === "pending" && card.justUpdated && "ring-2 ring-amber-400/50",
      card.status === "accepted" && !isDelete && "border-emerald-400/20 bg-emerald-500/5",
      card.status === "accepted" && isDelete && "border-red-400/20 bg-red-500/5",
      card.status === "animating-out" && "animate-fade-out-up opacity-0 border-transparent",
    )}>
      {card.status === "pending" && !isDelete && (
        <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-amber-500/5 via-purple-500/5 to-blue-500/5 pointer-events-none" />
      )}
      {card.status === "pending" && isDelete && (
        <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-red-500/5 via-red-400/5 to-orange-500/5 pointer-events-none" />
      )}

      <div className="relative flex items-start gap-3">
        <div className={cn(
          "p-2 rounded-lg flex-shrink-0 flex items-center justify-center w-9 h-9 ring-1",
          isDelete ? "bg-red-500/10 ring-red-500/20" : cn(cfg.bg, "ring-white/10"),
        )}>
          {card.emoji ? (
            <span className="text-xl leading-none">{card.emoji}</span>
          ) : isDelete ? (
            <Trash2 className="w-4 h-4 text-red-400" />
          ) : (
            <Icon className={cn("w-4 h-4", cfg.color)} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          {renderCardContent(card, lang)}
          <div className="flex items-center gap-1.5 mt-1">
            <span className={cn(
              "text-[10px] font-semibold uppercase tracking-wider inline-flex items-center gap-1 px-2 py-0.5 rounded-full",
              isDelete ? "bg-red-500/10 text-red-400" : cn(cfg.bg, cfg.color),
            )}>
              {lang === "fr" ? cfg.labelFr : cfg.label}
            </span>
            {isDelete && (
              <span className="text-[10px] font-semibold uppercase tracking-wider inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/20">
                {lang === "fr" ? "Suppression" : "Deletion"}
              </span>
            )}
          </div>
        </div>
      </div>

      {card.status === "pending" && (
        <div className="relative flex gap-2 mt-3">
          <button
            onClick={onAccept}
            className={cn(
              "flex-1 text-xs flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg transition-all font-semibold border",
              isDelete
                ? "bg-red-500/20 text-red-300 hover:bg-red-500/30 border-red-500/20 hover:border-red-400/40"
                : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border-emerald-500/20 hover:border-emerald-400/40",
            )}
          >
            {isDelete ? (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                {lang === "fr" ? "Supprimer" : "Delete"}
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                {lang === "fr" ? "Valider" : "Accept"}
              </>
            )}
          </button>
          <button
            onClick={onReject}
            className="text-xs flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-white/5 text-white/40 hover:bg-red-500/15 hover:text-red-300 transition-all border border-white/5 hover:border-red-500/20"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
