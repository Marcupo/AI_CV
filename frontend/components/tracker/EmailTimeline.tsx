"use client";

import { useState, useCallback } from "react";
import { Mail, ChevronDown, ChevronUp, Inbox } from "lucide-react";
import type { EmailRecord } from "@/types/application-tracker";

interface Props {
  emails: EmailRecord[];
  lang: "fr" | "en";
}

/** Max characters shown before "Voir plus" */
const BODY_PREVIEW_LENGTH = 200;

export default function EmailTimeline({ emails, lang }: Props) {
  const t = {
    empty:
      lang === "fr"
        ? "Aucun e-mail importé pour cette candidature."
        : "No emails imported for this application.",
    showMore: lang === "fr" ? "Voir plus" : "Show more",
    showLess: lang === "fr" ? "Voir moins" : "Show less",
    from: lang === "fr" ? "De" : "From",
  };

  if (!emails || emails.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-white/30">
        <Inbox className="w-8 h-8 mb-2 opacity-40" />
        <p className="text-sm">{t.empty}</p>
      </div>
    );
  }

  return (
    <div className="relative space-y-0">
      {/* Vertical timeline line */}
      <div className="absolute left-[11px] top-3 bottom-3 w-px bg-gradient-to-b from-purple-500/30 via-purple-500/10 to-transparent" />

      {emails.map((email) => (
        <EmailCard key={email.id} email={email} lang={lang} t={t} />
      ))}
    </div>
  );
}

/* ── Single email card ────────────────────────────────────────────────── */

function EmailCard({
  email,
  lang,
  t,
}: {
  email: EmailRecord;
  lang: "fr" | "en";
  t: { showMore: string; showLess: string; from: string };
}) {
  const [expanded, setExpanded] = useState(false);
  const needsTruncation = email.body_text.length > BODY_PREVIEW_LENGTH;

  const formattedDate = useCallback(() => {
    if (!email.date) return "";
    try {
      return new Date(email.date).toLocaleDateString(
        lang === "fr" ? "fr-CH" : "en-US",
        { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
      );
    } catch {
      return email.date;
    }
  }, [email.date, lang]);

  const displayBody = expanded
    ? email.body_text
    : email.body_text.slice(0, BODY_PREVIEW_LENGTH);

  return (
    <div className="relative pl-7 pb-4 group">
      {/* Timeline dot */}
      <div className="absolute left-[6px] top-[7px] w-[11px] h-[11px] rounded-full border-2 border-purple-500/50 bg-slate-900 group-hover:border-purple-400 transition-colors" />

      <div className="bg-white/[0.03] hover:bg-white/[0.05] rounded-xl border border-white/5 hover:border-white/10 p-3 transition-all">
        {/* Header: sender + date */}
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Mail className="w-3 h-3 text-purple-400/70 flex-shrink-0 mt-0.5" />
            <span className="text-xs text-white/50 truncate">
              {t.from}: <span className="text-white/70">{email.sender || "—"}</span>
            </span>
          </div>
          <span className="text-[10px] text-white/30 whitespace-nowrap flex-shrink-0">
            {formattedDate()}
          </span>
        </div>

        {/* Subject */}
        <p className="text-sm font-semibold text-white mb-1.5 leading-snug">
          {email.subject || "(sans objet)"}
        </p>

        {/* Body preview */}
        {email.body_text && (
          <div>
            <p className="text-xs text-white/40 leading-relaxed whitespace-pre-wrap break-words">
              {displayBody}
              {needsTruncation && !expanded && "…"}
            </p>

            {needsTruncation && (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="mt-1.5 flex items-center gap-1 text-[10px] text-purple-400/70 hover:text-purple-400 transition-colors"
              >
                {expanded ? (
                  <>
                    <ChevronUp className="w-3 h-3" />
                    {t.showLess}
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3 h-3" />
                    {t.showMore}
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
