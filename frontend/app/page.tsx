"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { FileText, Search, Eye, Layout, User, MessageSquare, ClipboardList, ScanSearch, Clock, Target, Building2, CheckCircle2, ChevronRight, Loader2, CircleDashed } from "lucide-react";

// App data with all accessibility info
const apps = [
  {
    id: "profile-architect",
    href: "/apps/profile",
    icon: User,
    nameEn: "Profile Architect",
    nameFr: "Architecte de Profil",
    descEn: "Build your professional profile",
    descFr: "Construisez votre profil professionnel",
    subDescEn: "Manage your personal data",
    subDescFr: "Gérez vos données personnelles",
  },
  {
    id: "cv-generator",
    href: "/apps/cv-generator",
    icon: FileText,
    nameEn: "CV Generator",
    nameFr: "Générateur de CV",
    descEn: "Generate ATS-optimized CVs",
    descFr: "Générez des CV optimisés pour les ATS",
    subDescEn: "Integration with local data",
    subDescFr: "Intégration avec les données locales",
  },
  {
    id: "job-hunter",
    href: "/apps/job-hunter",
    icon: Search,
    nameEn: "Job Hunter",
    nameFr: "Chasseur d'Emploi",
    descEn: "Job searching",
    descFr: "Recherche d'offres d'emploi",
    subDescEn: "Browse jobs and apply",
    subDescFr: "Parcourez les offres et postulez",
  },
  {
    id: "application-tracker",
    href: "/apps/job-hunter/tracker",
    icon: ClipboardList,
    nameEn: "Application Tracker",
    nameFr: "Suivi des Candidatures",
    descEn: "Track your job applications",
    descFr: "Suivez vos candidatures",
    subDescEn: "Manage your applications and statuses",
    subDescFr: "Gérez vos candidatures et statuts",
  },
  {
    id: "template-studio",
    href: "/apps/templates",
    icon: Layout,
    nameEn: "Template Studio",
    nameFr: "Studio de Modèles",
    descEn: "Predefined templates",
    descFr: "Modèles prédéfinis",
    subDescEn: "Choose from multiple templates",
    subDescFr: "Choisissez parmi plusieurs modèles",
    isUnderConstruction: true,
  },
  {
    id: "dossier-checker",
    href: "/apps/dossier-checker",
    icon: ScanSearch,
    nameEn: "Dossier Checker",
    nameFr: "Vérificateur de Dossier",
    descEn: "Check your application dossier",
    descFr: "Vérifiez votre dossier de candidature",
    subDescEn: "Analyze CV, cover letter & documents",
    subDescFr: "Analysez votre CV, lettre & documents",
  },
  {
    id: "interview-coach",
    href: "/apps/interview-coach",
    icon: MessageSquare,
    nameEn: "Interview Coach",
    nameFr: "Coach d'Entretien",
    descEn: "Interview preparation",
    descFr: "Préparation aux entretiens",
    subDescEn: "Simulate and practice interviews",
    subDescFr: "Simulez et pratiquez vos entretiens",
    isUnderConstruction: true,
  },
];

// Widgets Components
function LastCvWidget({ lang }: { lang: "fr" | "en" }) {
  const [cv, setCv] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://localhost:8000/cv-history?limit=1")
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => {
        if (data && data.length > 0) setCv(data[0]);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[160px] bg-white/5 border border-white/10 rounded-2xl p-6">
        <Loader2 className="w-8 h-8 animate-spin text-purple-400" />
      </div>
    );
  }

  if (!cv) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[160px] bg-white/5 hover:bg-white/10 transition-colors border border-white/10 rounded-2xl p-6 text-center group cursor-pointer">
        <FileText className="w-10 h-10 text-white/20 mb-3 group-hover:text-purple-400/50 transition-colors" />
        <p className="text-white/60 text-sm font-medium">
          {lang === "fr" ? "Aucun CV généré pour le moment" : "No CV generated yet"}
        </p>
      </div>
    );
  }

  const score = cv.ats_score || 0;
  const scoreColor = score >= 75 ? "text-green-400" : score >= 50 ? "text-orange-400" : "text-red-400";
  const bgScoreColor = score >= 75 ? "bg-green-400/10 border-green-400/20" : score >= 50 ? "bg-orange-400/10 border-orange-400/20" : "bg-red-400/10 border-red-400/20";
  const formattedDate = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(cv.generated_at));

  return (
    <div className="relative overflow-hidden flex flex-col h-full bg-white/5 hover:bg-white/10 transition-all border border-white/10 hover:border-purple-500/30 rounded-2xl p-5 cursor-pointer group">
      <div className="flex justify-between items-start mb-4">
        <h3 className="text-sm font-bold text-white/50 uppercase tracking-wider flex items-center gap-2">
          <Clock className="w-4 h-4" />
          {lang === "fr" ? "Dernier CV généré" : "Last generated CV"}
        </h3>
        {cv.ats_score !== null && (
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${bgScoreColor}`}>
            <Target className={`w-3.5 h-3.5 ${scoreColor}`} />
            <span className={`text-xs font-bold ${scoreColor}`}>ATS {score}%</span>
          </div>
        )}
      </div>

      <div className="flex-1">
        <h4 className="text-lg font-bold text-white group-hover:text-purple-300 transition-colors line-clamp-1 mb-1">
          {cv.job_title}
        </h4>
        <div className="flex items-center gap-2 text-white/60 text-sm">
          <Building2 className="w-4 h-4" />
          <span className="line-clamp-1">{cv.company || (lang === "fr" ? "Non spécifié" : "Not specified")}</span>
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-white/10 flex justify-between items-center text-xs text-white/40">
        <span>{formattedDate}</span>
        <span className="flex items-center text-purple-400 group-hover:translate-x-1 transition-transform">
          {lang === "fr" ? "Voir les détails" : "View details"} <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
        </span>
      </div>
    </div>
  );
}

function ProfileCompletenessWidget({ lang }: { lang: "fr" | "en" }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://localhost:8000/profile/completeness")
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => {
        setData(d);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[160px] bg-white/5 border border-white/10 rounded-2xl p-6">
        <Loader2 className="w-8 h-8 animate-spin text-pink-400" />
      </div>
    );
  }

  if (!data) return null;

  const score = data.score || 0;
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;
  
  const scoreColor = score >= 80 ? "text-green-400" : score >= 50 ? "text-amber-400" : "text-pink-400";
  const strokeColor = score >= 80 ? "text-green-500" : score >= 50 ? "text-amber-500" : "text-pink-500";

  return (
    <div className="relative overflow-hidden flex flex-col h-full bg-white/5 border border-white/10 rounded-2xl p-5">
      <div className="flex justify-between items-start mb-2">
        <h3 className="text-sm font-bold text-white/50 uppercase tracking-wider flex items-center gap-2">
          <User className="w-4 h-4" />
          {lang === "fr" ? "Complétion du profil" : "Profile completeness"}
        </h3>
      </div>

      <div className="flex items-center gap-5 mt-2 flex-1">
        {/* Circular Gauge */}
        <div className="relative flex items-center justify-center flex-shrink-0">
          <svg className="w-[72px] h-[72px] transform -rotate-90">
            <circle
              className="text-white/10"
              strokeWidth="6"
              stroke="currentColor"
              fill="transparent"
              r={radius}
              cx="36"
              cy="36"
            />
            <circle
              className={`${strokeColor} transition-all duration-1000 ease-out`}
              strokeWidth="6"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              stroke="currentColor"
              fill="transparent"
              r={radius}
              cx="36"
              cy="36"
            />
          </svg>
          <div className={`absolute inset-0 flex items-center justify-center font-bold text-base ${scoreColor}`}>
            {score}%
          </div>
        </div>

        {/* Next Actions */}
        <div className="flex-1 min-w-0">
          {score === 100 ? (
            <div className="flex items-center gap-2 text-green-400">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm font-medium">{lang === "fr" ? "Profil parfait ! Prêt à générer." : "Perfect profile! Ready to generate."}</span>
            </div>
          ) : (
            <div>
              <p className="text-xs text-white/60 mb-2 font-medium uppercase tracking-wider">
                {lang === "fr" ? "Prochaines étapes :" : "Next steps:"}
              </p>
              <ul className="space-y-1.5">
                {(data.next_actions || []).slice(0, 2).map((action: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-1.5 text-sm text-white/80">
                    <CircleDashed className={`w-4 h-4 mt-0.5 flex-shrink-0 ${strokeColor}`} />
                    <span className="line-clamp-2 leading-tight">{action}</span>
                  </li>
                ))}
                {data.next_actions?.length > 2 && (
                  <li className="text-xs text-white/40 italic ml-5">
                    {lang === "fr" ? `+ ${data.next_actions.length - 2} autres...` : `+ ${data.next_actions.length - 2} more...`}
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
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

  return (
    <main
      className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white"
      role="main"
      aria-label={lang === "fr" ? "Page d'accueil du générateur de CV" : "CV Generator Home Page"}
    >
      {/* Skip to main content link for keyboard users */}
      <a
        href="#app-grid"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-purple-600 focus:text-white focus:rounded-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        {lang === "fr" ? "Aller au contenu principal" : "Skip to main content"}
      </a>

      <div className="p-4 sm:p-6 md:p-8 lg:p-12">
        <div className="container mx-auto max-w-7xl">
          {/* Header section */}
          <header className="text-center mb-8 sm:mb-12">
            <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold mb-3 sm:mb-4 bg-gradient-to-r from-purple-300 via-pink-300 to-purple-300 bg-clip-text text-transparent">
              {lang === "fr"
                ? "Générateur de CV AI-Native"
                : "AI-Native CV Generator"}
            </h1>
            <p className="text-base sm:text-lg md:text-xl text-gray-300 max-w-2xl mx-auto px-4">
              {lang === "fr"
                ? "Créez des CV professionnels en quelques secondes avec l'IA. Sélectionnez votre application ci-dessous."
                : "Create professional CVs in seconds with AI. Choose your application below."}
            </p>
          </header>

          {/* Dashboard Widgets Row */}
          <div className="max-w-4xl mx-auto mb-10 sm:mb-16 mt-8 sm:mt-12">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              <LastCvWidget lang={lang} />
              <ProfileCompletenessWidget lang={lang} />
            </div>
          </div>

          {/* Apps selection grid */}
          <nav
            id="app-grid"
            aria-label={lang === "fr" ? "Applications disponibles" : "Available applications"}
          >
            <h2 className="sr-only">
              {lang === "fr" ? "Sélectionnez une application" : "Select an application"}
            </h2>
            
            <ul
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 md:gap-6"
              role="list"
            >
              {apps.map((app, index) => {
                const IconComponent = app.icon;
                const appName = lang === "fr" ? app.nameFr : app.nameEn;
                const appDesc = lang === "fr" ? app.descFr : app.descEn;
                const appSubDesc = lang === "fr" ? app.subDescFr : app.subDescEn;

                return (
                  <li key={app.id}>
                    <Link
                      href={app.href}
                      className="group flex flex-col h-full bg-white/10 hover:bg-white/5 border border-white/20 hover:border-violet-500/50 rounded-xl sm:rounded-2xl p-4 sm:p-5 md:p-6 transition-all duration-300 cursor-pointer focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2 focus:ring-offset-slate-900"
                      aria-label={`${appName}: ${appDesc}. ${appSubDesc}`}
                      tabIndex={0}
                    >
                      {/* Icon and title - stacked on mobile, side-by-side on larger */}
                      <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-3 sm:gap-4">
                        {/* Icon container */}
                        <div 
                          className="flex-shrink-0 p-2.5 sm:p-3 rounded-xl bg-purple-500/20 group-hover:bg-purple-500/30 transition-colors"
                          aria-hidden="true"
                        >
                          <IconComponent 
                            className="w-6 h-6 sm:w-7 sm:h-7 text-purple-400 group-hover:text-purple-300 transition-colors" 
                            strokeWidth={1.5}
                          />
                        </div>

                        {/* Text content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-center sm:justify-start gap-2">
                            <h3 className="text-base sm:text-lg font-semibold text-white group-hover:text-purple-200 transition-colors line-clamp-2">
                              {appName}
                            </h3>
                            {app.isUnderConstruction && (
                              <span className="text-[10px] bg-yellow-500/20 text-yellow-400 px-1.5 py-0.5 rounded-full border border-yellow-500/30 flex-shrink-0">
                                WIP
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-white/80 group-hover:text-white transition-colors line-clamp-2">
                            {appDesc}
                          </p>
                          <p className="mt-1 text-xs text-white/60 group-hover:text-white/80 transition-colors line-clamp-1 hidden sm:block">
                            {appSubDesc}
                          </p>
                        </div>
                      </div>

                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Footer message */}
          <footer className="mt-12 sm:mt-16 text-center" role="contentinfo">
            <p className="text-white/60 text-sm sm:text-base">
              {lang === "fr"
                ? "Ce projet est en développement. Restez connectés !"
                : "This project is under development. Stay tuned!"}
            </p>
          </footer>
        </div>
      </div>
    </main>
  );
}