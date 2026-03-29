"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  FileText,
  Send,
  Download,
  MessageSquare,
  FileSearch,
  Upload,
  History,
  ArchiveRestore,
  X,
  Copy,
  Check,
  Loader2,
  FileEdit,
  Files,
  ChevronDown,
  Sparkles
} from "lucide-react";
import JobInput from "@/components/JobInput";
import { DocumentManager } from "@/components/DocumentManager";
import InterrogatorModal from "@/components/InterrogatorModal";
import CVSuggestionToast from "@/components/CVSuggestionToast";
import TrackerProposalToast from "@/components/TrackerProposalToast";
import CVHistoryPanel from "@/components/CVHistoryPanel";
import AtsMatrixView from "@/components/AtsMatrixView";
import HorizontalAgentStepper from "@/components/HorizontalAgentStepper";
import { useAgentStream } from "@/hooks/useAgentStream";
import { useAppStore } from "@/stores/useAppStore";
import type { InterrogatorQuestion, UserAnswer, CVGenerationResponse, SuggestedChange, CVHistoryDetail, GatekeeperValidation, KeywordMatch, APIErrorDetail } from "@/types/cv-generator";
import { normalizeType, inferProposalType } from "@/components/profile/proposal/types";
import type { ProposalCard } from "@/components/profile/proposal/types";
import ProposalCardUI from "@/components/profile/proposal/ProposalCardUI";
import { mergeCardIntoProfile } from "@/components/profile/useProfileChat";
import { toast } from "sonner";

interface CVData {
  title: string;
  usp: string;
  summary: string;
  experiences: Array<{
    title: string;
    company: string;
    date_range: string;
    description_bullets: string[];
  }>;
  education: Array<{
    degree: string;
    school: string;
    year: string;
    description?: string;
  }>;
  skills: Array<{
    category: string;
    items: string[];
  }>;
  languages: Array<{
    language: string;
    proficiency: string;
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
    url?: string;
  }>;
  hobbies: Array<{
    name: string;
    description?: string;
  }>;
  ats_compatibility_score: number;
}

interface GenerationResponse {
  cv_data: CVData;
  verification: {
    verified: boolean;
    missing_evidence: string[];
    suspicious_claims: string[];
    evidence_score: number;
  };
  missing_info: Array<{
    category: string;
    description: string;
    suggested_questions: string[];
    priority: number;
  }>;
  ats_validation: {
    score: number;
    passed: boolean;
    missing_keywords: string[];
    formatting_issues: string[];
    recommendations: string[];
  };
  gatekeeper_validation?: GatekeeperValidation;
  pdf_path?: string;
}

export default function Home() {
  const router = useRouter();
  useAgentStream();
  const setSseClientId = useAppStore((s) => s.setSseClientId);
  const resetAgentStatuses = useAppStore((s) => s.resetAgentStatuses);
  const [apiError, setApiError] = useState<string | null>(null);
  const [jobPosting, setJobPosting] = useState("");
  const [userContext, setUserContext] = useState("");
  const [selectedLibraryDocs, setSelectedLibraryDocs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [generationResponse, setGenerationResponse] = useState<GenerationResponse | null>(null);
  const [purging, setPurging] = useState(true);
  const [activeTab, setActiveTab] = useState<"preview" | "json" | "robot">("preview");
  const [pdfContent, setPdfContent] = useState<string>("");
  const [htmlPreview, setHtmlPreview] = useState<string>("");
  const [lang, setLang] = useState<"fr" | "en">("fr");

  // ── Interrogator state ──────────────────────────────────────────────────────
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pendingQuestions, setPendingQuestions] = useState<InterrogatorQuestion[]>([]);
  const [showInterrogatorModal, setShowInterrogatorModal] = useState(false);
  const [isSubmittingAnswers, setIsSubmittingAnswers] = useState(false);

  // ── Resume API error (404 from /generate-cv/resume) ─────────────────────
  const [resumeApiError, setResumeApiError] = useState<string | null>(null);

  /** Reset all interrogation state and close the modal */
  const handleCloseAndReset = useCallback(() => {
    setSessionId(null);
    setPendingQuestions([]);
    setShowInterrogatorModal(false);
    setResumeApiError(null);
    resetAgentStatuses();
  }, [resetAgentStatuses]);

  // ── Profile suggestions toast state ──────────────────────────────────────
  const [toastSuggestions, setToastSuggestions] = useState<SuggestedChange[]>([]);
  const [inlineSuggestions, setInlineSuggestions] = useState<ProposalCard[]>([]);
  const [trackerProposal, setTrackerProposal] = useState<{
    cvHistoryId: string;
    jobTitle: string;
    company: string;
    pdfPath: string | null;
  } | null>(null); // Tracker proposal toast state
  const addPendingSuggestions = useAppStore((s) => s.addPendingSuggestions);

  // ── CV History / Archive state ────────────────────────────────────────────
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  /** Inject suggestions into global store and show toast */
  const injectSuggestions = useCallback(
    (suggestions: SuggestedChange[]) => {
      if (!suggestions || suggestions.length === 0) return;
      addPendingSuggestions(suggestions);
      setToastSuggestions(suggestions);
      
      const newP: ProposalCard[] = [];
      for (const s of suggestions) {
          const type = (s as any).type ? normalizeType((s as any).type) : inferProposalType(s);
          const d = (s as any).data || s;
          const title = d.name || d.language || d.role || d.title || d.degree || d.diploma ||
            (s as any).name || (s as any).category || "Suggestion";
          const desc = d.description || (d.items ? (d.items as string[]).join(", ") : "");
          newP.push({
            id: Math.random().toString(36).substring(2, 9),
            type, title, description: desc,
            category: d.category || (s as any).category,
            raw: s, status: "pending",
            emoji: (s as any).emoji || d.emoji || undefined,
            action: (s as any).action || "upsert",
          });
      }
      setInlineSuggestions(newP);
    },
    [addPendingSuggestions]
  );
  
  const handleAcceptInline = async (card: ProposalCard) => {
    // Optimistic UI
    setInlineSuggestions(prev => prev.filter(c => c.id !== card.id));
    try {
      const getRes = await fetch("http://localhost:8000/profile");
      if (!getRes.ok) throw new Error("fetch profile failed");
      const profile = await getRes.json();
      const updated = structuredClone(profile);
      mergeCardIntoProfile(card, updated);
      
      const putRes = await fetch("http://localhost:8000/profile", {
         method: "PUT",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify(updated)
      });
      if (!putRes.ok) throw new Error("PUT profile failed");
      
      useAppStore.getState().acceptSuggestion(card as any);
      toast.success(lang === "fr" ? "Profil mis à jour et sauvegardé !" : "Profile updated and saved!");
    } catch {
       toast.error(lang === "fr" ? "Erreur de mise à jour du profil." : "Error updating profile.");
       setInlineSuggestions(prev => [...prev, card]); // Rollback purely in UI
    }
  };

  const handleRejectInline = (card: ProposalCard) => {
    setInlineSuggestions(prev => prev.filter(c => c.id !== card.id));
    useAppStore.getState().rejectSuggestion(card as any);
  };

  // Load language from localStorage and listen for changes
  useEffect(() => {
    const savedLang = localStorage.getItem("app-language");
    if (savedLang === "en" || savedLang === "fr") {
      setLang(savedLang);
    }

    const handleLanguageChange = (e: CustomEvent<"fr" | "en">) => {
      setLang(e.detail);
    };

    window.addEventListener("language-change", handleLanguageChange as EventListener);
    return () => {
      window.removeEventListener("language-change", handleLanguageChange as EventListener);
    };
  }, []);

  // Pre-Purge on mount: silently clear any leftover docs from previous sessions
  useEffect(() => {
    const prePurge = async () => {
      try {
        await fetch("http://localhost:8000/documents", { method: "DELETE" });
      } catch {
        // Non-blocking — backend may be offline, continue anyway
      } finally {
        setPurging(false);
      }
    };
    prePurge();
  }, []);

  // ── Sourcing Bridge: Load pending job text from Job Hunter ─────────────────
  useEffect(() => {
    const pendingJob = sessionStorage.getItem("superapp_pending_job_text");
    if (pendingJob) {
      console.log("[CV Generator] Sourcing Bridge: Loading pending job text");
      setJobPosting(pendingJob);
      sessionStorage.removeItem("superapp_pending_job_text");
    }
  }, []);

  // ── Load a history snapshot and hydrate the page ──────────────────────────
  const handleLoadHistory = useCallback(async (id: string) => {
    try {
      const res = await fetch(`http://localhost:8000/cv-history/${id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const detail: CVHistoryDetail = await res.json();

      // 1. Restore job description text
      setJobPosting(detail.job_description_text || "");

      // 2. Rebuild the generationResponse shape the UI expects
      const ats = detail.gatekeeper_validation ?? {};
      const cvData = detail.cv_data ?? {};
      const rebuilt = {
        cv_data: cvData,
        verification: {
          verified: true,
          missing_evidence: [],
          suspicious_claims: [],
          evidence_score: 1,
        },
        missing_info: [],
        ats_validation: {
          score: detail.ats_score ?? ats.score ?? 0,
          passed: ats.passed ?? false,
          missing_keywords: ats.missing_keywords ?? [],
          formatting_issues: ats.formatting_issues ?? [],
          recommendations: ats.recommendations ?? [],
        },
        pdf_path: detail.pdf_path || undefined,
      };
      setGenerationResponse(rebuilt as GenerationResponse);

      // 3. Load HTML preview for the PDF path
      if (detail.pdf_path) {
        const match = detail.pdf_path.match(/cv_([\w_]+)/);
        if (match) {
          const cvId = match[1];
          try {
            const htmlRes = await fetch(`http://localhost:8000/cv/${cvId}/html`);
            if (htmlRes.ok) {
              setHtmlPreview(await htmlRes.text());
            }
          } catch {
            // non-blocking
          }
        }
      }

      // 4. Enter read-only archive mode
      setIsReadOnly(true);
      setActiveHistoryId(id);
      setIsHistoryOpen(false);
      setActiveTab("preview");
    } catch {
      alert(
        lang === "fr"
          ? "Impossible de charger cette entrée de l'historique."
          : "Failed to load this history entry."
      );
    }
  }, [lang]);

  /** Exit archive mode and reset to blank generation state */
  const handleExitReadOnly = useCallback(() => {
    setIsReadOnly(false);
    setActiveHistoryId(null);
    setJobPosting("");
    setGenerationResponse(null);
    setHtmlPreview("");
    setPdfContent("");
    setInlineSuggestions([]);
  }, []);

  const handleGenerate = async () => {
    if (!jobPosting.trim()) {
      alert(lang === "fr" ? "Veuillez saisir l'offre d'emploi" : "Please enter a job posting");
      return;
    }

    const clientId = crypto.randomUUID();
    resetAgentStatuses();
    setSseClientId(clientId);
    setApiError(null);
    setLoading(true);
    setGenerationResponse(null);

    try {
      const response = await fetch("http://localhost:8000/generate-cv", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          job_posting: jobPosting,
          user_context: userContext,
          client_id: clientId,
          library_document_ids: selectedLibraryDocs,
        }),
      });

      if (!response.ok) {
        const rawText = await response.text();
        let errorMsg = rawText || `HTTP ${response.status}`;
        try {
          const errBody = JSON.parse(rawText);
          const detail = errBody.detail;
          if (typeof detail === "object" && (detail as APIErrorDetail)?.message) {
            errorMsg = (detail as APIErrorDetail).message;
          } else if (typeof detail === "string") {
            errorMsg = detail;
          }
        } catch {
          // Raw text is already set as errorMsg
        }
        throw new Error(errorMsg);
      }

      const data: CVGenerationResponse = await response.json();

      // ── Handle active interrogation ──────────────────────────────────────
      if (data.status === "requires_input") {
        if (data.session_id && data.questions && data.questions.length > 0) {
          setSessionId(data.session_id);
          setPendingQuestions(data.questions);
          setShowInterrogatorModal(true);
        } else {
          throw new Error(lang === "fr"
            ? "Le serveur a demandé des clarifications mais n'a pas fourni de questions."
            : "The server requested clarifications but provided no questions."
          );
        }
        return; // stay loading=false below, modal takes over
      }

      // ── Happy path ───────────────────────────────────────────────────────
      if (data.status === "error") {
        throw new Error(lang === "fr" ? "Erreur de génération côté serveur." : "Server-side generation error.");
      }

      // Cast to the legacy shape the rest of the UI expects
      const legacyData = data as unknown as GenerationResponse;
      setGenerationResponse(legacyData);

      if (legacyData.pdf_path) {
        loadPdfContent(legacyData.pdf_path);
        loadHtmlPreview(legacyData.pdf_path);
      }

      // ── Inject any suggestions into the Profile store ──────────────────
      if (data.extracted_suggestions?.length) {
        injectSuggestions(data.extracted_suggestions);
      }

      // ── Propose tracker entry ─────────────────────────────────────────
      if (data.cv_history_id) {
        setTrackerProposal({
          cvHistoryId: data.cv_history_id,
          jobTitle: data.job_title || "",
          company: data.company || "",
          pdfPath: data.pdf_path || null,
        });
      }
    } catch (error: unknown) {
      setApiError((error as Error).message);
    } finally {
      setSseClientId(null);
      setLoading(false);
    }
  };

  // ── Resume generation after interrogation ──────────────────────────────────
  const handleAnswerSubmit = async (answers: UserAnswer[]) => {
    if (!sessionId) return;

    // 1. Immediately close modal & show the generation overlay
    setShowInterrogatorModal(false);
    setIsSubmittingAnswers(true);
    setLoading(true);

    // 2. Re-open SSE stream for Phase 2 agent events
    // Do NOT reset agent statuses — Phase 1 states (architect, auditor, 
    // interrogator = completed) must be preserved. Only writer + gatekeeper
    // will update via SSE during Phase 2.
    const clientId = crypto.randomUUID();
    setSseClientId(clientId);

    let isSessionExpired = false;

    try {
      const response = await fetch("http://localhost:8000/generate-cv/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, answers, client_id: clientId }),
      });

      // Hard expiry: backend has already deleted the session (404)
      if (response.status === 404) {
        isSessionExpired = true;
        const errorMsg = lang === "fr"
          ? "Votre session a expiré pour des raisons de sécurité. Vos réponses n'ont pas pu être envoyées. Veuillez relancer la génération du CV."
          : "Your session has expired for security reasons. Your answers could not be submitted. Please restart CV generation.";
        setResumeApiError(errorMsg);
        setShowInterrogatorModal(true); // keep modal open to show the error
        return;
      }

      if (!response.ok) {
        const err = await response.text();
        throw new Error(err);
      }

      const data: CVGenerationResponse = await response.json();

      if (data.status === "error") {
        throw new Error(lang === "fr" ? "Erreur de génération après réponses." : "Generation error after answers.");
      }

      const legacyData = data as unknown as GenerationResponse;
      setGenerationResponse(legacyData);

      if (legacyData.pdf_path) {
        loadPdfContent(legacyData.pdf_path);
        loadHtmlPreview(legacyData.pdf_path);
      }

      // ── Inject any suggestions into the Profile store ──────────────────
      if (data.extracted_suggestions?.length) {
        injectSuggestions(data.extracted_suggestions);
      }

      // ── Propose tracker entry ─────────────────────────────────────────
      if (data.cv_history_id) {
        setTrackerProposal({
          cvHistoryId: data.cv_history_id,
          jobTitle: data.job_title || "",
          company: data.company || "",
          pdfPath: data.pdf_path || null,
        });
      }
    } catch (error) {
      alert((lang === "fr" ? "Échec de la reprise de génération : " : "Failed to resume generation: ") + (error as Error).message);
    } finally {
      if (!isSessionExpired) {
        setSessionId(null);
        setSseClientId(null);
        setPendingQuestions([]);
      }
      setIsSubmittingAnswers(false);
      setLoading(false);
    }
  };

  const loadPdfContent = async (pdfPath: string) => {
    // Extract CV ID from path and load text content
    const match = pdfPath.match(/cv_([\w_]+)/);
    if (!match) return;

    const cvId = match[1];
    try {
      const response = await fetch(`http://localhost:8000/cv/${cvId}/text`);
      const data = await response.json();
      setPdfContent(data.content);
    } catch {
      // non-blocking
    }
  };

  const loadHtmlPreview = async (pdfPath: string) => {
    // Extract CV ID from path and load HTML content
    const match = pdfPath.match(/cv_([\w_]+)/);
    if (!match) return;

    const cvId = match[1];
    try {
      const response = await fetch(`http://localhost:8000/cv/${cvId}/html`);
      if (response.ok) {
        const htmlContent = await response.text();
        setHtmlPreview(htmlContent);
      }
    } catch {
      // non-blocking
    }
  };

  const downloadPDF = async () => {
    if (!generationResponse?.pdf_path) return;

    const match = generationResponse.pdf_path.match(/cv_([\w_]+)/);
    if (!match) return;

    const cvId = match[1];
    const response = await fetch(`http://localhost:8000/cv/${cvId}/pdf`);
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cv_${cvId}.pdf`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const downloadText = async () => {
    if (!generationResponse?.pdf_path) return;

    const match = generationResponse.pdf_path.match(/cv_([\w_]+)/);
    if (!match) return;

    const cvId = match[1];
    const response = await fetch(`http://localhost:8000/cv/${cvId}/text`);
    const data = await response.json();
    const blob = new Blob([data.content], { type: "text/plain" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cv_${cvId}.txt`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const getProgressColor = (score: number) => {
    if (score >= 80) return "text-green-400";
    if (score >= 60) return "text-yellow-400";
    return "text-red-400";
  };

  // Translation helpers
  const t = {
    title: lang === "fr" ? "Générateur de CV AI-Native" : "AI-Native CV Generator",
    additionalContext: lang === "fr" ? "Contexte supplémentaire" : "Additional Context",
    additionalContextPill: lang === "fr" ? "Optionnel" : "Optional",
    additionalContextPlaceholder: lang === "fr" ? "Ajoutez des informations supplémentaires sur votre expérience..." : "Add any additional information about your experience...",
    uploadDocuments: lang === "fr" ? "Documents de contexte" : "Context Documents",
    uploadDocumentsPill: "RAG",
    generatingCV: lang === "fr" ? "Génération du CV..." : "Generating CV...",
    analyzeAndGenerate: lang === "fr" ? "Analyser & Générer mon CV" : "Analyze & Generate my CV",
    pdfPreview: lang === "fr" ? "Aperçu PDF" : "PDF Preview",
    jsonPreview: lang === "fr" ? "Aperçu JSON" : "JSON Preview",
    robotView: lang === "fr" ? "Vue Robot (ATS)" : "Robot View (ATS)",
    summary: lang === "fr" ? "Résumé" : "Summary",
    experience: lang === "fr" ? "Expérience" : "Experience",
    skills: lang === "fr" ? "Compétences" : "Skills",
    atsCompatibility: lang === "fr" ? "Compatibilité ATS" : "ATS Compatibility",
    downloadPDF: lang === "fr" ? "Télécharger en PDF" : "Download as PDF",
    downloadText: lang === "fr" ? "Télécharger en version texte" : "Download as Text",
    previewEmpty: lang === "fr" ? "Remplissez l'offre d'emploi et cliquez sur \"Générer le CV\" pour voir l'aperçu ici..." : "Complete the job posting and click \"Generate CV\" to see the preview here...",
    auditorVerification: lang === "fr" ? "Vérification de l'auditeur" : "Auditor Verification",
    evidenceScore: lang === "fr" ? "Score de preuves" : "Evidence Score",
    verified: lang === "fr" ? "Vérifié" : "Verified",
    yes: lang === "fr" ? "Oui" : "Yes",
    no: lang === "fr" ? "Non" : "No",
    missingEvidence: lang === "fr" ? "Preuves manquantes" : "Missing Evidence",
    suspiciousClaims: lang === "fr" ? "Déclarations suspectes" : "Suspicious Claims",
    missingInfo: lang === "fr" ? "Informations manquantes" : "Missing Information",
    priority: lang === "fr" ? "Priorité" : "Priority",
    gatekeeper: lang === "fr" ? "Gatekeeper (Analyse ATS)" : "Gatekeeper (ATS Parsing)",
    score: lang === "fr" ? "Score" : "Score",
    passed: lang === "fr" ? "RÉUSSI" : "PASSED",
    failed: lang === "fr" ? "ÉCHOUÉ" : "FAILED",
    missingKeywords: lang === "fr" ? "Mots-clés manquants" : "Missing Keywords",
    formattingIssues: lang === "fr" ? "Problèmes de formatage" : "Formatting Issues",
    recommendations: lang === "fr" ? "Recommandations" : "Recommendations",
    education: lang === "fr" ? "Formation" : "Education",
    languages: lang === "fr" ? "Langues" : "Languages",
    projects: lang === "fr" ? "Projets" : "Projects",
    hobbies: lang === "fr" ? "Intérêts" : "Hobbies",
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <FileSearch className="w-6 h-6 text-purple-400" />
          {t.title}
        </h1>
        <div className="flex gap-2">
          {/* History Button */}
          <Button
            variant="ghost"
            onClick={() => setIsHistoryOpen(true)}
            className="text-white/70 hover:text-white hover:bg-white/10 border border-white/10 gap-2"
          >
            <History className="w-4 h-4 text-purple-400" />
            {lang === "fr" ? "Historique" : "History"}
          </Button>
        </div>
      </div>

      {/* ── Linear Stepper ── */}
      <div className="border-b border-white/10 mb-8 pb-4">
        <div className="flex items-center gap-4 w-full max-w-3xl">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full border border-purple-400 text-purple-400 flex items-center justify-center text-[10px] font-medium">1</div>
            <span className="text-sm font-medium text-white">{lang === "fr" ? "Remplir l'offre" : "Fill Job Posting"}</span>
          </div>
          <div className="flex-1 h-px bg-white/10" />
          <div className="flex items-center gap-2">
            <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-medium ${loading || generationResponse ? "border-purple-400 text-purple-400" : "border-white/30 text-gray-400"}`}>{loading || generationResponse ? "2" : "2"}</div>
            <span className={`text-sm ${loading || generationResponse ? "text-white" : "text-gray-400"}`}>{lang === "fr" ? "Génération" : "Generation"}</span>
          </div>
          <div className="flex-1 h-px bg-white/10" />
          <div className="flex items-center gap-2">
            <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-medium ${generationResponse ? "border-purple-400 text-purple-400" : "border-white/30 text-gray-400"}`}>3</div>
            <span className={`text-sm ${generationResponse ? "text-white" : "text-gray-400"}`}>{lang === "fr" ? "CV prêt" : "CV Ready"}</span>
          </div>
        </div>
      </div>

      {/* ── Read-Only Archive Banner ── */}
      {isReadOnly && (
        <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 mb-4 gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <ArchiveRestore className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-amber-300 font-semibold text-sm">
                {lang === "fr" ? "Archive en lecture seule" : "Archive — Read-Only"}
              </p>
              <p className="text-amber-400/70 text-xs truncate">
                {lang === "fr"
                  ? "Vous consultez un CV archivé. Les modifications sont désactivées."
                  : "You are viewing an archived CV. Editing is disabled."}
              </p>
            </div>
          </div>
          <Button
            onClick={handleExitReadOnly}
            className="flex-shrink-0 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-sm gap-2"
          >
            <X className="w-4 h-4" />
            {lang === "fr" ? "Quitter l'archive" : "Exit Archive"}
          </Button>
        </div>
      )}

      {/* ── API Error Alert ── */}
      {apiError && (
        <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 mb-4">
          <span className="text-red-400 text-lg flex-shrink-0">⚠</span>
          <p className="text-red-300 text-sm break-words whitespace-pre-wrap flex-1">{apiError}</p>
          <button onClick={() => setApiError(null)} className="text-red-400 hover:text-red-300 flex-shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Canvas */}
      <div className="grid grid-cols-2 gap-4">
        {/* Left Panel - Input */}
        <div className={`space-y-4 ${isReadOnly ? "pointer-events-none" : ""}`}>
          {/* Job Posting */}
          <JobInput value={jobPosting} onChange={setJobPosting} lang={lang} readOnly={isReadOnly} />

          {/* User Context (Optional) */}
          <details className="group">
            <summary className="flex cursor-pointer items-center justify-between bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl px-5 py-4 list-none transition-colors hover:bg-white/5">
              <div className="flex items-center gap-3">
                <FileEdit className="w-5 h-5 text-purple-400" />
                <span className="text-white font-medium">{t.additionalContext}</span>
                <span className="px-2 py-0.5 rounded-full border border-white/10 text-[10px] font-medium text-white/40">
                  {t.additionalContextPill}
                </span>
              </div>
              <ChevronDown className="w-5 h-5 text-white/40 transition-transform duration-300 group-open:rotate-180" />
            </summary>
            <div className="pt-3">
              <Card className="bg-black/40 backdrop-blur-xl border-white/10">
                <CardContent className="pt-4">
                  <div className="relative">
                    <Textarea
                      placeholder={t.additionalContextPlaceholder}
                      value={userContext}
                      onChange={(e) => setUserContext(e.target.value)}
                      readOnly={isReadOnly}
                      className={`bg-white/10 border-white/20 text-white placeholder-white/40 h-24 focus:border-purple-400 pb-8 resize-none ${isReadOnly ? "opacity-50 cursor-not-allowed" : ""}`}
                    />
                    <div className="absolute bottom-2 right-3 pointer-events-none">
                      <span className="text-[10px] text-white/30 bg-black/20 px-2 py-0.5 rounded-full">{userContext.length} {lang === "fr" ? "caractères" : "characters"}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </details>

          {/* Document Upload (RAG) */}
          {!isReadOnly && (
            <details className="group">
              <summary className="flex cursor-pointer items-center justify-between bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl px-5 py-4 list-none transition-colors hover:bg-white/5">
                <div className="flex items-center gap-3">
                  <Files className="w-5 h-5 text-purple-400" />
                  <span className="text-white font-medium">{t.uploadDocuments}</span>
                  <span className="px-2 py-0.5 rounded-full border border-white/10 text-[10px] font-medium text-white/40">
                    {t.uploadDocumentsPill}
                  </span>
                </div>
                <ChevronDown className="w-5 h-5 text-white/40 transition-transform duration-300 group-open:rotate-180" />
              </summary>
              <div className="pt-3">
                <Card className="bg-black/40 backdrop-blur-xl border-white/10">
                  <CardContent className="pt-4">
                    {purging ? (
                      <div className="flex items-center justify-center gap-2 py-4 text-white/40 text-sm">
                        <span className="animate-pulse">{lang === "fr" ? "Initialisation…" : "Initializing…"}</span>
                      </div>
                    ) : (
                      <DocumentManager
                        lang={lang}
                        ephemeral
                        onLibrarySelectionChange={(ids) => setSelectedLibraryDocs(ids)}
                      />
                    )}
                  </CardContent>
                </Card>
              </div>
            </details>
          )}

          {/* Generate Button */}
          <Button
            onClick={handleGenerate}
            disabled={loading || !jobPosting.trim() || isReadOnly}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-semibold py-4 rounded-lg transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-5 h-5 mr-2" />
            {loading ? t.generatingCV : t.analyzeAndGenerate}
          </Button>
        </div>

        {/* Right Panel - Preview */}
        <div className="space-y-4 h-[calc(100vh-14rem)] min-h-[600px]">
          <Card className="bg-black/40 backdrop-blur-xl flex flex-col h-full shadow-2xl relative overflow-hidden border border-white/10 rounded-xl">
            {/* Header Toolbar */}
            <div className="relative z-10 flex items-center justify-between border-b border-white/10 bg-black/20 px-5 py-3 shrink-0">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-white/40 text-[11px] font-bold uppercase tracking-widest mr-4">
                  <FileText className="w-3.5 h-3.5" />
                  {lang === "fr" ? "RÉSULTAT DE LA GÉNÉRATION" : "GENERATION RESULT"}
                </div>
                <div className="flex gap-1.5">
                  <Button
                    variant={activeTab === "preview" && generationResponse ? "secondary" : "ghost"}
                    onClick={() => setActiveTab("preview")}
                    disabled={!generationResponse}
                    className={`h-7 text-xs px-3 rounded-md transition-all ${activeTab === "preview" && generationResponse ? "bg-white/10 text-white shadow-sm" : "text-white/40 hover:text-white hover:bg-white/5"} ${!generationResponse ? "opacity-30 cursor-not-allowed" : ""}`}
                  >
                    {t.pdfPreview}
                  </Button>
                  <Button
                    variant={activeTab === "json" && generationResponse ? "secondary" : "ghost"}
                    onClick={() => setActiveTab("json")}
                    disabled={!generationResponse}
                    className={`h-7 text-xs px-3 rounded-md transition-all ${activeTab === "json" && generationResponse ? "bg-white/10 text-white shadow-sm" : "text-white/40 hover:text-white hover:bg-white/5"} ${!generationResponse ? "opacity-30 cursor-not-allowed" : ""}`}
                  >
                    {t.jsonPreview}
                  </Button>
                  <Button
                    variant={activeTab === "robot" && generationResponse ? "secondary" : "ghost"}
                    onClick={() => setActiveTab("robot")}
                    disabled={!generationResponse}
                    className={`h-7 text-xs px-3 rounded-md transition-all ${activeTab === "robot" && generationResponse ? "bg-white/10 text-white shadow-sm" : "text-white/40 hover:text-white hover:bg-white/5"} ${!generationResponse ? "opacity-30 cursor-not-allowed" : ""}`}
                  >
                    {t.robotView}
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {!generationResponse ? (
                  <>
                    <div className="flex items-center gap-2 text-xs text-white/40 font-medium tracking-wide">
                      <div className="w-1.5 h-1.5 rounded-full bg-white/20 animate-pulse" />
                      {lang === "fr" ? "En attente de génération" : "Awaiting generation"}
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled className="h-7 text-xs border-white/5 bg-white/5 text-white/20 px-3">
                        <Download className="w-3 h-3 mr-1.5" /> {lang === "fr" ? "Télécharger en PDF" : "Download as PDF"}
                      </Button>
                      <Button variant="outline" size="sm" disabled className="h-7 text-xs border-white/5 bg-white/5 text-white/20 px-3">
                        <Copy className="w-3 h-3 mr-1.5" /> {lang === "fr" ? "Télécharger en version texte" : "Download as Text"}
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 px-2.5 py-1 bg-[#1a1a1a] rounded-md text-[11px] font-semibold border border-white/10 shadow-inner">
                      <span className="text-white/40 text-[10px] uppercase tracking-wider">ATS</span>
                      <span className={getProgressColor(generationResponse.ats_validation.score)}>
                        {generationResponse.ats_validation.score}%
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={downloadPDF} variant="outline" size="sm" className="h-7 text-xs border-white/10 bg-white/5 text-white hover:bg-white/10 px-3 shadow-sm transition-all hover:border-white/20">
                        <Download className="w-3 h-3 mr-1.5" /> {lang === "fr" ? "Télécharger en PDF" : "Download as PDF"}
                      </Button>
                      <Button onClick={downloadText} variant="outline" size="sm" className="h-7 text-xs border-white/10 bg-white/5 text-white hover:bg-white/10 px-3 shadow-sm transition-all hover:border-white/20">
                        <Copy className="w-3 h-3 mr-1.5" /> {lang === "fr" ? "Télécharger en version texte" : "Download as Text"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Scrollable Content Area */}
            <div className="relative z-10 flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-white/10 hover:scrollbar-thumb-white/20 scrollbar-track-transparent">
              {!generationResponse ? (
                <div className="flex flex-col h-full min-h-[400px] w-full max-w-3xl mx-auto p-4 md:p-8 space-y-8 animate-pulse opacity-60">
                  {/* Skeleton Header */}
                  <div className="flex gap-6 items-center border-b border-white/5 pb-8">
                    <div className="w-24 h-24 rounded-full bg-white/5" />
                    <div className="space-y-4 flex-1">
                      <div className="h-8 bg-purple-400/10 rounded w-1/3" />
                      <div className="h-4 bg-white/5 rounded w-1/4" />
                      <div className="flex gap-3 mt-4">
                        <div className="h-3 bg-white/5 rounded w-20" />
                        <div className="h-3 bg-white/5 rounded w-24" />
                        <div className="h-3 bg-white/5 rounded w-32" />
                      </div>
                    </div>
                  </div>
                  
                  {/* Skeleton Body (2 columns) */}
                  <div className="grid grid-cols-3 gap-8 w-full">
                    {/* Left Column */}
                    <div className="col-span-2 space-y-8">
                      <div className="space-y-3">
                        <div className="h-5 bg-purple-400/5 rounded w-1/4 mb-4" />
                        <div className="h-3 bg-white/5 rounded w-full" />
                        <div className="h-3 bg-white/5 rounded w-11/12" />
                        <div className="h-3 bg-white/5 rounded w-4/5" />
                      </div>
                      
                      <div className="space-y-6">
                        <div className="h-5 bg-purple-400/5 rounded w-1/3 mb-4" />
                        
                        {/* Experience Item 1 */}
                        <div className="space-y-3">
                          <div className="flex justify-between">
                            <div className="h-4 bg-white/10 rounded w-1/3" />
                            <div className="h-3 bg-white/5 rounded w-20" />
                          </div>
                          <div className="h-3 bg-white/5 rounded w-full" />
                          <div className="h-3 bg-white/5 rounded w-full" />
                          <div className="h-3 bg-white/5 rounded w-5/6" />
                        </div>
                        
                        {/* Experience Item 2 */}
                        <div className="space-y-3">
                          <div className="flex justify-between">
                            <div className="h-4 bg-white/10 rounded w-1/4" />
                            <div className="h-3 bg-white/5 rounded w-20" />
                          </div>
                          <div className="h-3 bg-white/5 rounded w-11/12" />
                          <div className="h-3 bg-white/5 rounded w-4/5" />
                        </div>
                      </div>
                    </div>
                    
                    {/* Right Column */}
                    <div className="col-span-1 space-y-8">
                      <div className="space-y-4">
                        <div className="h-5 bg-purple-400/5 rounded w-1/2 mb-2" />
                        <div className="h-3 bg-white/5 rounded w-full" />
                        <div className="h-3 bg-white/5 rounded w-5/6" />
                        <div className="h-3 bg-white/5 rounded w-full" />
                        <div className="h-3 bg-white/5 rounded w-3/4" />
                        <div className="h-3 bg-white/5 rounded w-4/5" />
                      </div>
                      
                      <div className="space-y-4">
                        <div className="h-5 bg-purple-400/5 rounded w-2/3 mb-2" />
                        <div className="flex flex-wrap gap-2">
                          <div className="h-5 bg-white/5 rounded w-16" />
                          <div className="h-5 bg-white/5 rounded w-20" />
                          <div className="h-5 bg-white/5 rounded w-14" />
                          <div className="h-5 bg-white/5 rounded w-24" />
                          <div className="h-5 bg-white/5 rounded w-16" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="animate-in fade-in duration-500 min-h-full w-full max-w-4xl mx-auto flex flex-col pb-8">
                  {/* ── Sticky ATS Banner ── */}
                  {(() => {
                    const score = generationResponse.ats_validation.score;
                    let colorClass = "text-red-400 border-red-400";
                    let bgClass = "bg-red-950/40";
                    let progressClass = "bg-red-400";
                    let label = "Score insuffisant — relancer";
                    
                    if (score >= 75) {
                      colorClass = "text-green-400 border-green-400";
                      bgClass = "bg-green-950/40";
                      progressClass = "bg-green-400";
                      label = "Compatible ATS ✓";
                    } else if (score >= 50) {
                      colorClass = "text-orange-400 border-orange-400";
                      bgClass = "bg-orange-950/40";
                      progressClass = "bg-orange-400";
                      label = "Optimisation recommandée";
                    }

                    return (
                      <div className={`sticky -top-2 z-30 mb-6 flex flex-col px-5 py-4 rounded-xl border ${bgClass} ${colorClass} backdrop-blur-2xl shadow-xl transition-all`}>
                        <div className="flex items-center justify-between mb-3">
                          <span className="font-bold text-lg tracking-tight">{label}</span>
                          <span className="font-bold text-2xl">{score}/100</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden shadow-inner">
                          <div className={`h-full ${progressClass} transition-all duration-1000`} style={{ width: `${score}%` }} />
                        </div>
                      </div>
                    );
                  })()}

                  {activeTab === "preview" ? (
                  <div className="space-y-4">
                    {/* Real HTML Template Preview */}
                    <div className="bg-white rounded-lg overflow-hidden shadow-lg border border-white/20" style={{ height: "600px" }}>
                      {htmlPreview ? (
                        <iframe
                          srcDoc={htmlPreview}
                          className="w-full h-full border-0"
                          title="CV Preview"
                          sandbox="allow-same-origin"
                        />
                      ) : (
                        <div className="flex items-center justify-center h-full text-gray-500">
                          {lang === "fr" ? "Chargement de l'aperçu..." : "Loading preview..."}
                        </div>
                      )}
                    </div>

                    {/* ATS Score */}
                    <div className="space-y-2 mt-4 bg-white/5 p-4 rounded-xl border border-white/10">
                      <h3 className="text-white font-semibold">{t.atsCompatibility}</h3>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-3 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-1000 ${generationResponse.ats_validation.score >= 80
                              ? "bg-green-500"
                              : generationResponse.ats_validation.score >= 60
                                ? "bg-yellow-500"
                                : "bg-red-500"
                              }`}
                            style={{ width: `${generationResponse.ats_validation.score}%` }}
                          />
                        </div>
                        <span className={`text-xl font-bold align-middle ${getProgressColor(generationResponse.ats_validation.score)}`}>
                          {generationResponse.ats_validation.score}/100
                        </span>
                      </div>
                    </div>

                    {/* Download Buttons */}
                    <div className="flex gap-3 mt-4">
                      <Button
                        onClick={downloadPDF}
                        className="flex-1 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white shadow-lg border-0"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        {t.downloadPDF}
                      </Button>
                      <Button
                        onClick={downloadText}
                        className="flex-1 bg-white/10 hover:bg-white/20 text-white border border-white/10"
                      >
                        <FileText className="w-4 h-4 mr-2" />
                        {t.downloadText}
                      </Button>
                    </div>
                  </div>
                ) : activeTab === "json" ? (
                  <div className="space-y-4">
                    {/* Header with Title and USP */}
                    <div className="space-y-2 border-b border-white/10 pb-4">
                      <h2 className="text-2xl font-bold text-white mb-1">{generationResponse.cv_data.title}</h2>
                      <div className="text-purple-300 italic text-lg">
                        &quot;{generationResponse.cv_data.usp}&quot;
                        </div>
                      </div>

                      {/* CV Data Summary */}
                      <div className="space-y-2">
                        <h3 className="text-white font-semibold">{t.summary}</h3>
                        <p className="text-white/70 text-sm bg-white/5 p-3 rounded-lg">
                          {generationResponse.cv_data.summary}
                        </p>
                      </div>

                      {/* Experience */}
                      <div className="space-y-2">
                        <h3 className="text-white font-semibold">{t.experience}</h3>
                        <div className="space-y-2">
                          {generationResponse.cv_data.experiences.map((exp, idx) => (
                            <div key={idx} className="bg-white/5 p-3 rounded-lg">
                              <div className="text-purple-400 font-medium">
                                {exp.title} — {exp.company}
                              </div>
                              <div className="text-white/60 text-sm">{exp.date_range}</div>
                              <ul className="text-white/70 text-sm mt-2 list-disc list-inside">
                                {exp.description_bullets.map((point, pIdx) => (
                                  <li key={pIdx}>{point}</li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Education */}
                      {generationResponse.cv_data.education && generationResponse.cv_data.education.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-white font-semibold">{t.education}</h3>
                          <div className="space-y-2">
                            {generationResponse.cv_data.education.map((edu, idx) => (
                              <div key={idx} className="bg-white/5 p-3 rounded-lg flex justify-between items-start">
                                <div>
                                  <div className="text-purple-400 font-medium">{edu.degree}</div>
                                  <div className="text-white/80 text-sm">{edu.school}</div>
                                  {edu.description && <div className="text-white/60 text-xs mt-1">{edu.description}</div>}
                                </div>
                                <div className="text-white/60 text-sm">{edu.year}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Skills */}
                      <div className="space-y-2">
                        <h3 className="text-white font-semibold">{t.skills}</h3>
                        <div className="space-y-2">
                          {generationResponse.cv_data.skills.map((skillCategory, idx) => (
                            <div key={idx} className="bg-white/5 p-2 rounded">
                              <div className="text-purple-400 font-medium text-sm mb-1">{skillCategory.category}</div>
                              <div className="flex flex-wrap gap-1">
                                {skillCategory.items.map((item, itemIdx) => (
                                  <span key={itemIdx} className="px-2 py-0.5 bg-purple-500/20 text-purple-300 rounded text-xs">
                                    {item}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Languages */}
                      {generationResponse.cv_data.languages && generationResponse.cv_data.languages.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-white font-semibold">{t.languages}</h3>
                          <div className="grid grid-cols-2 gap-2">
                            {generationResponse.cv_data.languages.map((langItem, idx) => (
                              <div key={idx} className="bg-white/5 p-2 rounded text-sm flex justify-between">
                                <span className="text-white/80">{langItem.language}</span>
                                <span className="text-purple-400">{langItem.proficiency}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Projects */}
                      {generationResponse.cv_data.projects && generationResponse.cv_data.projects.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-white font-semibold">{t.projects}</h3>
                          <div className="space-y-2">
                            {generationResponse.cv_data.projects.map((proj, idx) => (
                              <div key={idx} className="bg-white/5 p-3 rounded-lg">
                                <div className="flex justify-between">
                                  <div className="text-purple-400 font-medium">{proj.name}</div>
                                  {proj.url && (
                                    <a href={proj.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs hover:underline">Link</a>
                                  )}
                                </div>
                                <div className="text-white/70 text-sm mt-1">{proj.description}</div>
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {proj.technologies.map((tech, tIdx) => (
                                    <span key={tIdx} className="text-xs text-white/40 bg-white/5 px-1 rounded">{tech}</span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Hobbies */}
                      {generationResponse.cv_data.hobbies && generationResponse.cv_data.hobbies.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-white font-semibold">{t.hobbies}</h3>
                          <div className="flex flex-wrap gap-2">
                            {generationResponse.cv_data.hobbies.map((hobby, idx) => (
                              <span key={idx} className="px-2 py-1 bg-blue-500/20 text-blue-300 rounded text-xs" title={hobby.description || ""}>
                                {hobby.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* ATS Score */}
                      <div className="space-y-2">
                        <h3 className="text-white font-semibold">{t.atsCompatibility}</h3>
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-4 bg-white/10 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${generationResponse.ats_validation.score >= 80
                                ? "bg-green-500"
                                : generationResponse.ats_validation.score >= 60
                                  ? "bg-yellow-500"
                                  : "bg-red-500"
                                }`}
                              style={{ width: `${generationResponse.ats_validation.score}%` }}
                            />
                          </div>
                          <span className={`text-xl font-bold ${getProgressColor(generationResponse.ats_validation.score)}`}>
                            {generationResponse.ats_validation.score}/100
                          </span>
                        </div>
                      </div>

                      {/* Download Buttons */}
                      <div className="flex gap-3 mt-4">
                        <Button
                          onClick={downloadPDF}
                          className="flex-1 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white shadow-lg border-0"
                        >
                          <Download className="w-4 h-4 mr-2" />
                          {t.downloadPDF}
                        </Button>
                        <Button
                          onClick={downloadText}
                          className="flex-1 bg-white/10 hover:bg-white/20 text-white border border-white/10"
                        >
                          <FileText className="w-4 h-4 mr-2" />
                          {t.downloadText}
                        </Button>
                      </div>
                </div>
              ) : (
                <div className="space-y-4 h-full">
                  <AtsMatrixView
                    gatekeeperValidation={(() => {
                      if (!generationResponse) return null;
                      // Prefer rich gatekeeper_validation from backend
                      if (generationResponse.gatekeeper_validation) {
                        return generationResponse.gatekeeper_validation;
                      }
                      // Fallback: build a minimal GatekeeperValidation from legacy ats_validation
                      const av = generationResponse.ats_validation;
                      const missingKw: KeywordMatch[] = (av.missing_keywords ?? []).map(
                        (kw: string): KeywordMatch => ({
                          keyword: kw,
                          category: "hard_skill",
                          is_found: false,
                        })
                      );
                      const readability: "high" | "medium" | "low" =
                        av.score >= 75 ? "high" : av.score >= 50 ? "medium" : "low";
                      const fallback: GatekeeperValidation = {
                        overall_score: av.score,
                        passed: av.passed ?? false,
                        missing_keywords: av.missing_keywords ?? [],
                        formatting_issues: av.formatting_issues ?? [],
                        recommendations: av.recommendations ?? [],
                        knock_out_checks: [],
                        keyword_matrix: missingKw,
                        ats_readability: readability,
                        feedback_summary: av.recommendations?.join(" ") ?? "",
                        raw_pdf_text: "",
                      };
                      return fallback;
                    })()}
                    lang={lang}
                    isArchive={isReadOnly}
                  />
                </div>
              )}

              {/* ── Feedback Loop Section ── */}
              {inlineSuggestions && inlineSuggestions.length > 0 && (
                <div className="mt-8 space-y-4">
                  <h3 className="text-white font-bold text-lg flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-400" />
                    {lang === "fr" ? "Optimisations de profil détectées" : "Detected Profile Optimizations"}
                  </h3>
                  <div className="space-y-3">
                    {inlineSuggestions.map((s, idx) => (
                      <ProposalCardUI 
                        key={idx} 
                        card={s} 
                        lang={lang} 
                        onAccept={() => handleAcceptInline(s)}
                        onReject={() => handleRejectInline(s)}
                      />
                    ))}
                  </div>
                </div>
              )}
              </div>
            )}
            </div>
          </Card>
        </div>
      </div>

      {/* ── Active Interrogation Modal ── */}
      {showInterrogatorModal && pendingQuestions.length > 0 && (
        <InterrogatorModal
          questions={pendingQuestions}
          lang={lang}
          onSubmit={handleAnswerSubmit}
          isSubmitting={isSubmittingAnswers}
          apiError={resumeApiError}
          onCloseAndReset={handleCloseAndReset}
        />
      )}

      {/* ── Full-Screen Generation Overlay ── */}
      {loading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-md transition-all">
          <div className="flex flex-col items-center gap-6 px-8 max-w-2xl w-full">
            <div className="animate-pulse text-purple-400">
              <FileSearch className="w-12 h-12" />
            </div>
            <h2 className="text-2xl font-bold text-white text-center">
              {lang === "fr"
                ? "Génération de votre CV IA en cours…"
                : "AI CV generation in progress…"}
            </h2>
            <p className="text-white/50 text-sm text-center">
              {lang === "fr"
                ? "Nos agents analysent l'offre et construisent votre CV optimisé."
                : "Our agents are analyzing the posting and building your optimized CV."}
            </p>
            <HorizontalAgentStepper lang={lang} />
          </div>
        </div>
      )}

      {/* ── Profile Suggestions Toast ── */}
      {toastSuggestions.length > 0 && (
        <CVSuggestionToast
          suggestions={toastSuggestions}
          lang={lang}
          onNavigate={() => router.push("/apps/profile")}
          onDismiss={() => setToastSuggestions([])}
        />
      )}

      {/* ── Tracker Proposal Toast ── */}
      {trackerProposal && (
        <TrackerProposalToast
          cvHistoryId={trackerProposal.cvHistoryId}
          jobTitle={trackerProposal.jobTitle}
          company={trackerProposal.company}
          pdfPath={trackerProposal.pdfPath}
          lang={lang}
          onDismiss={() => setTrackerProposal(null)}
        />
      )}

      {/* ── CV History Drawer ── */}
      <CVHistoryPanel
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onSelect={handleLoadHistory}
        lang={lang}
      />
    </div>
  );
}