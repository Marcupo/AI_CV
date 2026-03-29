'use client'

import { useState, useEffect, useCallback } from 'react'
import { useAppStore } from '@/stores/useAppStore'
import { Briefcase, Loader2, Database, Play, CheckCircle2, Star, Check, Trash2 } from 'lucide-react'
import { useMemo } from 'react'

import { computeJobRelevance } from '@/lib/job-relevance'

import {
  fetchJobs,
  fetchJobDetails,
  fetchScraperStatus,
  fetchJobStats,
  triggerScrape,
  clearJobCache,
} from '@/lib/api/jobHunter'
import type { JobListing, JobDetail, ScraperStatus, JobStats } from '@/lib/api/jobHunter'

import JobSearchHeader from '@/components/job-hunter/JobSearchHeader'
import JobCard from '@/components/job-hunter/JobCard'
import JobDetailsSheet from '@/components/job-hunter/JobDetailsSheet'

/* ── Constants ──────────────────────────────────────────────────────────────── */

const PAGE_SIZE = 50

/* ── Translations ───────────────────────────────────────────────────────────── */

const T = {
  fr: {
    title: 'Chasseur d\'Emploi',
    subtitle: 'Recherche d\'offres depuis votre base locale',
    noResults: 'Aucune offre trouvée. Lancez le scraper pour alimenter la base.',
    loadMore: 'Charger plus',
    loadingMore: 'Chargement…',
  },
  en: {
    title: 'Job Hunter',
    subtitle: 'Search jobs from your local database',
    noResults: 'No jobs found. Run the scraper to populate the database.',
    loadMore: 'Load More',
    loadingMore: 'Loading…',
  },
} as const

/* ── Component ──────────────────────────────────────────────────────────────── */

export default function JobHunter() {
  // ── Zustand store — default search from Career Compass ──
  const preferences = useAppStore((s) => s.preferences)
  const updatePreferences = useAppStore((s) => s.updatePreferences)
  const defaultQuery = preferences?.targetPositions?.join(', ') || ''
  const defaultLocation = preferences?.targetLocations?.join(', ') || ''

  // ── Language ──
  const [lang, setLang] = useState<'fr' | 'en'>('fr')

  useEffect(() => {
    console.log("[Job Hunter] compass.targetPositions au montage:", preferences?.targetPositions);
    const saved = localStorage.getItem('app-language')
    if (saved === 'en' || saved === 'fr') setLang(saved)
    const handler = (e: Event) => setLang((e as CustomEvent).detail)
    window.addEventListener('language-change', handler)
    return () => window.removeEventListener('language-change', handler)
  }, [])

  // ── Scraper health & Stats ──
  const [scraperStatus, setScraperStatus] = useState<ScraperStatus | null>(null)
  const [jobStats, setJobStats] = useState<JobStats | null>(null)
  const [isScraping, setIsScraping] = useState(false)
  const [scrapeSuccess, setScrapeSuccess] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteSuccess, setDeleteSuccess] = useState(false)

  const loadHealthAndStats = useCallback(async () => {
    try {
      const [st, stats] = await Promise.all([
        fetchScraperStatus().catch(() => null),
        fetchJobStats().catch(() => null)
      ])
      setScraperStatus(st)
      if (stats) setJobStats(stats)
    } catch {}
  }, [])

  useEffect(() => {
    loadHealthAndStats()
  }, [loadHealthAndStats])

  const handleTriggerScrape = async () => {
    setIsScraping(true)
    setScrapeSuccess(false)
    try {
      await triggerScrape()
      setScrapeSuccess(true)
      setTimeout(() => setScrapeSuccess(false), 3000)
    } catch (err) {
      console.error(err)
    } finally {
      setIsScraping(false)
    }
  }

  const handleClearCache = async () => {
    setIsDeleting(true)
    setDeleteSuccess(false)
    try {
      await clearJobCache()
      setJobs([])
      setTotal(0)
      await loadHealthAndStats()
      setDeleteSuccess(true)
      setTimeout(() => setDeleteSuccess(false), 3000)
    } catch (err) {
      console.error(err)
    } finally {
      setIsDeleting(false)
    }
  }

  // ── Search state ──
  const [query, setQuery] = useState(defaultQuery)
  const [location, setLocation] = useState(defaultLocation)
  const [jobs, setJobs] = useState<JobListing[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [sortBy, setSortBy] = useState<'relevance' | 'recent'>('relevance')

  // ── Profile Toast logic ──
  const hasDiverged = query.trim() !== defaultQuery.trim() || location.trim() !== defaultLocation.trim()
  const showProfileToast = hasSearched && hasDiverged && (query.trim() !== '' || location.trim() !== '')
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false)

  const handleUpdateProfile = async () => {
    setIsUpdatingProfile(true)
    try {
      const positions = query ? query.split(',').map(s => s.trim()).filter(Boolean) : []
      const locations = location ? location.split(',').map(s => s.trim()).filter(Boolean) : []
      const newPrefs = { targetPositions: positions, targetLocations: locations }
      
      // Update local store immediately
      updatePreferences(newPrefs)
      
      // Persist to backend
      await fetch('/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: { ...preferences, ...newPrefs } })
      })
    } catch (err) {
      console.error(err)
    } finally {
      setIsUpdatingProfile(false)
    }
  }

  // ── Detail sheet ──
  const [selectedJob, setSelectedJob] = useState<JobListing | null>(null)
  const [detail, setDetail] = useState<JobDetail | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)

  // Sync defaults when store hydrates
  useEffect(() => {
    if (defaultQuery && !query) setQuery(defaultQuery)
    if (defaultLocation && !location) setLocation(defaultLocation)
  }, [defaultQuery, defaultLocation]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Search ──
  const doSearch = useCallback(
    async (q?: string, loc?: string) => {
      const searchQuery = q ?? query
      const searchLoc = loc ?? location
      setIsLoading(true)
      setHasSearched(true)
      setOffset(0)
      try {
        const data = await fetchJobs(searchQuery, searchLoc, PAGE_SIZE, 0)
        setJobs(data.results)
        setTotal(data.total)
      } catch {
        setJobs([])
        setTotal(0)
      } finally {
        setIsLoading(false)
      }
    },
    [query, location],
  )

  // ── Load More ──
  const loadMore = useCallback(async () => {
    const nextOffset = offset + PAGE_SIZE
    setIsLoadingMore(true)
    try {
      const data = await fetchJobs(query, location, PAGE_SIZE, nextOffset)
      setJobs((prev) => [...prev, ...data.results])
      setTotal(data.total)
      setOffset(nextOffset)
    } catch {
      // silently fail — existing results stay
    } finally {
      setIsLoadingMore(false)
    }
  }, [offset, query, location])

  const hasMore = jobs.length < total

  // Auto-search on mount if defaults exist
  useEffect(() => {
    if (defaultQuery || defaultLocation) {
      doSearch(defaultQuery, defaultLocation)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Detail click ──
  const handleCardClick = useCallback(async (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId) || null
    setSelectedJob(job)
    setDetail(null)
    setIsLoadingDetail(true)
    try {
      const d = await fetchJobDetails(jobId)
      setDetail(d)
    } catch {
      setDetail({ error: 'proxy_failed', url: job?.url })
    } finally {
      setIsLoadingDetail(false)
    }
  }, [jobs])

  const t = T[lang]

  const processedJobs = useMemo(() => {
    const hasProfile = preferences?.targetPositions && preferences.targetPositions.length > 0;
    
    // Calculate intermediate scores
    const list = jobs.map(j => ({
      ...j,
      relevanceScore: hasProfile ? computeJobRelevance(j, preferences) : undefined
    }));

    // Sort accordingly
    if (sortBy === 'relevance' && hasProfile) {
      list.sort((a, b) => {
        const scoreDiff = (b.relevanceScore || 0) - (a.relevanceScore || 0);
        if (scoreDiff !== 0) return scoreDiff;
        return new Date(b.published_at || 0).getTime() - new Date(a.published_at || 0).getTime();
      });
    } else {
      list.sort((a, b) => new Date(b.published_at || 0).getTime() - new Date(a.published_at || 0).getTime());
    }
    
    return list;
  }, [jobs, preferences, sortBy]);

  return (
    <div className="min-h-screen p-6 md:p-8 max-w-7xl mx-auto">
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Briefcase className="w-5 h-5 text-white" />
          </div>
          {t.title}
        </h1>
        <p className="text-white/40 text-sm ml-[52px]">{t.subtitle}</p>
      </div>

      {/* ── Stats Dashboard ─────────────────────────────────────── */}
      <div className="mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20">
              <Database className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-white font-bold text-lg leading-tight">
                {jobStats ? (
                  lang === 'fr' ? `${jobStats.total} offres en cache` : `${jobStats.total} cached jobs`
                ) : (
                  <span className="text-white/30 text-sm">Chargement...</span>
                )}
              </p>
              <p className="text-white/50 text-xs mt-0.5">
                {lang === 'fr' ? 'Sources actives : ' : 'Active sources : '}
                <span className="text-emerald-400/80 font-medium">
                  {jobStats && jobStats.sources.length > 0 ? jobStats.sources.join(', ') : 'JobRoom'}
                </span>
              </p>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {deleteSuccess && (
            <span className="text-red-400 text-sm flex items-center gap-1.5 animate-in fade-in zoom-in">
              <CheckCircle2 className="w-4 h-4" />
              Cache vidé
            </span>
          )}
          {scrapeSuccess && (
            <span className="text-emerald-400 text-sm flex items-center gap-1.5 animate-in fade-in zoom-in">
              <CheckCircle2 className="w-4 h-4" />
              Scraping lancé
            </span>
          )}
          <button
            onClick={handleClearCache}
            disabled={isDeleting || deleteSuccess}
            className="flex items-center gap-2 px-4 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 hover:border-red-500/40 text-red-500 hover:text-red-400 text-sm font-medium rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Vider le Cache (Dev)
          </button>
          <button
            onClick={handleTriggerScrape}
            disabled={isScraping || scrapeSuccess}
            className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-white/80 hover:text-white text-sm font-medium rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isScraping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white/80" />}
            🛠 Lancer le Scraper (Dev)
          </button>
        </div>
      </div>

      {/* ── Search Bar ──────────────────────────────────────────── */}
      <JobSearchHeader
        query={query}
        location={location}
        onQueryChange={setQuery}
        onLocationChange={setLocation}
        onSearch={() => doSearch()}
        total={total}
        hasSearched={hasSearched}
        isLoading={isLoading}
        scraperStatus={scraperStatus}
        lang={lang}
      />

      {/* ── Toast Profile & Filtres Bandeau ─────────────────────── */}
      <div className="mb-8 space-y-3">
        {showProfileToast && (
          <div className="flex items-center justify-between bg-purple-500/10 border border-purple-500/20 rounded-xl p-3 animate-in slide-in-from-top-2 fade-in">
            <div className="flex items-center gap-3">
              <Star className="w-5 h-5 text-purple-400 fill-purple-400/20" />
              <p className="text-sm text-purple-200">
                {lang === 'fr' 
                  ? "Vos critères de recherche diffèrent de votre profil (Career Compass)." 
                  : "Your search criteria differ from your profile (Career Compass)."}
              </p>
            </div>
            <button
              onClick={handleUpdateProfile}
              disabled={isUpdatingProfile}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 text-sm font-medium rounded-lg transition-colors border border-purple-500/30"
            >
              {isUpdatingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {lang === 'fr' ? "🌟 Ajouter ces critères à mon profil" : "🌟 Add these criteria"}
            </button>
          </div>
        )}

        {/* Read-only Filters Bandeau */}
        <div className="bg-white/5 border border-white/5 rounded-xl px-4 py-2 flex items-center justify-between text-xs text-white/50">
          <div className="flex items-center gap-4 hidden sm:flex">
            <span>
              {preferences?.salaryPeriod === 'hourly' 
                ? (lang === 'fr' ? `Taux horaire min: ${preferences?.salaryMin || 0} CHF` : `Min hourly rate: ${preferences?.salaryMin || 0} CHF`)
                : (lang === 'fr' ? `Salaire cible min: ${preferences?.salaryMin || 0} CHF` : `Min target salary: ${preferences?.salaryMin || 0} CHF`)}
            </span>
            <span className="w-1 h-1 rounded-full bg-white/20" />
            <span>
              {lang === 'fr' ? 'Type de contrat: ' : 'Contract type: '}
              {[
                preferences?.contractTypes?.cdi === 'wanted' ? 'CDI' : null,
                preferences?.contractTypes?.cdd === 'wanted' ? 'CDD' : null,
                preferences?.contractTypes?.freelance === 'wanted' ? 'Freelance' : null
              ].filter(Boolean).join(', ') || 'Tous'}
            </span>
          </div>
          <span className="px-2 py-1 bg-white/[0.03] border border-white/5 rounded-md text-white/30 truncate">
            {lang === 'fr' ? '(Filtres avancés en cours d\'intégration)' : '(Advanced filters work in progress)'}
          </span>
        </div>
      </div>

      {/* ── Job Cards Grid ──────────────────────────────────────── */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
        </div>
      ) : jobs.length === 0 && hasSearched ? (
        <div className="text-center py-20">
          <Briefcase className="w-12 h-12 text-white/10 mx-auto mb-4" />
          <p className="text-white/30 text-sm">{t.noResults}</p>
        </div>
      ) : (
        <>
          {total > 0 && (
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-white/80 font-semibold">{total} {lang === 'fr' ? 'offres trouvées' : 'jobs found'}</h2>
              {preferences?.targetPositions && preferences.targetPositions.length > 0 && (
                <div className="flex bg-white/5 p-1 rounded-lg border border-white/10">
                  <button
                    onClick={() => setSortBy('relevance')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${sortBy === 'relevance' ? 'bg-emerald-600/30 border border-emerald-500/50 text-emerald-300 shadow-sm' : 'text-white/50 hover:text-white hover:bg-white/10'}`}
                  >
                    {lang === 'fr' ? 'Pertinence' : 'Relevance'}
                  </button>
                  <button
                    onClick={() => setSortBy('recent')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${sortBy === 'recent' ? 'bg-emerald-600/30 border border-emerald-500/50 text-emerald-300 shadow-sm' : 'text-white/50 hover:text-white hover:bg-white/10'}`}
                  >
                    {lang === 'fr' ? 'Récent' : 'Recent'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {processedJobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                relevanceScore={job.relevanceScore}
                onClick={() => handleCardClick(job.id)}
                lang={lang}
              />
            ))}
          </div>

          {/* ── Load More ─────────────────────────────────────────── */}
          {hasMore && (
            <div className="flex justify-center mt-8">
              <button
                id="job-load-more"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="flex items-center gap-2 px-8 py-3 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-white/60 hover:text-white text-sm font-medium rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t.loadingMore}
                  </>
                ) : (
                  <>
                    {t.loadMore}
                    <span className="text-white/30 text-xs">
                      ({jobs.length}/{total})
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}

      {/* ── Detail Sheet ──────────────────────────────────────────── */}
      <JobDetailsSheet
        job={selectedJob}
        detail={detail}
        isLoading={isLoadingDetail}
        onClose={() => setSelectedJob(null)}
        lang={lang}
      />
    </div>
  )
}