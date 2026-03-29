'use client'

import { useRouter } from 'next/navigation'
import * as Dialog from '@radix-ui/react-dialog'
import {
  X, Briefcase, Building2, MapPin, Globe,
  ExternalLink, Loader2, FileText, Sparkles,
} from 'lucide-react'
import type { JobListing, JobDetail } from '@/lib/api/jobHunter'

/* ── Props ──────────────────────────────────────────────────────────────────── */

interface Props {
  job: JobListing | null
  detail: JobDetail | null
  isLoading: boolean
  onClose: () => void
  lang: 'fr' | 'en'
}

/* ── Translations ───────────────────────────────────────────────────────────── */

const T = {
  fr: {
    loading: 'Extraction de l\'annonce en cours…',
    loadingSub: 'Contournement des protections anti-bots, cela peut prendre 10-15 secondes.',
    fetchError: 'Impossible de charger le détail. Consultez l\'offre directement :',
    readFull: 'Lire l\'offre complète sur',
    openOriginal: 'Ouvrir original',
    generateCv: 'Générer un CV pour cette offre',
  },
  en: {
    loading: 'Extracting job posting…',
    loadingSub: 'Bypassing anti-bot protections, this may take 10-15 seconds.',
    fetchError: 'Unable to load details. View the posting directly:',
    readFull: 'Read full posting on',
    openOriginal: 'Open original',
    generateCv: 'Generate CV for this job',
  },
} as const

/* ── Skeleton Loader ────────────────────────────────────────────────────────── */

function DetailSkeleton({ lang }: { lang: 'fr' | 'en' }) {
  const t = T[lang]
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-5">
      {/* Animated icon */}
      <div className="relative">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-600/20 to-teal-600/20 border border-emerald-500/20 flex items-center justify-center">
          <FileText className="w-7 h-7 text-emerald-400/60" />
        </div>
        <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 border border-emerald-500/30 flex items-center justify-center">
          <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
        </div>
      </div>

      {/* Status text */}
      <div className="text-center space-y-1.5">
        <p className="text-white/70 text-sm font-medium">{t.loading}</p>
        <p className="text-white/30 text-xs max-w-[280px]">{t.loadingSub}</p>
      </div>

      {/* Skeleton blocks */}
      <div className="w-full max-w-md space-y-3 mt-4">
        <div className="h-4 bg-white/[0.06] rounded-lg animate-pulse" />
        <div className="h-4 bg-white/[0.04] rounded-lg animate-pulse w-[85%]" />
        <div className="h-4 bg-white/[0.06] rounded-lg animate-pulse w-[92%]" />
        <div className="h-4 bg-white/[0.04] rounded-lg animate-pulse w-[78%]" />
        <div className="h-4 bg-white/[0.06] rounded-lg animate-pulse w-[88%]" />
        <div className="h-20 bg-white/[0.03] rounded-xl animate-pulse mt-4" />
        <div className="h-4 bg-white/[0.04] rounded-lg animate-pulse w-[65%]" />
        <div className="h-4 bg-white/[0.06] rounded-lg animate-pulse w-[90%]" />
      </div>
    </div>
  )
}

/* ── Component ──────────────────────────────────────────────────────────────── */

export default function JobDetailsSheet({
  job,
  detail,
  isLoading,
  onClose,
  lang,
}: Props) {
  const router = useRouter()
  const t = T[lang]

  const handleGenerateCv = () => {
    if (detail?.full_text) {
      sessionStorage.setItem('superapp_pending_job_text', detail.full_text)
      router.push('/apps/cv-generator')
    }
  }

  return (
    <Dialog.Root open={!!job} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content
          className="fixed right-0 inset-y-0 z-50 w-full max-w-2xl flex flex-col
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
                <Briefcase className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <Dialog.Title className="text-lg font-bold text-white truncate">
                  {job?.title}
                </Dialog.Title>
              </div>
              <div className="flex items-center gap-4 text-white/50 text-sm">
                {job?.company && (
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    {job.company}
                  </span>
                )}
                {job?.location && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {job.location}
                  </span>
                )}
              </div>
            </div>
            <Dialog.Close asChild>
              <button className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0">
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* ── Content ─────────────────────────────────────────────── */}
          <div className="flex-1 overflow-y-auto p-5">
            {isLoading ? (
              <DetailSkeleton lang={lang} />
            ) : detail?.error ? (
              /* Proxy failed → offer direct link */
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-6 text-center">
                <Globe className="w-10 h-10 text-amber-400/60 mx-auto mb-4" />
                <p className="text-white/60 text-sm mb-4">{t.fetchError}</p>
                <a
                  href={detail.url || job?.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-sm font-semibold rounded-xl transition-all shadow-lg shadow-emerald-600/20"
                >
                  <ExternalLink className="w-4 h-4" />
                  {t.readFull} {job?.source || 'Web'}
                </a>
              </div>
            ) : detail?.full_text ? (
              <div className="space-y-4">
                {/* Source badge + external link */}
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400/80 text-[11px] font-semibold uppercase tracking-wider border border-emerald-500/15">
                    {detail.source || job?.source}
                  </span>
                  <a
                    href={detail.url || job?.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-white/30 hover:text-emerald-400 transition-colors flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {t.openOriginal}
                  </a>
                </div>

                {/* Full text */}
                <div className="bg-white/[0.03] border border-white/5 rounded-xl p-5">
                  <pre className="text-white/70 text-sm leading-relaxed whitespace-pre-wrap font-sans">
                    {detail.full_text}
                  </pre>
                </div>
              </div>
            ) : null}
          </div>

          {/* ── Footer ──────────────────────────────────────────────── */}
          <div className="p-4 border-t border-white/10 space-y-2">
            {/* Generate CV button — only when full_text is loaded */}
            {detail?.full_text && !isLoading && (
              <button
                id="job-generate-cv"
                onClick={handleGenerateCv}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-pink-500 hover:from-purple-500 hover:to-pink-400 transition-all shadow-lg shadow-purple-600/20 hover:shadow-purple-500/30"
              >
                <Sparkles className="w-4 h-4" />
                {t.generateCv}
              </button>
            )}

            {/* External link */}
            <a
              href={job?.url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/15 hover:border-emerald-500/25 transition-all"
            >
              <ExternalLink className="w-4 h-4" />
              {t.readFull} {job?.source || 'Web'}
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
