"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Briefcase, Building2, X, Plus, CalendarPlus } from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import type { ApplicationCreate } from "@/types/application-tracker";

interface TrackerProposalToastProps {
  cvHistoryId: string;
  jobTitle: string;
  company: string;
  pdfPath: string | null;
  lang: "fr" | "en";
  /** Called when dismissed (manual or after action) */
  onDismiss: () => void;
}

export default function TrackerProposalToast({
  cvHistoryId,
  jobTitle,
  company,
  pdfPath,
  lang,
  onDismiss,
}: TrackerProposalToastProps) {
  const [visible, setVisible] = useState(false);
  const [adding, setAdding] = useState(false);
  const addApplication = useAppStore((s) => s.addApplication);

  // Fade in on mount
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 10);
    return () => clearTimeout(timer);
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    setTimeout(onDismiss, 300);
  };

  const handleAdd = async () => {
    setAdding(true);
    try {
      const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
      const payload: ApplicationCreate = {
        job_title: jobTitle,
        company: company,
        status: "sans_reponse",
        application_date: today,
        documents_sent: pdfPath ? [pdfPath] : [],
        cv_history_id: cvHistoryId,
      };
      await addApplication(payload);
      handleDismiss();
      toast.success(
        lang === "fr"
          ? "Candidature ajoutée au Tracker avec succès !"
          : "Application successfully added to Tracker!"
      );
    } catch (err) {
      console.error("[TrackerProposalToast] addApplication error:", err);
      toast.error(
        lang === "fr"
          ? "Erreur lors de l'ajout au Tracker."
          : "Error adding application to Tracker."
      );
      setAdding(false);
    }
  };

  const displayTitle = jobTitle || (lang === "fr" ? "Poste inconnu" : "Unknown position");
  const displayCompany = company || (lang === "fr" ? "Entreprise inconnue" : "Unknown company");

  const t = {
    heading:
      lang === "fr"
        ? "Suivre cette candidature ?"
        : "Track this application?",
    body:
      lang === "fr"
        ? `Souhaitez-vous suivre cette candidature pour le poste de`
        : `Would you like to track this application for`,
    at: lang === "fr" ? "chez" : "at",
    add: lang === "fr" ? "Ajouter au Tracker" : "Add to Tracker",
    adding: lang === "fr" ? "Ajout..." : "Adding...",
    dismiss: lang === "fr" ? "Ignorer" : "Dismiss",
  };

  return (
    <div
      className="fixed bottom-24 right-6 z-[60] w-96 transition-all duration-300 ease-out"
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
            "linear-gradient(135deg, rgba(15,10,40,0.97) 0%, rgba(10,30,60,0.97) 100%)",
          border: "1px solid rgba(59,130,246,0.4)",
          boxShadow:
            "0 0 40px rgba(59,130,246,0.2), 0 20px 40px rgba(0,0,0,0.7)",
        }}
      >
        {/* Top accent bar */}
        <div className="h-1 bg-gradient-to-r from-blue-500 via-cyan-400 to-blue-600" />

        <div className="p-4">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-blue-500/20 border border-blue-500/40 flex items-center justify-center flex-shrink-0">
                <CalendarPlus className="w-4.5 h-4.5 text-blue-400" />
              </div>
              <p className="text-white text-sm font-semibold leading-tight">
                {t.heading}
              </p>
            </div>
            <button
              onClick={handleDismiss}
              className="text-white/30 hover:text-white/70 transition-colors mt-0.5 flex-shrink-0"
              aria-label={t.dismiss}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <p className="text-white/60 text-xs mb-3 leading-relaxed">
            {t.body}
          </p>

          {/* Job info card */}
          <div className="bg-white/5 border border-white/10 rounded-xl p-3 mb-4 space-y-1.5">
            <div className="flex items-center gap-2 text-sm">
              <Briefcase className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
              <span className="text-white font-medium truncate">{displayTitle}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Building2 className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
              <span className="text-white/70 truncate">{displayCompany}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2">
            <button
              onClick={handleDismiss}
              className="flex-1 py-2 rounded-xl text-xs font-medium text-white/50 hover:text-white/80 bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
            >
              {t.dismiss}
            </button>
            <button
              onClick={handleAdd}
              disabled={adding}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600/80 to-cyan-600/80 hover:from-blue-600 hover:to-cyan-600 text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" />
              {adding ? t.adding : t.add}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
