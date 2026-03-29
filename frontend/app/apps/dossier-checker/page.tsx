'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  CheckCircle2,
  XCircle,
  Lightbulb,
  AlertTriangle,
  FileText,
  Loader2,
  ClipboardList,
  Send,
  FileCheck,
  ChevronDown,
  ChevronUp,
  Upload,
  Building2,
  Briefcase,
  ScanSearch,
  Paperclip,
  RotateCcw,
  Plus,
  X,
} from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { TooltipProvider, Tooltip } from '@/components/ui/Tooltip'
import { DocumentManager } from '@/components/DocumentManager'
import {
  type DossierCheckResponse,
  type CheckItem,
  getBlockingChecks,
  getPassedChecks,
  sortSuggestionsByImpact,
  computeDossierScore,
  IMPACT_BADGE_COLORS,
  CATEGORY_LABELS,
} from '@/lib/dossier-utils'

// ── Local Types ──────────────────────────────────────────────────────────────

interface LibraryDocument {
  id: string
  filename: string
  mime_type: string
  uploaded_at: string
}

const API = 'http://localhost:8000'

// ── Component ────────────────────────────────────────────────────────────────

export default function DossierChecker() {
  const [lang, setLang] = useState<'fr' | 'en'>('fr')

  // Form state
  const [jobPosting, setJobPosting] = useState('')
  const [cvText, setCvText] = useState('')
  const [coverLetterText, setCoverLetterText] = useState('')
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([])

  // Library docs
  const [libraryDocs, setLibraryDocs] = useState<LibraryDocument[]>([])
  const [libraryLoading, setLibraryLoading] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)

  // PDF upload state
  const [cvUploading, setCvUploading] = useState(false)
  const [coverLetterUploading, setCoverLetterUploading] = useState(false)
  const [jobPostingUploading, setJobPostingUploading] = useState(false)

  // Analysis state
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DossierCheckResponse | null>(null)

  // Document drawer state
  const [documentDrawerOpen, setDocumentDrawerOpen] = useState(false)

  // ── Language sync ────────────────────────────────────────────────────
  useEffect(() => {
    const saved = localStorage.getItem('app-language')
    if (saved === 'en' || saved === 'fr') setLang(saved)

    const handler = (e: CustomEvent<'fr' | 'en'>) => setLang(e.detail)
    window.addEventListener('language-change', handler as EventListener)
    return () => window.removeEventListener('language-change', handler as EventListener)
  }, [])

  // ── Fetch library documents ──────────────────────────────────────────
  const fetchLibrary = useCallback(async () => {
    setLibraryLoading(true)
    try {
      const res = await fetch(`${API}/profile/library`)
      if (res.ok) {
        const data = await res.json()
        setLibraryDocs(data.documents ?? [])
      }
    } catch {
      // silently fail — library is optional
    } finally {
      setLibraryLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLibrary()
  }, [fetchLibrary])

  // ── PDF upload helper ─────────────────────────────────────────────────
  const handlePdfUpload = async (
    file: File,
    setter: (text: string) => void,
    setUploading: (v: boolean) => void,
  ) => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(`${API}/utils/extract-pdf-text`, {
        method: 'POST',
        body: formData,
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => null)
        throw new Error(errData?.detail || `HTTP ${res.status}`)
      }
      const data = await res.json()
      if (data.text_content) {
        setter(data.text_content)
      }
    } catch (err: unknown) {
      setError(
        lang === 'fr'
          ? `Erreur d'extraction PDF : ${err instanceof Error ? err.message : 'Erreur inconnue'}`
          : `PDF extraction error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      )
    } finally {
      setUploading(false)
    }
  }

  // ── Toggle doc selection ─────────────────────────────────────────────
  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
    )
  }

  // ── Submit analysis ──────────────────────────────────────────────────
  const handleAnalyze = async () => {
    if (!jobPosting.trim() || !cvText.trim()) return
    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const res = await fetch(`${API}/dossier-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_posting: jobPosting,
          cv_text: cvText,
          cover_letter_text: coverLetterText || null,
          library_document_ids: selectedDocIds,
        }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => null)
        throw new Error(errData?.detail || `HTTP ${res.status}`)
      }

      const data: DossierCheckResponse = await res.json()
      setResult(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  // ── Accordion state ───────────────────────────────────────────────────
  const [openAccordions, setOpenAccordions] = useState<Set<string>>(new Set())
  const [passedCollapsed, setPassedCollapsed] = useState(true)

  const toggleAccordion = (key: string) =>
    setOpenAccordions((prev) => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })

  // ── Derived data ──────────────────────────────────────────────────────
  const canSubmit = jobPosting.trim().length > 0 && cvText.trim().length > 0

  const blockingChecks = useMemo(
    () => (result ? getBlockingChecks(result.mandatory_checks) : []),
    [result],
  )
  const passedChecks = useMemo(
    () => (result ? getPassedChecks(result.mandatory_checks) : []),
    [result],
  )
  const sortedSuggestions = useMemo(
    () => (result ? sortSuggestionsByImpact(result.optional_suggestions) : []),
    [result],
  )
  const score = useMemo(
    () => (result ? computeDossierScore(result.mandatory_checks, lang, blockingChecks.length > 0) : null),
    [result, lang, blockingChecks],
  )

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <TooltipProvider>
    <div className="min-h-screen p-4 md:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-purple-600 to-pink-600">
            <ScanSearch className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-white">
            {lang === 'fr' ? 'Dossier Checker' : 'Application Checker'}
          </h1>
        </div>
        <p className="text-white/60 text-sm md:text-base ml-14">
          {lang === 'fr'
            ? 'Analysez votre dossier de candidature complet par rapport à une offre d\'emploi.'
            : 'Analyze your complete application dossier against a job posting.'}
        </p>
      </div>

      {/* ─── Input Section ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Job Posting */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-white/80 flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-400" />
              {lang === 'fr' ? 'Annonce d\'emploi *' : 'Job Posting *'}
            </label>
            <label
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                jobPostingUploading
                  ? 'bg-white/5 text-white/30 cursor-wait'
                  : 'bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 border border-purple-500/20'
              }`}
            >
              {jobPostingUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {lang === 'fr' ? 'Importer PDF' : 'Upload PDF'}
              <input
                type="file"
                accept=".pdf"
                className="hidden"
                disabled={jobPostingUploading}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handlePdfUpload(f, setJobPosting, setJobPostingUploading)
                  e.target.value = ''
                }}
              />
            </label>
          </div>
          <textarea
            value={jobPosting}
            onChange={(e) => setJobPosting(e.target.value)}
            placeholder={
              lang === 'fr'
                ? 'Collez le texte de l\'annonce ici...'
                : 'Paste the job posting text here...'
            }
            rows={10}
            className="w-full rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 p-4 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition resize-y"
          />
        </div>

        {/* CV Text */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-white/80 flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-purple-400" />
              {lang === 'fr' ? 'Texte du CV *' : 'CV Text *'}
            </label>
            <label
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                cvUploading
                  ? 'bg-white/5 text-white/30 cursor-wait'
                  : 'bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 border border-purple-500/20'
              }`}
            >
              {cvUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {lang === 'fr' ? 'Importer PDF' : 'Upload PDF'}
              <input
                type="file"
                accept=".pdf"
                className="hidden"
                disabled={cvUploading}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handlePdfUpload(f, setCvText, setCvUploading)
                  e.target.value = ''
                }}
              />
            </label>
          </div>
          <textarea
            value={cvText}
            onChange={(e) => setCvText(e.target.value)}
            placeholder={
              lang === 'fr'
                ? 'Collez le contenu de votre CV ici ou importez un PDF...'
                : 'Paste your CV content here or upload a PDF...'
            }
            rows={10}
            className="w-full rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 p-4 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition resize-y"
          />
        </div>
      </div>

      {/* Cover Letter (optional) */}
      <div className="mb-6 space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-white/80 flex items-center gap-2">
            <FileText className="w-4 h-4 text-pink-400" />
            {lang === 'fr' ? 'Lettre de motivation (optionnel)' : 'Cover Letter (optional)'}
          </label>
          <label
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
              coverLetterUploading
                ? 'bg-white/5 text-white/30 cursor-wait'
                : 'bg-pink-500/10 text-pink-400 hover:bg-pink-500/20 border border-pink-500/20'
            }`}
          >
            {coverLetterUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {lang === 'fr' ? 'Importer PDF' : 'Upload PDF'}
            <input
              type="file"
              accept=".pdf"
              className="hidden"
              disabled={coverLetterUploading}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handlePdfUpload(f, setCoverLetterText, setCoverLetterUploading)
                e.target.value = ''
              }}
            />
          </label>
        </div>
        <textarea
          value={coverLetterText}
          onChange={(e) => setCoverLetterText(e.target.value)}
          placeholder={
            lang === 'fr'
              ? 'Collez votre lettre de motivation ici ou importez un PDF (optionnel)...'
              : 'Paste your cover letter here or upload a PDF (optional)...'
          }
          rows={5}
          className="w-full rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 p-4 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/50 focus:border-pink-500/50 transition resize-y"
        />
      </div>

      {/* Library Document Selector */}
      <div className="mb-8">
        <button
          onClick={() => setLibraryOpen(!libraryOpen)}
          className="flex items-center gap-2 text-sm font-semibold text-white/80 hover:text-white transition mb-2"
        >
          <FileText className="w-4 h-4 text-blue-400" />
          {lang === 'fr' ? 'Documents justificatifs (Bibliothèque)' : 'Supporting Documents (Library)'}
          <span className="text-xs text-white/40">
            ({selectedDocIds.length} {lang === 'fr' ? 'sélectionné(s)' : 'selected'})
          </span>
          {libraryOpen ? (
            <ChevronUp className="w-4 h-4 text-white/40" />
          ) : (
            <ChevronDown className="w-4 h-4 text-white/40" />
          )}
        </button>

        {libraryOpen && (
          <div className="rounded-xl bg-white/5 border border-white/10 p-4">
            {libraryLoading ? (
              <div className="flex items-center gap-2 text-white/40 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                {lang === 'fr' ? 'Chargement...' : 'Loading...'}
              </div>
            ) : libraryDocs.length === 0 ? (
              <p className="text-white/40 text-sm">
                {lang === 'fr'
                  ? 'Aucun document dans la bibliothèque. Uploadez des documents depuis l\'Architecte de Profil.'
                  : 'No documents in the library. Upload documents from the Profile Architect.'}
              </p>
            ) : (
              <div className="space-y-2">
                {libraryDocs.map((doc) => (
                  <label
                    key={doc.id}
                    className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition border ${
                      selectedDocIds.includes(doc.id)
                        ? 'bg-purple-500/10 border-purple-500/30'
                        : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.05]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedDocIds.includes(doc.id)}
                      onChange={() => toggleDoc(doc.id)}
                      className="rounded border-white/20 bg-white/10 text-purple-500 focus:ring-purple-500/50"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white truncate">{doc.filename}</p>
                      <p className="text-xs text-white/40">{doc.mime_type}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Analyze button */}
      <div className="flex items-center gap-4 mb-10">
        <button
          onClick={handleAnalyze}
          disabled={!canSubmit || loading}
          className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm transition-all duration-200 ${
            canSubmit && !loading
              ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:shadow-lg hover:shadow-purple-500/25 hover:scale-[1.02] active:scale-[0.98]'
              : 'bg-white/10 text-white/30 cursor-not-allowed'
          }`}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          {loading
            ? lang === 'fr'
              ? 'Analyse en cours...'
              : 'Analyzing...'
            : lang === 'fr'
              ? 'Analyser le dossier'
              : 'Analyze Dossier'}
        </button>

        {/* Disabled tracking button */}
        <Tooltip
          content={lang === 'fr' ? 'Fonctionnalité bientôt disponible' : 'Feature coming soon'}
          side="top"
        >
          <button
            disabled
            className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium bg-white/5 text-white/25 border border-white/10 cursor-not-allowed"
          >
            <ClipboardList className="w-4 h-4" />
            {lang === 'fr'
              ? 'Ajouter au suivi de candidature (Bientôt)'
              : 'Add to Application Tracker (Soon)'}
          </button>
        </Tooltip>
      </div>

      {/* ─── Error with Retry ───────────────────────────────────────── */}
      {error && (
        <div className="mb-8 p-5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex flex-col items-center gap-3 text-center">
          <AlertTriangle className="w-6 h-6" />
          <div>
            <p className="font-semibold text-base">{lang === 'fr' ? 'Erreur' : 'Error'}</p>
            <p className="mt-1 text-white/60">{error}</p>
          </div>
          <button
            onClick={() => { setError(null); handleAnalyze() }}
            className="mt-2 flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-sm font-medium transition"
          >
            <RotateCcw className="w-4 h-4" />
            {lang === 'fr' ? 'Réessayer' : 'Retry'}
          </button>
        </div>
      )}

      {/* ─── Skeleton Loader ──────────────────────────────────────── */}
      {loading && !result && (
        <div className="space-y-6 animate-pulse">
          <div className="h-24 rounded-xl bg-white/5 border border-white/10" />
          <div className="h-40 rounded-xl bg-white/5 border border-white/10" />
          <div className="h-28 rounded-xl bg-white/5 border border-white/10" />
        </div>
      )}

      {/* ─── Results Section (5-zone progressive layout) ──────────── */}
      {result && score && (
        <div className="space-y-6 animate-in fade-in duration-500">

          {/* ── ZONE A — Header + Score ───────────────────────────── */}
          <div className={`rounded-xl border ${score.borderColorClass} bg-gradient-to-r from-purple-500/10 to-pink-500/10 p-5`}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-4">
              {result.job_title && (
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-purple-400" />
                  <span className="text-base font-bold text-white">{result.job_title}</span>
                </div>
              )}
              {result.company && result.company !== 'Non mentionné' && (
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-pink-400" />
                  <span className="text-sm text-white/70">{result.company}</span>
                </div>
              )}
            </div>
            {/* Score bar */}
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${score.barColorClass} transition-all duration-700 ease-out`}
                    style={{ width: `${score.scorePercent}%` }}
                  />
                </div>
              </div>
              <span className={`text-lg font-bold tabular-nums ${score.colorClass}`}>
                {score.passedCount}/{score.totalCount}
              </span>
            </div>
            <p className={`mt-2 text-sm font-medium ${score.colorClass}`}>{score.label}</p>
          </div>

          {/* ── ZONE B — Blocking Checks (passed: false) ─────────── */}
          {blockingChecks.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-red-400 flex items-center gap-2">
                <XCircle className="w-5 h-5" />
                {blockingChecks.length} {lang === 'fr'
                  ? `point${blockingChecks.length > 1 ? 's' : ''} bloquant${blockingChecks.length > 1 ? 's' : ''}`
                  : `blocking issue${blockingChecks.length > 1 ? 's' : ''}`}
              </h2>
              {blockingChecks.map((check, i) => {
                const key = `block-${i}`
                const isOpen = openAccordions.has(key)
                return (
                  <div key={key} className="rounded-xl border border-red-500/40 bg-red-500/5 overflow-hidden">
                    <button
                      onClick={() => toggleAccordion(key)}
                      className="w-full flex items-center gap-3 p-6 text-left hover:bg-red-500/10 transition"
                    >
                      <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                      <span className="flex-1 text-sm font-semibold text-rose-400">{check.criterion}</span>
                      {isOpen
                        ? <ChevronUp className="w-4 h-4 text-white/40" />
                        : <ChevronDown className="w-4 h-4 text-white/40" />}
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-6 pt-0 pl-13 text-sm text-rose-200/60 leading-relaxed">
                        {check.details}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-green-500/10 border border-green-500/30 text-green-400 text-sm font-medium">
              <CheckCircle2 className="w-5 h-5" />
              {lang === 'fr'
                ? 'Tous les critères obligatoires sont satisfaits ✓'
                : 'All mandatory criteria are satisfied ✓'}
            </div>
          )}

          {/* ── ZONE D — Passed Checks (passed: true) ─────────────── */}
          {passedChecks.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-green-400 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" />
                {passedChecks.length} {lang === 'fr'
                  ? `critère${passedChecks.length > 1 ? 's' : ''} validé${passedChecks.length > 1 ? 's' : ''}`
                  : `validated criterion${passedChecks.length > 1 ? 's' : ''}`}
              </h2>

              {/* If > 3 passed checks, wrap in a global collapsible */}
              {passedChecks.length > 3 && (
                <button
                  onClick={() => setPassedCollapsed((v) => !v)}
                  className="flex items-center gap-2 text-sm text-white/50 hover:text-white/70 transition"
                >
                  {passedCollapsed
                    ? <ChevronDown className="w-4 h-4" />
                    : <ChevronUp className="w-4 h-4" />}
                  {passedCollapsed
                    ? (lang === 'fr' ? `Voir les ${passedChecks.length} critères validés` : `Show ${passedChecks.length} validated criteria`)
                    : (lang === 'fr' ? 'Masquer' : 'Hide')}
                </button>
              )}

              {(passedChecks.length <= 3 || !passedCollapsed) && (
                <div className="space-y-2">
                  {passedChecks.map((check, i) => {
                    const key = `pass-${i}`
                    const isOpen = openAccordions.has(key)
                    return (
                      <div key={key} className="rounded-xl border border-green-500/40 bg-green-500/5 overflow-hidden">
                        <button
                          onClick={() => toggleAccordion(key)}
                          className="w-full flex items-center gap-3 p-6 text-left hover:bg-green-500/10 transition"
                        >
                          <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                          <span className="flex-1 text-sm font-medium text-green-300">{check.criterion}</span>
                          {isOpen
                            ? <ChevronUp className="w-4 h-4 text-white/40" />
                            : <ChevronDown className="w-4 h-4 text-white/40" />}
                        </button>
                        {isOpen && (
                          <div className="px-6 pb-6 pt-0 pl-13 text-sm text-white/50 leading-relaxed">
                            {check.details}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── ZONE C — General Feedback ─────────────────────────── */}
          {result.general_feedback && (
            <div className="rounded-xl bg-violet-900/20 border border-violet-500/30 p-6">
              <h2 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
                <FileText className="w-5 h-5 text-purple-400" />
                {lang === 'fr' ? 'Avis Général' : 'General Feedback'}
              </h2>
              <p className="text-white/80 text-base leading-relaxed">{result.general_feedback}</p>
            </div>
          )}

          {/* ── ZONE E — Suggestions + Missing Documents ──────────── */}
          {(sortedSuggestions.length > 0 || result.missing_documents.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Suggestions */}
              {sortedSuggestions.length > 0 && (
                <div className="rounded-xl bg-white/5 border border-white/10 p-6">
                  <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                    <Lightbulb className="w-5 h-5 text-yellow-400" />
                    {lang === 'fr' ? 'Suggestions Optionnelles' : 'Optional Suggestions'}
                  </h2>
                  <div className="space-y-3">
                    {sortedSuggestions.map((s, i) => (
                      <div key={i} className="p-4 rounded-lg bg-white/[0.03] border border-white/10">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${IMPACT_BADGE_COLORS[s.impact]}`}>
                            {s.impact}
                          </span>
                          <span className="text-[10px] font-medium uppercase text-white/40 bg-white/5 px-2 py-0.5 rounded-full">
                            {CATEGORY_LABELS[s.category] || s.category}
                          </span>
                        </div>
                        <p className="text-sm text-white/70">{s.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing Documents */}
              {result.missing_documents.length > 0 && (
                <div className="rounded-xl bg-white/5 border border-white/10 p-6">
                  <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-orange-400" />
                    {lang === 'fr' ? 'Documents Manquants' : 'Missing Documents'}
                  </h2>
                  <ul className="space-y-2">
                    {result.missing_documents.map((doc, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <Paperclip className="w-4 h-4 text-orange-400 mt-0.5 flex-shrink-0" />
                        <span className="flex-1 text-sm text-orange-300/80">{doc}</span>
                        <button
                          onClick={() => setDocumentDrawerOpen(true)}
                          className="flex-shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 border border-purple-500/20 transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          {lang === 'fr' ? 'Ajouter' : 'Add'}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* ── Document Manager Drawer ──────────────────────────────────── */}
      <Dialog.Root open={documentDrawerOpen} onOpenChange={setDocumentDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[40] bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content
            className="fixed right-0 inset-y-0 z-[50] w-full max-w-sm flex flex-col
                     bg-gradient-to-b from-slate-900/98 to-slate-950/98 backdrop-blur-xl
                     border-l border-white/10 shadow-2xl
                     data-[state=open]:animate-in data-[state=closed]:animate-out
                     data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right
                     duration-300"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-white/10">
              <Dialog.Title className="text-lg font-bold text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-purple-400" />
                {lang === 'fr' ? 'Ajouter un document' : 'Add a Document'}
              </Dialog.Title>
              <Dialog.Close className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors">
                <X className="w-5 h-5" />
              </Dialog.Close>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5">
              <DocumentManager lang={lang} />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
    </TooltipProvider>
  )
}
