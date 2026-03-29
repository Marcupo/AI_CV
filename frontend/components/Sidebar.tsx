"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  FileText,
  Search,
  Eye,
  Layout,
  User,
  Settings,
  Wifi,
  WifiOff,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  ClipboardList,
  ScanSearch,
} from "lucide-react";
import SettingsModal from "@/components/ui/SettingsModal";
import { useAppStore } from "@/stores/useAppStore";
import { TooltipProvider, Tooltip } from "@/components/ui/Tooltip";



interface AppItem {
  name: string;
  nameFr: string;
  href: string;
  icon: React.ReactNode;
  iconCollapsed: React.ReactNode;
  isUnderConstruction?: boolean;
}

export default function Sidebar() {
  const pathname = usePathname();
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [backendStatus, setBackendStatus] = useState<"online" | "offline">("offline");
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Responsive states
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // SSR-safe: only read the persisted store after client hydration
  const [mounted, setMounted] = useState(false);
  const pendingSuggestionsCount = useAppStore((s) => s.pendingSuggestions.length);
  const suggestionCount = mounted ? pendingSuggestionsCount : 0;

  useEffect(() => { setMounted(true); }, []);

  const apps: AppItem[] = [
    {
      name: "Profile Architect",
      nameFr: "Architecte de Profil",
      href: "/apps/profile",
      icon: <User className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <User className="w-6 h-6" />,
    },
    {
      name: "CV Generator",
      nameFr: "Générateur de CV",
      href: "/apps/cv-generator",
      icon: <FileText className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <FileText className="w-6 h-6" />,
    },
    {
      name: "Job Hunter",
      nameFr: "Chasseur d'Emploi",
      href: "/apps/job-hunter",
      icon: <Search className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <Search className="w-6 h-6" />,
    },
    {
      name: "Application Tracker",
      nameFr: "Suivi des Candidatures",
      href: "/apps/job-hunter/tracker",
      icon: <ClipboardList className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <ClipboardList className="w-6 h-6" />,
    },
    {
      name: "Template Studio",
      nameFr: "Studio de Modèles",
      href: "/apps/templates",
      icon: <Layout className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <Layout className="w-6 h-6" />,
      isUnderConstruction: true,
    },
    {
      name: "Dossier Checker",
      nameFr: "Vérificateur de Dossier",
      href: "/apps/dossier-checker",
      icon: <ScanSearch className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <ScanSearch className="w-6 h-6" />,
    },
    {
      name: "Interview Coach",
      nameFr: "Coach d'Entretien",
      href: "/apps/interview-coach",
      icon: <MessageSquare className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <MessageSquare className="w-6 h-6" />,
      isUnderConstruction: true,
    },
  ];

  // Check backend status
  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await fetch("http://localhost:8000/settings", {
          method: "GET",
        });
        if (response.ok) {
          setBackendStatus("online");
        } else {
          setBackendStatus("offline");
        }
      } catch {
        setBackendStatus("offline");
      }
    };

    checkBackend();
    const interval = setInterval(checkBackend, 10000);
    return () => clearInterval(interval);
  }, []);

  // Load language preference from localStorage
  useEffect(() => {
    const savedLang = localStorage.getItem("app-language");
    if (savedLang === "en" || savedLang === "fr") {
      setLang(savedLang);
    }
    
    // Load collapsed state
    const savedCollapsed = localStorage.getItem("sidebar-collapsed");
    if (savedCollapsed === "true") {
      setIsCollapsed(true);
    }
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  // Close mobile menu on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  const toggleCollapsed = () => {
    const newState = !isCollapsed;
    setIsCollapsed(newState);
    localStorage.setItem("sidebar-collapsed", String(newState));
  };



  const isActive = (href: string) => pathname === href;

  // Sidebar content component
  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <>
      {/* Header */}
      <div className={`p-4 border-b border-white/10 ${isCollapsed && !isMobile ? "px-2" : ""}`}>
        <div className="flex items-center justify-between">
          {(!isCollapsed || isMobile) && (
            <h1 className="text-lg md:text-xl font-bold text-white bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              AI-Native CV
            </h1>
          )}
          
          {/* Collapse button - desktop only */}
          {!isMobile && (
            <button
              onClick={toggleCollapsed}
              className="hidden md:flex p-1.5 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition-colors"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
          
          {/* Close button - mobile only */}
          {isMobile && (
            <button
              onClick={() => setIsMobileMenuOpen(false)}
              className="p-2 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition-colors"
              aria-label={lang === "fr" ? "Fermer le menu" : "Close menu"}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        
        {/* Status indicator */}
        {(!isCollapsed || isMobile) && (
          <div className="flex items-center gap-2 mt-2">
            {backendStatus === "online" ? (
              <>
                <Wifi className="w-4 h-4 text-green-400" aria-hidden="true" />
                <span className="text-xs text-green-400">
                  {lang === "fr" ? "Backend connecté" : "Backend connected"}
                </span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-red-400" aria-hidden="true" />
                <span className="text-xs text-red-400">
                  {lang === "fr" ? "Backend hors ligne" : "Backend offline"}
                </span>
              </>
            )}
          </div>
        )}
        
        {/* Collapsed status indicator */}
        {isCollapsed && !isMobile && (
          <div className="flex justify-center mt-2" title={backendStatus === "online" ? "Online" : "Offline"}>
            {backendStatus === "online" ? (
              <Wifi className="w-4 h-4 text-green-400" />
            ) : (
              <WifiOff className="w-4 h-4 text-red-400" />
            )}
          </div>
        )}
      </div>

      {/* Home button */}
      <div className={`p-2 md:p-3 ${isCollapsed && !isMobile ? "px-2" : ""}`}>
        <Link
          href="/"
          className={`flex items-center ${isCollapsed && !isMobile ? "justify-center" : "gap-3"} px-3 md:px-4 py-2.5 md:py-3 rounded-xl transition-all duration-200 ${
            pathname === "/"
              ? "bg-gradient-to-r from-purple-600/50 to-pink-600/50 text-white shadow-lg"
              : "text-white/70 hover:text-white hover:bg-white/10"
          }`}
          aria-label={lang === "fr" ? "Accueil" : "Home"}
          aria-current={pathname === "/" ? "page" : undefined}
        >
          <Home className={`${isCollapsed && !isMobile ? "w-6 h-6" : "w-5 h-5"} flex-shrink-0`} />
          {(!isCollapsed || isMobile) && (
            <span className="font-medium text-sm md:text-base">
              {lang === "fr" ? "Accueil" : "Home"}
            </span>
          )}
        </Link>
      </div>

      {/* Apps list with status */}
      <div className={`flex-1 overflow-y-auto px-2 md:px-3 pb-3 ${isCollapsed && !isMobile ? "px-2" : ""}`}>
        {(!isCollapsed || isMobile) && (
          <p className="text-xs uppercase text-white/40 font-semibold px-3 md:px-4 mb-2">
            {lang === "fr" ? "Applications" : "Applications"}
          </p>
        )}
        
        <nav aria-label={lang === "fr" ? "Applications" : "Applications"}>
          <ul className="space-y-1" role="list">
            {apps.map((app) => (
                <li key={app.href}>
                <Link
                  href={app.href}
                  className={`flex items-center ${isCollapsed && !isMobile ? "justify-center" : "justify-between"} px-3 md:px-4 py-2.5 md:py-3 rounded-xl transition-all duration-200 group ${
                    isActive(app.href)
                      ? "bg-gradient-to-r from-purple-600/50 to-pink-600/50 text-white shadow-lg"
                      : "text-white/70 hover:text-white hover:bg-white/10"
                  }`}
                  aria-label={`${lang === "fr" ? app.nameFr : app.name}${app.isUnderConstruction ? (lang === "fr" ? " - En construction" : " - Work in progress") : ""}${app.href === "/apps/profile" && suggestionCount > 0 ? ` (${suggestionCount} ${lang === "fr" ? "suggestion" : "suggestion"}${suggestionCount > 1 ? "s" : ""})` : ""}`}
                  aria-current={isActive(app.href) ? "page" : undefined}
                  title={isCollapsed && !isMobile ? (lang === "fr" ? app.nameFr : app.name) : undefined}
                >
                  {isCollapsed && !isMobile ? (
                    // Collapsed mode: icon + dot badge overlay
                    <span className={`relative ${isActive(app.href) ? "text-purple-300" : "text-purple-400 group-hover:text-purple-300"}`}>
                      {app.iconCollapsed}
                      {app.href === "/apps/profile" && suggestionCount > 0 && (
                        <Tooltip
                          content={`${suggestionCount} ${lang === "fr" ? "suggestion(s) en attente" : "pending suggestion(s)"}`}
                          side="right"
                        >
                          <span
                            className="absolute -top-1 -right-1 flex items-center justify-center min-w-[16px] h-4 px-0.5 rounded-full text-[9px] font-bold bg-pink-500 text-white leading-none cursor-default"
                            aria-hidden="true"
                          >
                            {suggestionCount > 9 ? "9+" : suggestionCount}
                          </span>
                        </Tooltip>
                      )}
                    </span>
                  ) : (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`flex-shrink-0 ${isActive(app.href) ? "text-purple-300" : "text-purple-400 group-hover:text-purple-300"}`}>
                          {app.icon}
                        </span>
                        <span className="font-medium text-sm truncate">
                          {lang === "fr" ? app.nameFr : app.name}
                        </span>
                      </div>

                      {/* Status badge — suggestions badge takes precedence for Profile Architect */}
                      {app.href === "/apps/profile" && suggestionCount > 0 ? (
                        <span
                          className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold bg-pink-500/90 text-white flex-shrink-0 animate-pulse"
                          title={`${suggestionCount} ${lang === "fr" ? "suggestion(s) en attente" : "pending suggestion(s)"}`}
                        >
                          {suggestionCount > 9 ? "9+" : suggestionCount}
                        </span>
                      ) : app.isUnderConstruction ? (
                        <span className="text-[10px] bg-yellow-500/10 text-yellow-500 px-1.5 md:px-2 py-0.5 rounded-full border border-yellow-500/20 flex-shrink-0">
                          {lang === "fr" ? "WIP" : "WIP"}
                        </span>
                      ) : null}
                    </>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {/* Settings button */}
      <div className={`border-t border-white/10 ${isCollapsed && !isMobile ? "p-2" : ""}`}>
        <button
          onClick={() => setSettingsOpen(true)}
          className={`flex items-center ${isCollapsed && !isMobile ? "justify-center w-full p-2.5 rounded-xl" : "gap-3 w-full px-4 py-3"} text-white/70 hover:text-white hover:bg-white/10 transition-colors`}
          aria-label={lang === "fr" ? "Ouvrir les paramètres" : "Open settings"}
        >
          <Settings className={`${isCollapsed && !isMobile ? "w-6 h-6" : "w-5 h-5"}`} aria-hidden="true" />
          {(!isCollapsed || isMobile) && (
            <span className="font-medium text-sm md:text-base">
              {lang === "fr" ? "Paramètres" : "Settings"}
            </span>
          )}
        </button>
      </div>

      {/* Language toggle */}
      <div className={`p-2 md:p-3 border-t border-white/10 ${isCollapsed && !isMobile ? "px-2" : ""}`}>
        <div className={`flex items-center justify-center gap-1 p-1 rounded-xl bg-white/5 backdrop-blur-sm ${isCollapsed && !isMobile ? "flex-col" : ""}`}>
          <button
            onClick={() => {
              if (lang !== "fr") {
                setLang("fr");
                localStorage.setItem("app-language", "fr");
                window.dispatchEvent(new CustomEvent("language-change", { detail: "fr" }));
              }
            }}
            className={`${isCollapsed && !isMobile ? "w-full" : "flex-1"} flex items-center justify-center px-3 md:px-4 py-1.5 md:py-2 rounded-lg text-xs md:text-sm font-semibold transition-all duration-300 ${
              lang === "fr"
                ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/25"
                : "text-white/50 hover:text-white/80 hover:bg-white/5"
            }`}
            aria-label="Français"
            aria-pressed={lang === "fr"}
          >
            FR
          </button>
          <button
            onClick={() => {
              if (lang !== "en") {
                setLang("en");
                localStorage.setItem("app-language", "en");
                window.dispatchEvent(new CustomEvent("language-change", { detail: "en" }));
              }
            }}
            className={`${isCollapsed && !isMobile ? "w-full" : "flex-1"} flex items-center justify-center px-3 md:px-4 py-1.5 md:py-2 rounded-lg text-xs md:text-sm font-semibold transition-all duration-300 ${
              lang === "en"
                ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/25"
                : "text-white/50 hover:text-white/80 hover:bg-white/5"
            }`}
            aria-label="English"
            aria-pressed={lang === "en"}
          >
            EN
          </button>
        </div>
      </div>
    </>
  );

  return (
    <TooltipProvider>
      {/* Mobile menu button - fixed at top */}
      <button
        onClick={() => setIsMobileMenuOpen(true)}
        className="md:hidden fixed top-4 left-4 z-40 p-2.5 bg-black/60 backdrop-blur-xl border border-white/20 rounded-xl text-white hover:bg-white/10 transition-colors shadow-lg"
        aria-label={lang === "fr" ? "Ouvrir le menu" : "Open menu"}
        aria-expanded={isMobileMenuOpen}
        aria-controls="mobile-menu"
      >
        <Menu className="w-6 h-6" />
      </button>

      {/* Mobile overlay */}
      {isMobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile sidebar */}
      <nav
        id="mobile-menu"
        className={`md:hidden fixed inset-y-0 left-0 z-50 flex flex-col w-72 max-w-[85vw] bg-black/90 backdrop-blur-xl border-r border-white/10 transform transition-transform duration-300 ease-in-out ${
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label={lang === "fr" ? "Menu de navigation principal" : "Main navigation menu"}
        aria-hidden={!isMobileMenuOpen}
      >
        <SidebarContent isMobile={true} />
      </nav>

      {/* Desktop sidebar */}
      <nav
        className={`hidden md:flex flex-col h-screen bg-black/40 backdrop-blur-xl border-r border-white/10 transition-all duration-300 ${
          isCollapsed ? "w-20" : "w-64 lg:w-72"
        }`}
        aria-label={lang === "fr" ? "Menu de navigation principal" : "Main navigation menu"}
      >
        <SidebarContent isMobile={false} />
      </nav>

      {/* AI Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        lang={lang}
        backendStatus={backendStatus}
      />
    </TooltipProvider>
  );
}