"use client";

import { useState, useEffect, useMemo } from "react";
import { useAppStore } from "@/stores/useAppStore";
import { Card, CardContent } from "@/components/ui/card";
import {
  ClipboardList,
  Briefcase,
  Calendar,
  Award,
  Clock,
  Building2,
  ChevronRight,
  Inbox,
  Sparkles,
  XCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Application, ApplicationStatus } from "@/types/application-tracker";
import { STATUS_LABELS } from "@/types/application-tracker";
import ApplicationDetailSheet from "@/components/tracker/ApplicationDetailSheet";
import TrackerAIAdviceModal from "@/components/tracker/TrackerAIAdviceModal";
import TrackerCreateModal from "@/components/tracker/TrackerCreateModal";

import ConfirmDialog from "@/components/ui/ConfirmDialog";

/* ── Status badge color map ─────────────────────────────────────────────── */

const STATUS_COLORS: Record<ApplicationStatus, string> = {
  relance:       "bg-amber-500/20 text-amber-400 border-amber-500/30",
  entretien:     "bg-purple-500/20 text-purple-400 border-purple-500/30",
  offre:         "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  refuse:        "bg-red-500/20 text-red-400 border-red-500/30",
  sans_reponse:  "bg-slate-500/20 text-slate-400 border-slate-500/30",
};

/* ── Helpers ─────────────────────────────────────────────────────────────── */

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("fr-CH", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

/* ── Page Component ─────────────────────────────────────────────────────── */

export default function TrackerPage() {
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);
  const [adviceOpen, setAdviceOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const applications = useAppStore((s) => s.applications);
  const isLoadingTracker = useAppStore((s) => s.isLoadingTracker);
  const fetchApplications = useAppStore((s) => s.fetchApplications);
  const analyzeTrackerData = useAppStore((s) => s.analyzeTrackerData);
  const isAnalyzingTracker = useAppStore((s) => s.isAnalyzingTracker);

  // i18n — same pattern as the rest of the app
  useEffect(() => {
    const saved = localStorage.getItem("app-language");
    if (saved === "en" || saved === "fr") setLang(saved);

    const handler = (e: CustomEvent<"fr" | "en">) => setLang(e.detail);
    window.addEventListener("language-change", handler as EventListener);
    return () => window.removeEventListener("language-change", handler as EventListener);
  }, []);

  // Fetch on mount
  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Sync selectedApp with store (after update/delete)
  useEffect(() => {
    if (!selectedApp) return;
    const fresh = applications.find((a) => a.id === selectedApp.id);
    if (!fresh) {
      setSelectedApp(null); // deleted
    } else if (fresh !== selectedApp) {
      setSelectedApp(fresh);
    }
  }, [applications, selectedApp]);

  const handleAIAdvice = async () => {
    try {
      await analyzeTrackerData();
      setAdviceOpen(true);
    } catch (err: any) {
      // Manual trigger for error message if not handled by interceptor or for better UX
      import("sonner").then(({ toast }) => {
        toast.error(lang === "fr" ? "Analyse impossible" : "Analysis impossible", {
          description: err.message,
          icon: <XCircle className="w-5 h-5 text-red-500" />,
          style: {
            background: "#2a0d11",
            color: "#fca5a5",
            borderColor: "#7f1d1d",
          }
        });
      });
    }
  };

  const t = {
    title: lang === "fr" ? "Suivi des Candidatures" : "Application Tracker",
    empty: lang === "fr"
      ? "Aucune candidature enregistrée. Générez un CV pour commencer !"
      : "No applications recorded. Generate a CV to get started!",
    loading: lang === "fr" ? "Chargement…" : "Loading…",
    aiAdvice: lang === "fr" ? "Conseil IA" : "AI Advice",
    add: lang === "fr" ? "Ajouter" : "Add",
  };

  // Group applications by status for Kanban
  const columns = useMemo(() => {
    const statuses: ApplicationStatus[] = ["sans_reponse", "relance", "entretien", "offre", "refuse"];
    const groups: Record<ApplicationStatus, Application[]> = {
      sans_reponse: [],
      relance: [],
      entretien: [],
      offre: [],
      refuse: [],
    };
    applications.forEach((app) => {
      if (groups[app.status]) {
        groups[app.status].push(app);
      }
    });
    // Sort each group by date desc
    statuses.forEach(s => {
      groups[s].sort((a, b) => new Date(b.application_date).getTime() - new Date(a.application_date).getTime());
    });
    return { statuses, groups };
  }, [applications]);

  const updateApplication = useAppStore((s) => s.updateApplication);
  const removeApplication = useAppStore((s) => s.removeApplication);

  const handleStatusChange = async (e: React.ChangeEvent<HTMLSelectElement>, app: Application) => {
    e.stopPropagation();
    const newStatus = e.target.value as ApplicationStatus;
    if (newStatus === app.status) return;
    try {
      await updateApplication(app.id, { status: newStatus });
    } catch (err) {
      console.error("Failed to update status", err);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setDeleteId(id);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setIsDeleting(true);
    try {
      await removeApplication(deleteId);
      setDeleteId(null);
    } catch (err) {
      console.error("Failed to delete application", err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 md:p-6 overflow-x-hidden">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center shadow-lg shadow-purple-500/10">
            <ClipboardList className="w-6 h-6 text-purple-400" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">{t.title}</h1>
            <p className="text-sm text-white/40">{applications.length} {lang === "fr" ? "candidatures au total" : "total applications"}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={() => setCreateOpen(true)}
            className="flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/20 transition-all font-semibold active:scale-95"
          >
            <Plus className="w-4 h-4" />
            {t.add}
          </button>
          
          <button
            onClick={handleAIAdvice}
            disabled={isAnalyzingTracker}
            className="flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-400 hover:bg-amber-500/25 hover:text-amber-300 transition-all font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4 animate-pulse" />
            {t.aiAdvice}
          </button>
        </div>
      </div>

      {/* ── Kanban View ────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-8">
        {isLoadingTracker ? (
          <div className="flex items-center justify-center py-20">
             <div className="flex flex-col items-center gap-4">
               <div className="w-10 h-10 border-4 border-purple-500/20 border-t-purple-500 rounded-full animate-spin" />
               <p className="text-sm text-white/40 font-medium animate-pulse">{t.loading}</p>
             </div>
          </div>
        ) : applications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
            <div className="w-20 h-20 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center mb-6 shadow-xl">
              <Inbox className="w-10 h-10 text-white/20" />
            </div>
            <h2 className="text-xl font-semibold text-white/90 mb-2">{lang === "fr" ? "C'est un peu vide ici..." : "A bit empty here..."}</h2>
            <p className="text-white/40 text-sm max-w-sm mb-8">{t.empty}</p>
          </div>
        ) : (
          <div className="flex flex-row gap-4 overflow-x-auto pb-6 -mx-4 px-4 md:mx-0 md:px-0 snap-x">
            {columns.statuses.map((status) => (
              <div key={status} className="flex-shrink-0 w-[280px] md:w-[320px] flex flex-col gap-4 snap-start">
                {/* Column Header */}
                <div className="flex items-center justify-between px-2">
                  <div className="flex items-center gap-2">
                    <h3 className={cn(
                      "text-sm font-bold uppercase tracking-wider",
                      status === "offre" ? "text-emerald-400" :
                      status === "refuse" ? "text-red-400" :
                      status === "entretien" ? "text-purple-400" :
                      status === "relance" ? "text-amber-400" : "text-white/50"
                    )}>
                      {STATUS_LABELS[status]}
                    </h3>
                    <span className="text-[10px] bg-white/10 text-white/60 px-2 py-0.5 rounded-full font-bold">
                      {columns.groups[status].length}
                    </span>
                  </div>
                </div>

                {/* Column Body */}
                <div className="flex flex-col gap-3 min-h-[500px] p-2 rounded-2xl bg-black/20 border border-white/5 backdrop-blur-sm">
                  {columns.groups[status].map((app) => (
                    <Card
                      key={app.id}
                      onClick={() => setSelectedApp(app)}
                      className="group cursor-pointer bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20 transition-all duration-200 shadow-sm hover:shadow-md"
                    >
                      <CardContent className="p-4 space-y-4">
                        <div className="flex justify-between items-start gap-2">
                          <h4 className="text-sm font-bold text-white group-hover:text-purple-300 transition-colors line-clamp-2 leading-snug">
                            {app.job_title}
                          </h4>
                          <button
                            onClick={(e) => handleDelete(e, app.id)}
                            className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-500/20 text-white/40 hover:text-red-400 transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-xs text-white/60">
                            <Building2 className="w-3.5 h-3.5 text-white/30 shrink-0" />
                            <span className="truncate">{app.company}</span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-white/40 font-medium">
                            <Calendar className="w-3.5 h-3.5 text-white/30 shrink-0" />
                            <span>{formatDate(app.application_date)}</span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-3">
                          {/* CV Badge */}
                          <div className="flex-shrink-0">
                            {app.cv_history_id ? (
                              <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-400/80 uppercase tracking-tighter" title="CV Généré lié">
                                <Award className="w-3 h-3" />
                                <span>CV AI</span>
                              </div>
                            ) : (
                              <div className="w-3 h-3 rounded-full bg-white/5" />
                            )}
                          </div>

                          {/* Status Selector */}
                          <select
                            value={app.status}
                            onChange={(e) => handleStatusChange(e, app)}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[11px] font-semibold bg-white/5 border-none rounded-lg py-1 pl-2 pr-6 text-white/70 focus:ring-1 focus:ring-purple-500/50 outline-none cursor-pointer hover:bg-white/10 transition-colors appearance-none"
                            style={{ 
                              backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='white' stroke-opacity='0.4'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E\")", 
                              backgroundRepeat: 'no-repeat', 
                              backgroundPosition: 'right 0.25rem center', 
                              backgroundSize: '0.75rem' 
                            }}
                          >
                            {columns.statuses.map((s) => (
                              <option key={s} value={s} className="bg-slate-900">
                                {STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  
                  {columns.groups[status].length === 0 && (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center border-2 border-dashed border-white/5 rounded-xl">
                      <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center mb-2">
                         <Plus className="w-4 h-4 text-white/10" />
                      </div>
                      <p className="text-[10px] font-medium text-white/20 uppercase tracking-widest">{lang === "fr" ? "Vide" : "Empty"}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Detail Sheet ───────────────────────────────────────────────── */}
      <ApplicationDetailSheet
        application={selectedApp}
        onClose={() => setSelectedApp(null)}
        lang={lang}
      />

      {/* ── AI Advice Modal ────────────────────────────────────────────── */}
      <TrackerAIAdviceModal
        open={adviceOpen}
        onClose={() => setAdviceOpen(false)}
        lang={lang}
      />

      {/* ── Create Modal ───────────────────────────────────────────────── */}
      <TrackerCreateModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        lang={lang}
      />

      {/* ── Delete Confirmation ────────────────────────────────────────── */}
      <ConfirmDialog
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={confirmDelete}
        isLoading={isDeleting}
        title={lang === "fr" ? "Supprimer la candidature" : "Delete Application"}
        description={lang === "fr" ? "Êtes-vous sûr ? Cette action est irréversible." : "Are you sure? This action cannot be undone."}
        confirmLabel={lang === "fr" ? "Supprimer" : "Delete"}
        cancelLabel={lang === "fr" ? "Annuler" : "Cancel"}
        variant="danger"
      />
    </div>
  );
}
