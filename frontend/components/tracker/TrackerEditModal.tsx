"use client";

import { useState, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useAppStore } from "@/stores/useAppStore";
import { X, Edit2, Building2, Briefcase, Calendar, AlignJustify, Send, Link as LinkIcon, User } from "lucide-react";
import type { Application, ApplicationStatus } from "@/types/application-tracker";
import { APPLICATION_STATUSES, STATUS_LABELS } from "@/types/application-tracker";

interface Props {
  application: Application;
  open: boolean;
  onClose: () => void;
  lang: "fr" | "en";
}

export default function TrackerEditModal({ application, open, onClose, lang }: Props) {
  const updateApplication = useAppStore((s) => s.updateApplication);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState<ApplicationStatus>("sans_reponse");
  const [applicationDate, setApplicationDate] = useState("");
  const [interviewDate, setInterviewDate] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [jobPosting, setJobPosting] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (open && application) {
      setJobTitle(application.job_title || "");
      setCompany(application.company || "");
      setStatus(application.status || "sans_reponse");
      setApplicationDate(application.application_date ? application.application_date.split("T")[0] : "");
      setInterviewDate(application.interview_date ? application.interview_date.split("T")[0] : "");
      setContactPerson(application.contact_person || "");
      setJobPosting(application.job_posting || "");
      setNotes(application.notes || "");
      setError(null);
    }
  }, [open, application]);

  const t = {
    title: lang === "fr" ? "Modifier la candidature" : "Edit Application",
    desc: lang === "fr" ? "Mettre à jour les informations" : "Update information",
    jobTitle: lang === "fr" ? "Poste" : "Job Title",
    company: lang === "fr" ? "Entreprise" : "Company",
    status: lang === "fr" ? "Statut" : "Status",
    date: lang === "fr" ? "Date de candidature" : "Application Date",
    interviewDate: lang === "fr" ? "Date d'entretien" : "Interview Date",
    contactPerson: lang === "fr" ? "Personne de contact" : "Contact Person",
    jobPosting: lang === "fr" ? "Lien ou texte de l'offre (optionnel)" : "Job post link or text (optional)",
    notes: lang === "fr" ? "Notes (optionnel)" : "Notes (optional)",
    cancel: lang === "fr" ? "Annuler" : "Cancel",
    save: lang === "fr" ? "Enregistrer" : "Save",
    saving: lang === "fr" ? "Enregistrement..." : "Saving...",
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle || !company || !applicationDate) return;
    
    setIsSubmitting(true);
    setError(null);
    try {
      await updateApplication(application.id, {
        job_title: jobTitle,
        company,
        status,
        application_date: new Date(applicationDate).toISOString(),
        interview_date: interviewDate ? new Date(interviewDate).toISOString() : null,
        contact_person: contactPerson || null,
        job_posting: jobPosting || null,
        notes: notes || null,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Erreur lors de la modification");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => o === false && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed left-[50%] top-[50%] z-[60] w-full max-w-2xl translate-x-[-50%] translate-y-[-50%] bg-gradient-to-b from-slate-900/98 to-slate-950/98 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-6 duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center">
                <Edit2 className="w-5 h-5 text-purple-400" />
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

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5" />
                  {t.interviewDate}
                </label>
                <input
                  type="date"
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50 [color-scheme:dark]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 flex items-center gap-1.5 uppercase tracking-wider">
                  <User className="w-3.5 h-3.5" />
                  {t.contactPerson}
                </label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50"
                  placeholder="Ex: John Doe"
                />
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
              />
            </div>

            <div className="pt-4 flex items-center justify-end gap-3 border-t border-white/10">
              <button type="button" onClick={onClose} disabled={isSubmitting} className="px-4 py-2 rounded-xl text-sm font-medium text-white/60 hover:text-white hover:bg-white/5 transition-colors">
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-sm font-medium text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isSubmitting ? t.saving : t.save}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
