"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { FileText, Search, Eye, Layout, User, MessageSquare } from "lucide-react";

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
    id: "template-studio",
    href: "/apps/templates",
    icon: Layout,
    nameEn: "Template Studio",
    nameFr: "Studio de Modèles",
    descEn: "Predefined templates",
    descFr: "Modèles prédéfinis",
    subDescEn: "Choose from multiple templates",
    subDescFr: "Choisissez parmi plusieurs modèles",
  },
  {
    id: "cv-auditor",
    href: "/apps/auditor",
    icon: Eye,
    nameEn: "CV Auditor",
    nameFr: "Auditeur de CV",
    descEn: "CV AI audit",
    descFr: "Audit de CV par l'IA",
    subDescEn: "Consistency and accuracy analysis",
    subDescFr: "Analyse de cohérence et d'exactitude",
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
  },
];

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

          {/* Apps selection grid */}
          <nav
            id="app-grid"
            aria-label={lang === "fr" ? "Applications disponibles" : "Available applications"}
            className="mt-8 sm:mt-12"
          >
            <h2 className="sr-only">
              {lang === "fr" ? "Sélectionnez une application" : "Select an application"}
            </h2>
            
            <ul
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-5 md:gap-6"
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
                      className="group flex flex-col h-full bg-white/10 hover:bg-white/20 border border-white/20 hover:border-purple-400/50 rounded-xl sm:rounded-2xl p-4 sm:p-5 md:p-6 transition-all duration-300 hover:scale-[1.02] md:hover:scale-105 hover:shadow-xl hover:shadow-purple-500/20 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2 focus:ring-offset-slate-900"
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
                          <h3 className="text-base sm:text-lg font-semibold text-white group-hover:text-purple-200 transition-colors line-clamp-2">
                            {appName}
                          </h3>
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