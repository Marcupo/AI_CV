'use client'

import {
  Search, MapPin, Loader2, RefreshCw,
} from 'lucide-react'
import type { ScraperStatus } from '@/lib/api/jobHunter'

/* ── Helpers ────────────────────────────────────────────────────────────────── */

function scraperDotColor(s: ScraperStatus | null): string {
  if (!s) return 'bg-white/20'
  if (s.status === 'error') return 'bg-red-500'
  if (s.status === 'warning' || s.jobs_added === 0) return 'bg-amber-500'
  return 'bg-emerald-500'
}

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

function scraperTooltip(s: ScraperStatus | null, lang: 'fr' | 'en'): string {
  if (!s)
    return lang === 'fr'
      ? 'Aucun scraping enregistré'
      : 'No scraper runs recorded'
  const date = relativeDate(s.run_date, lang)
  if (s.status === 'error')
    return lang === 'fr'
      ? `Erreur lors du dernier scraping (${date})`
      : `Last scrape failed (${date})`
  if (s.status === 'warning' || s.jobs_added === 0)
    return lang === 'fr'
      ? `Aucune nouvelle offre ajoutée (${date})`
      : `No new jobs added (${date})`
  return lang === 'fr'
    ? `${s.jobs_added} offre(s) ajoutée(s) (${date})`
    : `${s.jobs_added} job(s) added (${date})`
}

/* ── Props ──────────────────────────────────────────────────────────────────── */

interface Props {
  query: string
  location: string
  onQueryChange: (v: string) => void
  onLocationChange: (v: string) => void
  onSearch: () => void
  total: number
  hasSearched: boolean
  isLoading: boolean
  scraperStatus: ScraperStatus | null
  lang: 'fr' | 'en'
}

/* ── Translations ───────────────────────────────────────────────────────────── */

const T = {
  fr: {
    searchPlaceholder: 'Ex: Développeur Python, Data Engineer…',
    locationPlaceholder: 'Ex: Genève, Zurich, Remote…',
    search: 'Rechercher',
    results: 'résultats',
  },
  en: {
    searchPlaceholder: 'e.g. Python Developer, Data Engineer…',
    locationPlaceholder: 'e.g. Geneva, Zurich, Remote…',
    search: 'Search',
    results: 'results',
  },
} as const

/* ── Component ──────────────────────────────────────────────────────────────── */

export default function JobSearchHeader({
  query,
  location,
  onQueryChange,
  onLocationChange,
  onSearch,
  total,
  hasSearched,
  isLoading,
  scraperStatus,
  lang,
}: Props) {
  const t = T[lang]

  return (
    <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl p-4 mb-8 shadow-xl shadow-black/20">
      <div className="flex flex-col md:flex-row gap-3">
        {/* Query */}
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
          <input
            id="job-search-query"
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            placeholder={t.searchPlaceholder}
            className="w-full bg-white/5 border border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/30 outline-none transition-all"
          />
        </div>

        {/* Location */}
        <div className="flex-1 md:max-w-xs relative">
          <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
          <input
            id="job-search-location"
            type="text"
            value={location}
            onChange={(e) => onLocationChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            placeholder={t.locationPlaceholder}
            className="w-full bg-white/5 border border-white/10 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/30 outline-none transition-all"
          />
        </div>

        {/* Submit */}
        <button
          id="job-search-submit"
          onClick={onSearch}
          disabled={isLoading}
          className="flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-sm font-semibold rounded-xl transition-all shadow-lg shadow-emerald-600/20 hover:shadow-emerald-500/30 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Search className="w-4 h-4" />
          )}
          {t.search}
        </button>
      </div>

      {/* Result count + health dot */}
      {hasSearched && !isLoading && (
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/5">
          <div className="flex items-center gap-2">
            <p className="text-xs text-white/30">
              <span className="text-emerald-400 font-bold">{total}</span>{' '}
              {t.results}
            </p>
            {/* Scraper health dot */}
            <div className="relative group">
              <span
                className={`inline-block w-2.5 h-2.5 rounded-full ${scraperDotColor(scraperStatus)} shadow-sm transition-colors`}
                style={{
                  animation:
                    scraperStatus?.status === 'error'
                      ? 'pulse 2s ease-in-out infinite'
                      : undefined,
                }}
              />
              <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-white/10 text-[11px] text-white/70 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity shadow-xl z-50">
                {scraperTooltip(scraperStatus, lang)}
              </div>
            </div>
          </div>
          <button
            onClick={onSearch}
            className="text-xs text-white/30 hover:text-white/60 flex items-center gap-1 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  )
}
