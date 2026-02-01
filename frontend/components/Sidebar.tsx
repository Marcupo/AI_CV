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
} from "lucide-react";

const AVAILABLE_MODELS = [
  { id: "google/gemini-2.0-flash-exp:free", name: "Google: Gemini 2.0 Flash Experimental", context: 1048576 },
  { id: "qwen/qwen3-next-80b-a3b-instruct:free", name: "Qwen: Qwen3 Next 80B A3B Instruct", context: 262144 },
  { id: "qwen/qwen3-coder:free", name: "Qwen: Qwen3 Coder 480B A35B", context: 262000 },
  { id: "nvidia/nemotron-3-nano-30b-a3b:free", name: "NVIDIA: Nemotron 3 Nano 30B A3B", context: 256000 },
  { id: "tngtech/tng-r1t-chimera:free", name: "TNG: R1T Chimera", context: 163840 },
  { id: "tngtech/deepseek-r1t2-chimera:free", name: "TNG: DeepSeek R1T2 Chimera", context: 163840 },
  { id: "deepseek/deepseek-r1-0528:free", name: "DeepSeek: R1 0528", context: 163840 },
  { id: "tngtech/deepseek-r1t-chimera:free", name: "TNG: DeepSeek R1T Chimera", context: 163840 },
  { id: "arcee-ai/trinity-mini:free", name: "Arcee AI: Trinity Mini", context: 131072 },
  { id: "openai/gpt-oss-120b:free", name: "OpenAI: gpt-oss-120b", context: 131072 },
  { id: "openai/gpt-oss-20b:free", name: "OpenAI: gpt-oss-20b", context: 131072 },
  { id: "z-ai/glm-4.5-air:free", name: "Z.AI: GLM 4.5 Air", context: 131072 },
  { id: "google/gemma-3-27b-it:free", name: "Google: Gemma 3 27B", context: 131072 },
  { id: "meta-llama/llama-3.3-70b-instruct:free", name: "Meta: Llama 3.3 70B Instruct", context: 131072 },
  { id: "meta-llama/llama-3.2-3b-instruct:free", name: "Meta: Llama 3.2 3B Instruct", context: 131072 },
  { id: "nousresearch/hermes-3-llama-3.1-405b:free", name: "Nous: Hermes 3 405B Instruct", context: 131072 },
  { id: "meta-llama/llama-3.1-405b-instruct:free", name: "Meta: Llama 3.1 405B Instruct", context: 131072 },
  { id: "arcee-ai/trinity-large-preview:free", name: "Arcee AI: Trinity Large Preview", context: 131000 },
  { id: "upstage/solar-pro-3:free", name: "Upstage: Solar Pro 3", context: 128000 },
  { id: "nvidia/nemotron-nano-12b-v2-vl:free", name: "NVIDIA: Nemotron Nano 12B 2 VL", context: 128000 },
  { id: "nvidia/nemotron-nano-9b-v2:free", name: "NVIDIA: Nemotron Nano 9B V2", context: 128000 },
  { id: "mistralai/mistral-small-3.1-24b-instruct:free", name: "Mistral: Mistral Small 3.1 24B", context: 128000 },
];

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
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("anthropic/claude-3.5-sonnet");
  const [saveMessage, setSaveMessage] = useState("");
  const [saving, setSaving] = useState(false);
  
  // Responsive states
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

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
      isUnderConstruction: true,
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
      name: "CV Auditor",
      nameFr: "Auditeur de CV",
      href: "/apps/auditor",
      icon: <Eye className="w-5 h-5 flex-shrink-0" />,
      iconCollapsed: <Eye className="w-6 h-6" />,
      isUnderConstruction: true,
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
          const data = await response.json();
          setBackendStatus("online");
          if (data.OPENROUTER_API_KEY) {
            setApiKey(data.OPENROUTER_API_KEY);
          }
          if (data.MODEL) {
            setModel(data.MODEL);
          }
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

  const handleSaveSettings = async () => {
    setSaving(true);
    setSaveMessage("");

    try {
      const formData = new FormData();
      if (apiKey) {
        formData.append("openrouter_api_key", apiKey);
      }
      if (model) {
        formData.append("model", model);
      }

      const response = await fetch("http://localhost:8000/settings", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        setSaveMessage(lang === "fr" ? "✓ Sauvegardé" : "✓ Saved");
        setTimeout(() => setSaveMessage(""), 2000);
      } else {
        setSaveMessage(lang === "fr" ? "✗ Erreur" : "✗ Error");
      }
    } catch {
      setSaveMessage(lang === "fr" ? "✗ Erreur de connexion" : "✗ Connection error");
    } finally {
      setSaving(false);
    }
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
                  aria-label={`${lang === "fr" ? app.nameFr : app.name}${app.isUnderConstruction ? (lang === "fr" ? " - En construction" : " - Work in progress") : ""}`}
                  aria-current={isActive(app.href) ? "page" : undefined}
                  title={isCollapsed && !isMobile ? (lang === "fr" ? app.nameFr : app.name) : undefined}
                >
                  {isCollapsed && !isMobile ? (
                    <span className={`${isActive(app.href) ? "text-purple-300" : "text-purple-400 group-hover:text-purple-300"}`}>
                      {app.iconCollapsed}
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
                      
                      {/* Status badge */}
                      {app.isUnderConstruction ? (
                        <span className="text-[10px] bg-yellow-500/10 text-yellow-500 px-1.5 md:px-2 py-0.5 rounded-full border border-yellow-500/20 flex-shrink-0">
                          {lang === "fr" ? "WIP" : "WIP"}
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] px-1.5 md:px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${
                            backendStatus === "online"
                              ? "bg-green-500/20 text-green-400"
                              : "bg-red-500/20 text-red-400"
                          }`}
                        >
                          {backendStatus === "online"
                            ? lang === "fr" ? "Prêt" : "Ready"
                            : "Offline"}
                        </span>
                      )}
                    </>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {/* Settings panel - hide when collapsed */}
      {(!isCollapsed || isMobile) && (
        <div className="border-t border-white/10">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="flex items-center justify-between w-full px-4 py-3 text-white/70 hover:text-white hover:bg-white/5 transition-colors"
            aria-expanded={showSettings}
            aria-controls="settings-panel"
          >
            <div className="flex items-center gap-3">
              <Settings className={`w-5 h-5 transition-transform duration-300 ${showSettings ? "rotate-90" : ""}`} aria-hidden="true" />
              <span className="font-medium text-sm md:text-base">
                {lang === "fr" ? "Paramètres" : "Settings"}
              </span>
            </div>
            <span className="text-xs text-white/40" aria-hidden="true">
              {showSettings ? "▼" : "▲"}
            </span>
          </button>

          {showSettings && (
            <div id="settings-panel" className="px-4 pb-4 space-y-3 animate-in slide-in-from-top-2 duration-200">
              {/* API Key */}
              <div>
                <label htmlFor="api-key" className="text-xs text-white/60 block mb-1">
                  OpenRouter API Key
                </label>
                <input
                  id="api-key"
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm text-white placeholder-white/40 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-400/20 transition-colors"
                  autoComplete="off"
                />
              </div>

              {/* Model selection */}
              <div>
                <label htmlFor="model-select" className="text-xs text-white/60 block mb-1">
                  {lang === "fr" ? "Modèle IA" : "AI Model"}
                </label>
                <select
                  id="model-select"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-400/20 transition-colors"
                >
                  {AVAILABLE_MODELS.map((m) => (
                    <option key={m.id} value={m.id} className="bg-gray-900">
                      {m.name} ({Math.round(m.context / 1024)}k)
                    </option>
                  ))}
                </select>
              </div>

              {/* Save button */}
              <button
                onClick={handleSaveSettings}
                disabled={saving || backendStatus === "offline"}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-2 rounded-lg transition-all text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2 focus:ring-offset-slate-900"
              >
                {saving
                  ? lang === "fr" ? "Sauvegarde..." : "Saving..."
                  : saveMessage || (lang === "fr" ? "Sauvegarder" : "Save")}
              </button>

              {backendStatus === "offline" && (
                <p className="text-xs text-red-400 text-center" role="alert">
                  {lang === "fr"
                    ? "Backend requis pour sauvegarder"
                    : "Backend required to save"}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsed settings icon */}
      {isCollapsed && !isMobile && (
        <div className="border-t border-white/10 p-2">
          <button
            onClick={() => {
              setIsCollapsed(false);
              setShowSettings(true);
            }}
            className="w-full flex justify-center p-2.5 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            aria-label={lang === "fr" ? "Ouvrir les paramètres" : "Open settings"}
          >
            <Settings className="w-6 h-6" />
          </button>
        </div>
      )}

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
    <>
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
    </>
  );
}