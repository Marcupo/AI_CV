'use client'

import { MapPin, Building2, Calendar } from 'lucide-react'
import type { JobListing } from '@/lib/api/jobHunter'

/* ── Helpers ────────────────────────────────────────────────────────────────── */

function relativeDate(iso: string | null, lang: 'fr' | 'en'): string {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000)
  if (days === 0) return lang === 'fr' ? "Aujourd'hui" : 'Today'
  if (days === 1) return lang === 'fr' ? 'Hier' : 'Yesterday'
  if (days < 7) return lang === 'fr' ? `Il y a ${days}j` : `${days}d ago`
  if (days < 30)
    return lang === 'fr'
      ? `Il y a ${Math.floor(days / 7)} sem.`
      : `${Math.floor(days / 7)}w ago`
  return d.toLocaleDateString(lang === 'fr' ? 'fr-CH' : 'en-US', {
    day: '2-digit',
    month: 'short',
  })
}

/* ── Props ──────────────────────────────────────────────────────────────────── */

interface Props {
  job: JobListing
  onClick: () => void
  lang: 'fr' | 'en'
  relevanceScore?: number
}

/* ── Component ──────────────────────────────────────────────────────────────── */

export default function JobCard({ job, onClick, lang, relevanceScore }: Props) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col text-left bg-black/30 backdrop-blur-xl border border-white/8 hover:border-emerald-500/30 rounded-2xl p-5 transition-all duration-300 hover:bg-black/50 hover:shadow-xl hover:shadow-emerald-500/5 hover:scale-[1.01]"
    >
      {/* Relevance Badge */}
      {relevanceScore !== undefined && relevanceScore >= 40 && (
        <div className="mb-3">
          {relevanceScore >= 70 ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><path d="m9 11 3 3L22 4"></path></svg>
              {lang === 'fr' ? 'Correspondance forte' : 'Strong Match'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {lang === 'fr' ? 'Correspondance partielle' : 'Partial Match'}
            </span>
          )}
        </div>
      )}

      {/* Title */}
      <h3 className="text-white font-semibold text-sm leading-tight mb-2 line-clamp-2 group-hover:text-emerald-300 transition-colors">
        {job.title}
      </h3>

      {/* Company */}
      {job.company && (
        <div className="flex items-center gap-1.5 text-white/50 text-xs mb-3">
          <Building2 className="w-3 h-3 flex-shrink-0" />
          <span className="truncate">{job.company}</span>
        </div>
      )}

      {/* Bottom row: location + date + source */}
      <div className="flex items-center justify-between gap-2 mt-auto">
        <div className="flex items-center gap-3 min-w-0">
          {job.location && (
            <span className="flex items-center gap-1 text-[11px] text-cyan-400/70">
              <MapPin className="w-3 h-3 flex-shrink-0" />
              <span className="truncate max-w-[120px]">{job.location}</span>
            </span>
          )}
          {job.published_at && (
            <span className="flex items-center gap-1 text-[11px] text-white/25">
              <Calendar className="w-3 h-3 flex-shrink-0" />
              {relativeDate(job.published_at, lang)}
            </span>
          )}
        </div>
        <span className="flex-shrink-0 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400/60 text-[10px] font-semibold uppercase tracking-wider border border-emerald-500/10">
          {job.source}
        </span>
      </div>
    </button>
  )
}
