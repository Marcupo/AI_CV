"use client";

import { useEffect, useState } from "react";
import { Sparkles, X, ArrowRight } from "lucide-react";
import type { SuggestedChange } from "@/types/cv-generator";

interface CVSuggestionToastProps {
  suggestions: SuggestedChange[];
  lang: "fr" | "en";
  /** Called when the user clicks "Open Profile" */
  onNavigate?: () => void;
  /** Called when dismissed (auto or manual) */
  onDismiss: () => void;
  /** Auto-dismiss delay in ms, default 6000 */
  duration?: number;
}

export default function CVSuggestionToast({
  suggestions,
  lang,
  onNavigate,
  onDismiss,
  duration = 6000,
}: CVSuggestionToastProps) {
  const [visible, setVisible] = useState(false);

  // Fade in on mount, auto-dismiss after `duration`
  useEffect(() => {
    // Next tick so the transition fires
    const showTimer = setTimeout(() => setVisible(true), 10);
    const hideTimer = setTimeout(() => {
      setVisible(false);
      setTimeout(onDismiss, 300); // wait for fade-out
    }, duration);

    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [duration, onDismiss]);

  const handleDismiss = () => {
    setVisible(false);
    setTimeout(onDismiss, 300);
  };

  const count = suggestions.length;
  const preview = suggestions.slice(0, 3);

  const t = {
    title:
      lang === "fr"
        ? `${count} nouvelle${count > 1 ? "s" : ""} suggestion${count > 1 ? "s" : ""} détectée${count > 1 ? "s" : ""}`
        : `${count} new suggestion${count > 1 ? "s" : ""} detected`,
    subtitle:
      lang === "fr"
        ? "Vos réponses ont enrichi votre profil."
        : "Your answers have enriched your profile.",
    open:
      lang === "fr"
        ? "Voir le Profil"
        : "Open Profile",
    dismiss: lang === "fr" ? "Ignorer" : "Dismiss",
  };

  return (
    <div
      className="fixed bottom-6 right-6 z-[60] w-80 transition-all duration-300 ease-out"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(16px)",
      }}
      role="status"
      aria-live="polite"
    >
      <div
        className="rounded-2xl shadow-2xl overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, rgba(15,10,40,0.97) 0%, rgba(30,15,65,0.97) 100%)",
          border: "1px solid rgba(168,85,247,0.4)",
          boxShadow:
            "0 0 40px rgba(168,85,247,0.25), 0 20px 40px rgba(0,0,0,0.7)",
        }}
      >
        {/* Progress bar */}
        <div className="h-0.5 bg-white/10 relative overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-purple-500 to-pink-500"
            style={{
              animation: `shrink ${duration}ms linear forwards`,
            }}
          />
        </div>

        <div className="p-4">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-purple-500/20 border border-purple-500/40 flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-4 h-4 text-purple-400" />
              </div>
              <div>
                <p className="text-white text-sm font-semibold leading-tight">
                  {t.title}
                </p>
                <p className="text-white/50 text-xs mt-0.5">{t.subtitle}</p>
              </div>
            </div>
            <button
              onClick={handleDismiss}
              className="text-white/30 hover:text-white/70 transition-colors mt-0.5 flex-shrink-0"
              aria-label={t.dismiss}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Suggestion preview chips */}
          <div className="flex flex-wrap gap-1.5 mb-3">
            {preview.map((s, i) => (
              <span
                key={i}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${
                  (s as any).action === "delete"
                    ? "bg-red-500/20 text-red-300 border-red-500/25"
                    : "bg-purple-500/20 text-purple-300 border-purple-500/25"
                }`}
              >
                <span>{s.emoji}</span>
                <span className="truncate max-w-[100px]">{s.data.name}</span>
              </span>
            ))}
            {count > 3 && (
              <span className="px-2 py-0.5 rounded-full text-xs bg-white/5 text-white/40 border border-white/10">
                +{count - 3}
              </span>
            )}
          </div>

          {/* Actions */}
          {onNavigate && (
            <button
              onClick={() => {
                handleDismiss();
                onNavigate();
              }}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600/80 to-pink-600/80 hover:from-purple-600 hover:to-pink-600 text-white transition-all"
            >
              {t.open}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Keyframe for shrinking progress bar */}
      <style>{`
        @keyframes shrink {
          from { width: 100%; }
          to   { width: 0%; }
        }
      `}</style>
    </div>
  );
}
