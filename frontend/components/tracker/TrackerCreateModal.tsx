"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useAppStore } from "@/stores/useAppStore";
import { X, Plus, Building2, Briefcase, Calendar, AlignJustify, Send, Link as LinkIcon } from "lucide-react";
import type { ApplicationStatus } from "@/types/application-tracker";
import { APPLICATION_STATUSES, STATUS_LABELS } from "@/types/application-tracker";

interface Props {
  open: boolean;
  onClose: () => void;
  lang: "fr" | "en";
}

export default function TrackerCreateModal({ open, onClose, lang }: Props) {
  const addApplication = useAppStore((s) => s.addApplication);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState<ApplicationStatus>("sans_reponse");
  const [applicationDate, setApplicationDate] = useState(new Date().toISOString().split("T")[0]);
  const [jobPosting, setJobPosting] = useState("");
  const [notes, setNotes] = useState("");

  const t = {
    title: lang === "fr" ? "Nouvelle candidature" : "New Application",
    desc: lang === "fr" ? "Ajouter une candidature manuellement" : "Add an application manually",
    jobTitle: lang === "fr" ? "Poste" : "Job Title",
    company: lang === "fr" ? "Entreprise" : "Company",
    status: lang === "fr" ? "Statut" : "Status",
    date: lang === "fr" ? "Date de candidature" : "Application Date",
    jobPosting: lang === "fr" ? "Lien ou texte de l'offre (optionnel)" : "Job post link or text (optional)",
    notes: lang === "fr" ? "Notes (optionnel)" : "Notes (optional)",
    cancel: lang === "fr" ? "Annuler" : "Cancel",
    create: lang === "fr" ? "Créer" : "Create",
    creating: lang === "fr" ? "Création..." : "Creating...",
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle || !company || !applicationDate) return;
    
    setIsSubmitting(true);
    setError(null);
    try {
      await addApplication({
        job_title: jobTitle,
        company,
        status,
        application_date: new Date(applicationDate).toISOString(),
        job_posting: jobPosting || null,
        notes: notes || null,
      });
      // Reset
      setJobTitle("");
      setCompany("");
      setStatus("sans_reponse");
      setApplicationDate(new Date().toISOString().split("T")[0]);
      setJobPosting("");
      setNotes("");
      onClose();
    } catch (err: any) {
      setError(err.message || "Erreur de création");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed left-[50%] top-[50%] z-50 w-full max-w-lg translate-x-[-50%] translate-y-[-50%] bg-gradient-to-b from-slate-900/98 to-slate-950/98 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-6 duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center">
                <Plus className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <Dialog.Title className="text-lg font-bold text-white">
                  {t.title}
                </Dialog.Title>
                <Dialog.Description className="text-sm text-white/50">
                  {t.desc}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button disabled={isSubmitting} className="p-2 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5 min-w-0">
                <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                  <Briefcase className="w-3.5 h-3.5" />
                  {t.jobTitle} *
                </label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50"
                  placeholder="Ex: Développeur Full-Stack"
                />
              </div>

              <div className="space-y-1.5 min-w-0">
                <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                  <Building2 className="w-3.5 h-3.5" />
                  {t.company} *
                </label>
                <input
                  type="text"
                  required
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50"
                  placeholder="Ex: Google"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5" />
                  {t.date} *
                </label>
                <input
                  type="date"
                  required
                  value={applicationDate}
                  onChange={(e) => setApplicationDate(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50 [color-scheme:dark]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                  <Send className="w-3.5 h-3.5" />
                  {t.status}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500/50 appearance-none [color-scheme:dark]"
                >
                  {APPLICATION_STATUSES.map(s => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                <LinkIcon className="w-3.5 h-3.5" />
                {t.jobPosting}
              </label>
              <textarea
                value={jobPosting}
                onChange={(e) => setJobPosting(e.target.value)}
                rows={2}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50 resize-y"
                placeholder="Lien ou contenu de l'annonce..."
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                <AlignJustify className="w-3.5 h-3.5" />
                {t.notes}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50 resize-y"
                placeholder="Remarques..."
              />
            </div>

            <div className="pt-4 flex items-center justify-end gap-3 border-t border-white/10">
              <Dialog.Close asChild>
                <button type="button" disabled={isSubmitting} className="px-4 py-2 rounded-xl text-sm font-medium text-white/60 hover:text-white hover:bg-white/5 transition-colors">
                  {t.cancel}
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-sm font-medium text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isSubmitting ? t.creating : t.create}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
