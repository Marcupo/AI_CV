"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FileText,
  Upload,
  Send,

  Download,
  AlertCircle,
  CheckCircle,
  Clock,
  MessageSquare,
  FileSearch,
  Eye,
  Trash2
} from "lucide-react";
import axios from "axios";

interface AgentLog {
  role: string;
  timestamp: number;
  message: string;
  status: string;
}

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
  logs: AgentLog[];
  generated_pdf_path?: string;
}

export default function Home() {
  const router = useRouter();
  const [jobPosting, setJobPosting] = useState("");
  const [userContext, setUserContext] = useState("");
  const [loading, setLoading] = useState(false);
  const [generationResponse, setGenerationResponse] = useState<GenerationResponse | null>(null);
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [documents, setDocuments] = useState<Array<{ id: string; filename: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<"preview" | "json" | "robot">("preview");
  const [pdfContent, setPdfContent] = useState<string>("");
  const [htmlPreview, setHtmlPreview] = useState<string>("");
  const [stats, setStats] = useState<any>(null);
  const [lang, setLang] = useState<"fr" | "en">("fr");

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

  // Load documents and stats on mount
  useEffect(() => {
    loadDocuments();
    loadStats();
  }, []);

  // Poll logs during generation
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (loading) {
      interval = setInterval(async () => {
        try {
          const response = await fetch("http://localhost:8000/logs");
          if (response.ok) {
            const data = await response.json();
            // Only update if we have logs
            if (data.logs && data.logs.length > 0) {
              setLogs(data.logs);
            }
          }
        } catch (error) {
          console.error("Failed to fetch logs:", error);
        }
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [loading]);

  const loadDocuments = async () => {
    try {
      const response = await fetch("http://localhost:8000/documents");
      const data = await response.json();
      setDocuments(data.documents || []);
    } catch (error) {
      console.error("Failed to load documents:", error);
    }
  };

  const loadStats = async () => {
    try {
      const response = await fetch("http://localhost:8000/stats");
      const data = await response.json();
      setStats(data);
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    const formData = new FormData();
    Array.from(files).forEach((file) => {
      formData.append("files", file);
    });

    try {
      const response = await fetch("http://localhost:8000/upload-documents", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        await loadDocuments();
        await loadStats();
      }
    } catch (error) {
      console.error("Upload failed:", error);
    } finally {
      setUploading(false);
    }
  };

  const deleteDocument = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmMsg = lang === "fr"
      ? "Êtes-vous sûr de vouloir supprimer ce document ?"
      : "Are you sure you want to delete this document?";
    if (!confirm(confirmMsg)) return;

    try {
      const response = await fetch(`http://localhost:8000/documents/${id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        await loadDocuments();
        await loadStats();
      } else {
        console.error("Failed to delete document");
        alert(lang === "fr" ? "Échec de la suppression du document" : "Failed to delete document");
      }
    } catch (error) {
      console.error("Error deleting document:", error);
      alert(lang === "fr" ? "Erreur lors de la suppression du document" : "Error deleting document");
    }
  };

  const handleGenerate = async () => {
    if (!jobPosting.trim()) {
      alert(lang === "fr" ? "Veuillez saisir l'offre d'emploi" : "Please enter a job posting");
      return;
    }

    setLoading(true);
    setGenerationResponse(null);
    setLogs([]);

    try {
      const response = await fetch("http://localhost:8000/generate-cv", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          job_posting: jobPosting,
          user_context: userContext,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }

      const data: GenerationResponse = await response.json();
      setGenerationResponse(data);
      setLogs(data.logs);

      // Load PDF content and HTML preview if available
      if (data.generated_pdf_path) {
        loadPdfContent(data.generated_pdf_path);
        loadHtmlPreview(data.generated_pdf_path);
      }
    } catch (error) {
      console.error("Generation failed:", error);
      alert((lang === "fr" ? "Échec de la génération du CV : " : "Failed to generate CV: ") + (error as Error).message);
    } finally {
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
    } catch (error) {
      console.error("Failed to load PDF content:", error);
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
      } else {
        console.error("Failed to load HTML preview");
      }
    } catch (error) {
      console.error("Failed to load HTML preview:", error);
    }
  };

  const downloadPDF = async () => {
    if (!generationResponse?.generated_pdf_path) return;

    const match = generationResponse.generated_pdf_path.match(/cv_([\w_]+)/);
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
    if (!generationResponse?.generated_pdf_path) return;

    const match = generationResponse.generated_pdf_path.match(/cv_([\w_]+)/);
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
    documents: lang === "fr" ? "Documents" : "Documents",
    service: lang === "fr" ? "Service" : "Service",
    storage: lang === "fr" ? "Stockage" : "Storage",
    status: lang === "fr" ? "Statut" : "Status",
    ready: lang === "fr" ? "Prêt" : "Ready",
    notReady: lang === "fr" ? "Non prêt" : "Not Ready",
    setupNeeded: lang === "fr" ? "Configuration requise" : "Setup Needed",
    jobPosting: lang === "fr" ? "Offre d'emploi" : "Job Posting",
    jobPostingPlaceholder: lang === "fr" ? "Collez l'offre d'emploi ici..." : "Paste the job posting here...",
    additionalContext: lang === "fr" ? "Contexte supplémentaire (Optionnel)" : "Additional Context (Optional)",
    additionalContextPlaceholder: lang === "fr" ? "Ajoutez des informations supplémentaires sur votre expérience..." : "Add any additional information about your experience...",
    uploadDocuments: lang === "fr" ? "Téléverser des documents (RAG)" : "Upload Documents (RAG)",
    uploading: lang === "fr" ? "Téléversement..." : "Uploading...",
    clickToUpload: lang === "fr" ? "Cliquez pour téléverser des documents" : "Click to upload documents",
    deleteDocument: lang === "fr" ? "Supprimer le document" : "Delete document",
    generatingCV: lang === "fr" ? "Génération du CV..." : "Generating CV...",
    generateCV: lang === "fr" ? "Générer le CV avec Penta-Agents" : "Generate CV with Penta-Agents",
    agentLogs: lang === "fr" ? "Logs des agents (Temps réel)" : "Agent Logs (Real-time)",
    agentLogsEmpty: lang === "fr" ? "Les logs des agents apparaîtront ici pendant la génération..." : "Agent logs will appear here during generation...",
    pdfPreview: lang === "fr" ? "Aperçu PDF" : "PDF Preview",
    jsonPreview: lang === "fr" ? "Aperçu JSON" : "JSON Preview",
    robotView: lang === "fr" ? "Vue Robot (ATS)" : "Robot View (ATS)",
    summary: lang === "fr" ? "Résumé" : "Summary",
    experience: lang === "fr" ? "Expérience" : "Experience",
    skills: lang === "fr" ? "Compétences" : "Skills",
    atsCompatibility: lang === "fr" ? "Compatibilité ATS" : "ATS Compatibility",
    downloadPDF: lang === "fr" ? "Télécharger PDF" : "Download PDF",
    downloadText: lang === "fr" ? "Télécharger Texte" : "Download Text",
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
    robotEmpty: lang === "fr" ? "Remplissez l'offre d'emploi et cliquez sur \"Générer le CV\" pour voir l'analyse robot ici..." : "Complete the job posting and click \"Generate CV\" to see the robot analysis here...",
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
          {/* Settings Button Removed */}
          {/* Home Button Removed */}
        </div>
      </div>

      {/* Stats Bar */}
      {stats && (
        <div className="mb-4 grid grid-cols-4 gap-2 text-sm">
          <div className="bg-black/30 backdrop-blur rounded-lg p-3 text-center">
            <div className="text-white/60">{t.documents}</div>
            <div className="text-xl font-bold text-purple-400">{stats.documents_count || 0}</div>
          </div>
          <div className="bg-black/30 backdrop-blur rounded-lg p-3 text-center">
            <div className="text-white/60">{t.service}</div>
            <div className={`text-xl font-bold ${stats.service_initialized ? 'text-green-400' : 'text-red-400'}`}>
              {stats.service_initialized ? t.ready : t.notReady}
            </div>
          </div>
          <div className="bg-black/30 backdrop-blur rounded-lg p-3 text-center">
            <div className="text-white/60">{t.storage}</div>
            <div className="text-xl font-bold text-blue-400">
              {stats.storage ? (stats.storage.size / 1024 / 1024).toFixed(1) + ' MB' : '0 MB'}
            </div>
          </div>
          <div className="bg-black/30 backdrop-blur rounded-lg p-3 text-center">
            <div className="text-white/60">{t.status}</div>
            <div className={`text-xl font-bold ${stats.service_initialized ? 'text-green-400' : 'text-yellow-400'}`}>
              {stats.service_initialized ? t.ready : t.setupNeeded}
            </div>
          </div>
        </div>
      )}

      {/* Main Canvas */}
      <div className="grid grid-cols-2 gap-4">
        {/* Left Panel - Input */}
        <div className="space-y-4">
          {/* Job Posting */}
          <Card className="bg-black/40 backdrop-blur-xl border-white/10">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-purple-400" />
                {t.jobPosting}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder={t.jobPostingPlaceholder}
                value={jobPosting}
                onChange={(e) => setJobPosting(e.target.value)}
                className="bg-white/10 border-white/20 text-white placeholder-white/40 h-48 focus:border-purple-400"
              />
            </CardContent>
          </Card>

          {/* User Context (Optional) */}
          <Card className="bg-black/40 backdrop-blur-xl border-white/10">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-purple-400" />
                {t.additionalContext}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder={t.additionalContextPlaceholder}
                value={userContext}
                onChange={(e) => setUserContext(e.target.value)}
                className="bg-white/10 border-white/20 text-white placeholder-white/40 h-24 focus:border-purple-400"
              />
            </CardContent>
          </Card>

          {/* Document Upload */}
          <Card className="bg-black/40 backdrop-blur-xl border-white/10">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-purple-400" />
                {t.uploadDocuments}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <input
                  type="file"
                  multiple
                  accept=".txt,.md,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="file-upload"
                />
                <label
                  htmlFor="file-upload"
                  className="flex items-center justify-center gap-2 p-4 border-2 border-dashed border-white/20 rounded-lg cursor-pointer hover:border-purple-400 transition-colors"
                >
                  <Upload className="w-5 h-5 text-purple-400" />
                  <span className="text-white/70">
                    {uploading ? t.uploading : t.clickToUpload}
                  </span>
                </label>

                {documents.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-white/60 text-sm">
                      {t.documents} ({documents.length})
                    </p>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {documents.map((doc) => (
                        <div key={doc.id} className="bg-white/5 rounded p-2 text-white/80 text-sm flex items-center justify-between gap-2 group">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <FileText className="w-3 h-3 text-purple-400 flex-shrink-0" />
                            <span className="truncate">{doc.filename}</span>
                          </div>
                          <button
                            onClick={(e) => deleteDocument(doc.id, e)}
                            className="text-white/20 hover:text-red-400 p-1 rounded transition-colors opacity-0 group-hover:opacity-100"
                            title={t.deleteDocument}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Generate Button */}
          <Button
            onClick={handleGenerate}
            disabled={loading || !jobPosting.trim() || !stats?.service_initialized}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-semibold py-4 rounded-lg transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-5 h-5 mr-2" />
            {loading ? t.generatingCV : t.generateCV}
          </Button>
        </div>

        {/* Right Panel - Preview */}
        <div className="space-y-4">
          {/* Agent Logs */}
          <Card className="bg-black/40 backdrop-blur-xl border-white/10">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Eye className="w-5 h-5 text-purple-400" />
                {t.agentLogs}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-64 overflow-y-auto space-y-2">
                {logs.length === 0 ? (
                  <div className="text-white/40 text-sm italic">
                    {t.agentLogsEmpty}
                  </div>
                ) : (
                  logs.map((log, index) => (
                    <div key={index} className="flex items-start gap-2 p-2 rounded bg-white/5">
                      <div className="flex-shrink-0 mt-1">
                        {log.status === "running" && <Clock className="w-3 h-3 text-yellow-400" />}
                        {log.status === "completed" && <CheckCircle className="w-3 h-3 text-green-400" />}
                        {log.status === "error" && <AlertCircle className="w-3 h-3 text-red-400" />}
                      </div>
                      <div className="flex-1">
                        <div className="text-purple-400 text-xs font-semibold uppercase">
                          {log.role}
                        </div>
                        <div className="text-white/80 text-sm">{log.message}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Preview/Robot Tabs */}
          <Card className="bg-black/40 backdrop-blur-xl border-white/10">
            <CardHeader>
              <div className="flex gap-2">
                <Button
                  variant={activeTab === "preview" ? "default" : "ghost"}
                  onClick={() => setActiveTab("preview")}
                  className={`flex-1 ${activeTab === "preview" ? "bg-purple-600" : "text-white/60"}`}
                >
                  {t.pdfPreview}
                </Button>
                <Button
                  variant={activeTab === "json" ? "default" : "ghost"}
                  onClick={() => setActiveTab("json")}
                  className={`flex-1 ${activeTab === "json" ? "bg-purple-600" : "text-white/60"}`}
                >
                  {t.jsonPreview}
                </Button>
                <Button
                  variant={activeTab === "robot" ? "default" : "ghost"}
                  onClick={() => setActiveTab("robot")}
                  className={`flex-1 ${activeTab === "robot" ? "bg-purple-600" : "text-white/60"}`}
                >
                  {t.robotView}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {activeTab === "preview" ? (
                <div className="space-y-4">
                  {generationResponse ? (
                    <>
                      {/* Real HTML Template Preview */}
                      <div className="bg-white rounded-lg overflow-hidden shadow-lg" style={{ height: "600px" }}>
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
                      <div className="space-y-2 mt-4">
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
                      <div className="flex gap-2">
                        <Button
                          onClick={downloadPDF}
                          className="flex-1 bg-green-600 hover:bg-green-700"
                        >
                          <Download className="w-4 h-4 mr-2" />
                          {t.downloadPDF}
                        </Button>
                        <Button
                          onClick={downloadText}
                          className="flex-1 bg-blue-600 hover:bg-blue-700"
                        >
                          <FileText className="w-4 h-4 mr-2" />
                          {t.downloadText}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="text-white/40 text-sm italic text-center py-8">
                      {t.previewEmpty}
                    </div>
                  )}
                </div>
              ) : activeTab === "json" ? (
                <div className="space-y-4">
                  {generationResponse ? (
                    <>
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
                      <div className="flex gap-2">
                        <Button
                          onClick={downloadPDF}
                          className="flex-1 bg-green-600 hover:bg-green-700"
                        >
                          <Download className="w-4 h-4 mr-2" />
                          {t.downloadPDF}
                        </Button>
                        <Button
                          onClick={downloadText}
                          className="flex-1 bg-blue-600 hover:bg-blue-700"
                        >
                          <FileText className="w-4 h-4 mr-2" />
                          {t.downloadText}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="text-white/40 text-sm italic text-center py-8">
                      {t.previewEmpty}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {generationResponse ? (
                    <>
                      {/* Verification Results */}
                      <div className="space-y-2">
                        <h3 className="text-white font-semibold">{t.auditorVerification}</h3>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div className="bg-white/5 p-2 rounded">
                            <div className="text-white/60">{t.evidenceScore}</div>
                            <div className={`text-xl font-bold ${getProgressColor(generationResponse.verification.evidence_score * 100)}`}>
                              {(generationResponse.verification.evidence_score * 100).toFixed(0)}%
                            </div>
                          </div>
                          <div className="bg-white/5 p-2 rounded">
                            <div className="text-white/60">{t.verified}</div>
                            <div className={`text-xl font-bold ${generationResponse.verification.verified ? 'text-green-400' : 'text-red-400'}`}>
                              {generationResponse.verification.verified ? t.yes : t.no}
                            </div>
                          </div>
                        </div>

                        {generationResponse.verification.missing_evidence.length > 0 && (
                          <div className="bg-red-500/20 border border-red-500/30 rounded-lg p-3">
                            <h4 className="text-red-300 font-semibold mb-2">{t.missingEvidence}</h4>
                            <ul className="text-white/80 text-sm space-y-1 list-disc list-inside">
                              {generationResponse.verification.missing_evidence.map((evidence, idx) => (
                                <li key={idx}>{evidence}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {generationResponse.verification.suspicious_claims.length > 0 && (
                          <div className="bg-yellow-500/20 border border-yellow-500/30 rounded-lg p-3">
                            <h4 className="text-yellow-300 font-semibold mb-2">{t.suspiciousClaims}</h4>
                            <ul className="text-white/80 text-sm space-y-1 list-disc list-inside">
                              {generationResponse.verification.suspicious_claims.map((claim, idx) => (
                                <li key={idx}>{claim}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Missing Information */}
                      {generationResponse.missing_info.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-white font-semibold">{t.missingInfo}</h3>
                          {generationResponse.missing_info.map((info, idx) => (
                            <div key={idx} className="bg-white/5 p-3 rounded-lg">
                              <div className="flex justify-between items-center mb-2">
                                <span className="text-purple-400 font-medium">{info.category}</span>
                                <span className="text-white/60 text-xs">{t.priority}: {info.priority}</span>
                              </div>
                              <p className="text-white/80 text-sm mb-2">{info.description}</p>
                              <div className="space-y-1">
                                {info.suggested_questions.map((q, qIdx) => (
                                  <div key={qIdx} className="text-white/60 text-xs italic">
                                    &quot; {q} &quot;
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Gatekeeper Results */}
                      <div className="space-y-2">
                        <h3 className="text-white font-semibold">{t.gatekeeper}</h3>
                        <div className="bg-white/5 p-3 rounded-lg">
                          <div className="flex justify-between items-center mb-2">
                            <span className="text-white/60">{t.score}</span>
                            <span className={`text-xl font-bold ${getProgressColor(generationResponse.ats_validation.score)}`}>
                              {generationResponse.ats_validation.score}/100
                            </span>
                          </div>
                          <div className={`text-sm mb-3 ${generationResponse.ats_validation.passed
                            ? 'text-green-400'
                            : 'text-red-400'
                            }`}>
                            {generationResponse.ats_validation.passed ? `✓ ${t.passed}` : `✗ ${t.failed}`}
                          </div>

                          {generationResponse.ats_validation.missing_keywords.length > 0 && (
                            <div className="mb-3">
                              <h4 className="text-red-300 text-sm font-semibold mb-1">{t.missingKeywords}</h4>
                              <div className="flex flex-wrap gap-1">
                                {generationResponse.ats_validation.missing_keywords.map((kw, idx) => (
                                  <span key={idx} className="px-2 py-0.5 bg-red-500/20 text-red-300 rounded text-xs">
                                    {kw}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {generationResponse.ats_validation.formatting_issues.length > 0 && (
                            <div className="mb-3">
                              <h4 className="text-yellow-300 text-sm font-semibold mb-1">{t.formattingIssues}</h4>
                              <ul className="text-white/80 text-sm space-y-1 list-disc list-inside">
                                {generationResponse.ats_validation.formatting_issues.map((issue, idx) => (
                                  <li key={idx}>{issue}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {generationResponse.ats_validation.recommendations.length > 0 && (
                            <div>
                              <h4 className="text-green-300 text-sm font-semibold mb-1">{t.recommendations}</h4>
                              <ul className="text-white/80 text-sm space-y-1 list-disc list-inside">
                                {generationResponse.ats_validation.recommendations.map((rec, idx) => (
                                  <li key={idx}>{rec}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="text-white/40 text-sm italic text-center py-8">
                      {t.robotEmpty}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}