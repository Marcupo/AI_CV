"use client";

import { useState, useCallback, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useAppStore } from "@/stores/useAppStore";
import {
  X,
  Briefcase,
  Building2,
  Calendar,
  User,
  FileText,
  StickyNote,
  Trash2,
  CheckCircle2,
  Mail,
  Edit2,
  Loader2,
} from "lucide-react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import type {
  Application,
  ApplicationStatus,
} from "@/types/application-tracker";
import { APPLICATION_STATUSES, STATUS_LABELS } from "@/types/application-tracker";
import DocumentViewer from "./DocumentViewer";
import EmailDropzone from "./EmailDropzone";
import EmailTimeline from "./EmailTimeline";
import TrackerEditModal from "./TrackerEditModal";

/* ── Status color map (small pill) ──────────────────────────────────────── */

const STATUS_PILL: Record<ApplicationStatus, string> = {
  relance:      "bg-amber-500/20 text-amber-400 border-amber-500/40 hover:bg-amber-500/30",
  entretien:    "bg-purple-500/20 text-purple-400 border-purple-500/40 hover:bg-purple-500/30",
  offre:        "bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30",
  refuse:       "bg-red-500/20 text-red-400 border-red-500/40 hover:bg-red-500/30",
  sans_reponse: "bg-slate-500/20 text-slate-400 border-slate-500/40 hover:bg-slate-500/30",
};

const STATUS_ACTIVE: Record<ApplicationStatus, string> = {
  relance:      "bg-amber-500/40 text-amber-300 border-amber-400 ring-2 ring-amber-500/30",
  entretien:    "bg-purple-500/40 text-purple-300 border-purple-400 ring-2 ring-purple-500/30",
  offre:        "bg-emerald-500/40 text-emerald-300 border-emerald-400 ring-2 ring-emerald-500/30",
  refuse:       "bg-red-500/40 text-red-300 border-red-400 ring-2 ring-red-500/30",
  sans_reponse: "bg-slate-500/40 text-slate-300 border-slate-400 ring-2 ring-slate-500/30",
};

/* ── Props ──────────────────────────────────────────────────────────────── */

interface Props {
  application: Application | null;
  onClose: () => void;
  lang: "fr" | "en";
}

/* ── Tab type ───────────────────────────────────────────────────────────── */

type TabKey = "details" | "documents" | "communications";

/* ── Helper ───────────────────────────────────────────────────────────── */

function renderTextWithLinks(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  return text.split(urlRegex).map((part, i) => {
    if (part.match(urlRegex)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-purple-400 hover:text-purple-300 hover:underline break-all"
        >
          {part}
        </a>
      );
    }
    return part;
  });
}

/* ── Component ──────────────────────────────────────────────────────────── */

export default function ApplicationDetailSheet({ application, onClose, lang }: Props) {
  const updateApplication = useAppStore((s) => s.updateApplication);
  const removeApplication = useAppStore((s) => s.removeApplication);
  const uploadEmail = useAppStore((s) => s.uploadEmail);
  const fetchEmails = useAppStore((s) => s.fetchEmails);
  const applicationEmails = useAppStore((s) => s.applicationEmails);
  const isUploadingEmail = useAppStore((s) => s.isUploadingEmail);

  const [activeTab, setActiveTab] = useState<TabKey>("details");
  const [notes, setNotes] = useState(application?.notes ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Inline edit state
  const [contactPerson, setContactPerson] = useState(application?.contact_person ?? "");
  const [appDate, setAppDate] = useState(application?.application_date ? application.application_date.split("T")[0] : "");
  const [intDate, setIntDate] = useState(application?.interview_date ? application.interview_date.split("T")[0] : "");

  // Reset tab when a different application is selected
  useEffect(() => {
    setActiveTab("details");
  }, [application?.id]);

  // Sync notes when application.notes changes externally (e.g. from Edit Modal)
  useEffect(() => {
    setNotes(application?.notes ?? "");
    setContactPerson(application?.contact_person ?? "");
    setAppDate(application?.application_date ? application.application_date.split("T")[0] : "");
    setIntDate(application?.interview_date ? application.interview_date.split("T")[0] : "");
  }, [application]);

  // Fetch emails when Communications tab is activated
  useEffect(() => {
    if (activeTab === "communications" && application?.id) {
      fetchEmails(application.id);
    }
  }, [activeTab, application?.id, fetchEmails]);

  const emails = application ? applicationEmails[application.id] || [] : [];

  /* ── Handlers ──────────────────────────────────────────────────────── */

  const handleStatusChange = useCallback(
    async (status: ApplicationStatus) => {
      if (!application) return;
      try {
        await updateApplication(application.id, { status });
      } catch {
        // Error logged in store
      }
    },
    [application, updateApplication]
  );

  const handleNotesBlur = useCallback(async () => {
    if (!application || notes === (application.notes ?? "")) return;
    setIsSaving(true);
    try {
      await updateApplication(application.id, { notes });
    } catch {
      // Error logged in store
    } finally {
      setIsSaving(false);
    }
  }, [application, notes, updateApplication]);

  const handleInlineUpdate = useCallback(async (field: keyof Application, value: any) => {
    if (!application) return;
    
    // Normalize dates
    let normalizedValue = value;
    if (field.includes("date") && value) {
      normalizedValue = new Date(value).toISOString();
    } else if (field.includes("date") && !value) {
      normalizedValue = null;
    }

    // Check if changed
    const current = application[field];
    if (normalizedValue === current) return;

    setIsSaving(true);
    try {
      await updateApplication(application.id, { [field]: normalizedValue });
    } catch {
      // Error
    } finally {
      setIsSaving(false);
    }
  }, [application, updateApplication]);

  const handleDelete = useCallback(async () => {
    if (!application) return;
    setIsDeleting(true);
    try {
      await removeApplication(application.id);
      onClose();
    } catch {
      setIsDeleting(false);
    }
  }, [application, removeApplication, onClose]);

  /* ── Translations ──────────────────────────────────────────────────── */

  const t = {
    details: lang === "fr" ? "Détails" : "Details",
    documents: lang === "fr" ? "Documents" : "Documents",
    communications: lang === "fr" ? "Communications" : "Communications",
    status: lang === "fr" ? "Statut" : "Status",
    notes: lang === "fr" ? "Notes" : "Notes",
    notesPlaceholder:
      lang === "fr" ? "Ajoutez des notes sur cette candidature…" : "Add notes about this application…",
    saving: lang === "fr" ? "Sauvegarde…" : "Saving…",
    applicationDate: lang === "fr" ? "Date de candidature" : "Application Date",
    interviewDate: lang === "fr" ? "Date d'entretien" : "Interview Date",
    contactPerson: lang === "fr" ? "Personne de contact" : "Contact Person",
    jobPosting: lang === "fr" ? "Offre d'emploi" : "Job Posting",
    delete: lang === "fr" ? "Supprimer" : "Delete",
    deleting: lang === "fr" ? "Suppression…" : "Deleting…",
    na: lang === "fr" ? "N/A" : "N/A",
    edit: lang === "fr" ? "Modifier" : "Edit",
  };

  if (!application) return null;

  /* ── Tab definitions ───────────────────────────────────────────────── */

  const tabs: { key: TabKey; icon: typeof StickyNote; label: string }[] = [
    { key: "details", icon: StickyNote, label: t.details },
    { key: "documents", icon: FileText, label: t.documents },
    { key: "communications", icon: Mail, label: t.communications },
  ];

  return (
    <>
      <Dialog.Root open={!!application} onOpenChange={(open) => !open && onClose()}>
        <Dialog.Portal>
          {/* Overlay */}
          <Dialog.Overlay className="fixed inset-0 z-[40] bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

          {/* Sheet content — slides from right */}
          <Dialog.Content
            className="fixed right-0 inset-y-0 z-[50] w-full max-w-lg flex flex-col
                     bg-gradient-to-b from-slate-900/98 to-slate-950/98 backdrop-blur-xl
                     border-l border-white/10 shadow-2xl
                     data-[state=open]:animate-in data-[state=closed]:animate-out
                     data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right
                     duration-300"
        >
          {/* ── Header ──────────────────────────────────────────────── */}
          <div className="flex items-start gap-3 p-5 border-b border-white/10">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Briefcase className="w-4 h-4 text-purple-400 flex-shrink-0" />
                <Dialog.Title className="text-lg font-bold text-white truncate">
                  {application.job_title}
                </Dialog.Title>
              </div>
              <div className="flex items-center gap-1.5 text-white/50 text-sm">
                <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{application.company}</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button 
                onClick={() => setIsEditModalOpen(true)}
                className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
                title={t.edit}
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <Dialog.Close asChild>
                <button className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0">
                  <X className="w-5 h-5" />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {/* ── Status Selector ─────────────────────────────────────── */}
          <div className="px-5 py-4 border-b border-white/5">
            <p className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-2.5">
              {t.status}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {APPLICATION_STATUSES.map((s) => (
                <button
                  key={s}
                  onClick={() => handleStatusChange(s)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                    application.status === s ? STATUS_ACTIVE[s] : STATUS_PILL[s]
                  }`}
                >
                  {application.status === s && (
                    <CheckCircle2 className="w-3 h-3 inline-block mr-1 -mt-0.5" />
                  )}
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          {/* ── Tabs ────────────────────────────────────────────────── */}
          <div className="flex border-b border-white/10">
            {tabs.map(({ key, icon: Icon, label }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors relative ${
                  activeTab === key
                    ? "text-white"
                    : "text-white/40 hover:text-white/70"
                }`}
              >
                <div className="flex items-center justify-center gap-1.5">
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </div>
                {activeTab === key && (
                  <div className="absolute bottom-0 left-2 right-2 h-0.5 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full" />
                )}
              </button>
            ))}
          </div>

          {/* ── Tab Content ─────────────────────────────────────────── */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {activeTab === "details" ? (
              <>
                {/* Metadata grid */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Application Date */}
                  <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                    <div className="flex items-center gap-1.5 text-white/40 text-xs mb-1">
                      <Calendar className="w-3 h-3" />
                      {t.applicationDate}
                      {isSaving && <Loader2 className="w-2.5 h-2.5 animate-spin ml-auto" />}
                    </div>
                    <input
                      type="date"
                      value={appDate}
                      onChange={(e) => setAppDate(e.target.value)}
                      onBlur={() => handleInlineUpdate("application_date", appDate)}
                      className="w-full bg-transparent text-white text-sm font-medium focus:outline-none focus:ring-1 focus:ring-purple-500/30 rounded px-1 -ml-1 [color-scheme:dark]"
                    />
                  </div>

                  {/* Interview Date */}
                  <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                    <div className="flex items-center gap-1.5 text-white/40 text-xs mb-1">
                      <Calendar className="w-3 h-3" />
                      {t.interviewDate}
                    </div>
                    <input
                      type="date"
                      value={intDate}
                      onChange={(e) => setIntDate(e.target.value)}
                      onBlur={() => handleInlineUpdate("interview_date", intDate)}
                      className="w-full bg-transparent text-white text-sm font-medium focus:outline-none focus:ring-1 focus:ring-purple-500/30 rounded px-1 -ml-1 [color-scheme:dark]"
                    />
                  </div>

                  {/* Contact Person */}
                  <div className="bg-white/5 rounded-xl p-3 border border-white/5 col-span-2">
                    <div className="flex items-center gap-1.5 text-white/40 text-xs mb-1">
                      <User className="w-3 h-3" />
                      {t.contactPerson}
                    </div>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      onBlur={() => handleInlineUpdate("contact_person", contactPerson)}
                      placeholder="Ex: John Doe"
                      className="w-full bg-transparent text-white text-sm font-medium focus:outline-none focus:ring-1 focus:ring-purple-500/30 rounded px-1 -ml-1"
                    />
                  </div>
                </div>

                {/* Job Posting preview */}
                {application.job_posting && (
                  <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                    <div className="flex items-center gap-1.5 text-white/40 text-xs mb-2">
                      <FileText className="w-3 h-3" />
                      {t.jobPosting}
                    </div>
                    <div className="text-white/60 text-xs leading-relaxed whitespace-pre-wrap line-clamp-6">
                      {renderTextWithLinks(application.job_posting)}
                    </div>
                  </div>
                )}

                {/* Notes */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-white/40 uppercase tracking-wider">
                      {t.notes}
                    </label>
                    {isSaving && (
                      <span className="text-[10px] text-white/30 animate-pulse">{t.saving}</span>
                    )}
                  </div>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    onBlur={handleNotesBlur}
                    placeholder={t.notesPlaceholder}
                    rows={5}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/30 focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/20 outline-none transition-colors resize-none"
                  />
                </div>
              </>
            ) : activeTab === "documents" ? (
              /* Documents tab — conditional render for lazy loading */
              <DocumentViewer
                cvHistoryId={application.cv_history_id}
                documentsSent={application.documents_sent}
                lang={lang}
              />
            ) : (
              /* Communications tab — email import & timeline */
              <>
                <EmailDropzone
                  appId={application.id}
                  isUploading={isUploadingEmail}
                  onUpload={uploadEmail}
                  lang={lang}
                />
                <EmailTimeline emails={emails} lang={lang} />
              </>
            )}
          </div>

          <div className="p-4 border-t border-white/10">
            <button
              onClick={() => setDeleteConfirmOpen(true)}
              disabled={isDeleting}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-medium text-red-400/70 hover:text-red-400 bg-red-500/5 hover:bg-red-500/10 border border-red-500/10 hover:border-red-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isDeleting ? t.deleting : t.delete}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>

    {/* Edit Modal (rendered alongside so it overlays) */}
    {application && (
      <TrackerEditModal
        application={application}
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        lang={lang}
      />
    )}

    {/* Delete Confirmation */}
    <ConfirmDialog
      isOpen={deleteConfirmOpen}
      onClose={() => setDeleteConfirmOpen(false)}
      onConfirm={handleDelete}
      isLoading={isDeleting}
      title={lang === "fr" ? "Supprimer la candidature" : "Delete Application"}
      description={
        lang === "fr" 
          ? `Êtes-vous sûr de vouloir supprimer la candidature chez "${application.company}" ? Cette action est irréversible.`
          : `Are you sure you want to delete the application at "${application.company}"? This action cannot be undone.`
      }
      confirmLabel={lang === "fr" ? "Supprimer" : "Delete"}
      cancelLabel={lang === "fr" ? "Annuler" : "Cancel"}
      variant="danger"
    />
    </>
  );
}
