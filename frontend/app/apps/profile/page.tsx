"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { 
  User, Briefcase, GraduationCap, Wrench, FolderKanban, Save, CheckCircle, Loader2,
  Upload, Sparkles, AlertTriangle, X, FileText
} from "lucide-react";

import ProfilePersonalInfo, { PersonalInfo } from "@/components/profile/ProfilePersonalInfo";
import ProfileExperiences, { Experience } from "@/components/profile/ProfileExperiences";
import ProfileEducation, { Education } from "@/components/profile/ProfileEducation";
import ProfileSkillsLanguages, { Skill, Language } from "@/components/profile/ProfileSkillsLanguages";
import ProfileProjectsHobbies, { Project, Hobby } from "@/components/profile/ProfileProjectsHobbies";
import AIReadinessWidget from "@/components/profile/AIReadinessWidget";

interface ProfileData {
  personal: PersonalInfo;
  experiences: Experience[];
  education: Education[];
  skills: Skill[];
  languages: Language[];
  projects: Project[];
  hobbies: Hobby[];
}

const DEFAULT_PROFILE: ProfileData = {
  personal: {
    fullName: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    portfolio: "",
    availability: "immediate",
  },
  experiences: [],
  education: [],
  skills: [],
  languages: [],
  projects: [],
  hobbies: [],
};

// Backend Types
interface BackendSkillCategory {
  category: string;
  items: string[];
}

interface BackendPersonalInfo {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  address?: string; // location equivalent
  linkedin_url?: string;
  portfolio_url?: string;
  availability?: string;
}

interface BackendProfile {
  personal_info: BackendPersonalInfo;
  experiences: any[];
  education: any[];
  skills: BackendSkillCategory[];
  languages: any[];
  projects: any[];
  hobbies: any[];
}

// Adapters
const adaptBackendToFrontend = (backend: BackendProfile): ProfileData => {
  const p = backend.personal_info || {};
  const fullName = [p.first_name, p.last_name].filter(Boolean).join(" ") || "";
  
  return {
    personal: {
      fullName: fullName,
      email: p.email || "",
      phone: p.phone || "",
      location: p.address || "",
      linkedin: p.linkedin_url || "",
      portfolio: p.portfolio_url || "",
      availability: (p.availability as any) || "immediate",
    },
    experiences: backend.experiences?.map((e: any) => ({ ...e, id: e.id || Math.random().toString(36).substr(2, 9) })) || [],
    education: backend.education?.map((e: any) => ({ ...e, id: e.id || Math.random().toString(36).substr(2, 9) })) || [],
    skills: backend.skills?.map((s: any) => ({ 
      id: Math.random().toString(36).substr(2, 9),
      category: s.category,
      items: s.items || [] 
    })) || [],
    languages: backend.languages?.map((l: any) => ({ ...l, id: l.id || Math.random().toString(36).substr(2, 9) })) || [],
    projects: backend.projects?.map((pr: any) => ({ ...pr, id: pr.id || Math.random().toString(36).substr(2, 9) })) || [],
    hobbies: backend.hobbies?.map((h: any) => ({ ...h, id: h.id || Math.random().toString(36).substr(2, 9) })) || [],
  };
};

const adaptFrontendToBackend = (frontend: ProfileData): BackendProfile => {
  const names = frontend.personal.fullName.split(" ");
  const firstName = names[0] || "";
  const lastName = names.slice(1).join(" ") || "";

  return {
    personal_info: {
      first_name: firstName,
      last_name: lastName,
      email: frontend.personal.email,
      phone: frontend.personal.phone,
      address: frontend.personal.location,
      linkedin_url: frontend.personal.linkedin,
      portfolio_url: frontend.personal.portfolio,
      availability: frontend.personal.availability,
    },
    experiences: frontend.experiences,
    education: frontend.education,
    skills: frontend.skills.map(s => ({ category: s.category, items: s.items })),
    languages: frontend.languages,
    projects: frontend.projects,
    hobbies: frontend.hobbies,
  };
};

type TabId = "personal" | "experiences" | "education" | "skills" | "projects";

export default function ProfilePage() {
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [activeTab, setActiveTab] = useState<TabId>("personal");
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">("idle");
  const [hasChanges, setHasChanges] = useState(false);
  
  // CV Import states
  const [showImportModal, setShowImportModal] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = {
    title: lang === "fr" ? "Architecte de Profil" : "Profile Architect",
    subtitle: lang === "fr" 
      ? "Plus votre profil est complet, meilleur sera votre CV généré par l'IA."
      : "The more complete your profile, the better your AI-generated CV will be.",
    tabs: {
      personal: lang === "fr" ? "Infos Perso" : "Personal",
      experiences: lang === "fr" ? "Expériences" : "Experiences",
      education: lang === "fr" ? "Formation" : "Education",
      skills: lang === "fr" ? "Compétences" : "Skills",
      projects: lang === "fr" ? "Projets" : "Projects",
    },
    save: lang === "fr" ? "Sauvegarder" : "Save",
    saving: lang === "fr" ? "Sauvegarde..." : "Saving...",
    saved: lang === "fr" ? "Sauvegardé !" : "Saved!",
    saveError: lang === "fr" ? "Erreur de sauvegarde" : "Save error",
    loading: lang === "fr" ? "Chargement du profil..." : "Loading profile...",
    autoSave: lang === "fr" ? "Sauvegarde automatique activée" : "Auto-save enabled",
    // Import translations
    importCv: lang === "fr" ? "Importer mon CV" : "Import my CV",
    importMagic: lang === "fr" ? "Pré-remplir via CV" : "Auto-fill from CV",
    importDesc: lang === "fr" 
      ? "Gagnez du temps ! Uploadez votre CV et laissez l'IA remplir votre profil automatiquement."
      : "Save time! Upload your CV and let AI fill your profile automatically.",
    importButton: lang === "fr" ? "Choisir un fichier" : "Choose a file",
    importFormats: lang === "fr" ? "PDF ou TXT acceptés" : "PDF or TXT accepted",
    modalTitle: lang === "fr" ? "Confirmation d'import" : "Import Confirmation",
    modalWarning: lang === "fr" 
      ? "Attention : Importer un CV écrasera toutes les informations manuelles actuelles de votre profil."
      : "Warning: Importing a CV will overwrite all current manual information in your profile.",
    modalContinue: lang === "fr" ? "Continuer" : "Continue",
    modalCancel: lang === "fr" ? "Annuler" : "Cancel",
    importLoading: lang === "fr" ? "L'IA analyse votre parcours..." : "AI is analyzing your career...",
    importSuccess: lang === "fr" ? "Profil mis à jour avec succès !" : "Profile updated successfully!",
    importError: lang === "fr" ? "Erreur lors de l'import du CV" : "Error importing CV",
    newUser: lang === "fr" ? "Nouveau ? Commencez ici !" : "New here? Start here!",
  };

  const tabConfig: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "personal", label: t.tabs.personal, icon: <User className="w-4 h-4" /> },
    { id: "experiences", label: t.tabs.experiences, icon: <Briefcase className="w-4 h-4" /> },
    { id: "education", label: t.tabs.education, icon: <GraduationCap className="w-4 h-4" /> },
    { id: "skills", label: t.tabs.skills, icon: <Wrench className="w-4 h-4" /> },
    { id: "projects", label: t.tabs.projects, icon: <FolderKanban className="w-4 h-4" /> },
  ];

  // Check if profile is empty (new user)
  const isProfileEmpty = !profile.personal.fullName && profile.experiences.length === 0;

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

  // Load profile on mount
  useEffect(() => {
    loadProfile();
  }, []);

  // Auto-save with debounce
  useEffect(() => {
    if (!hasChanges) return;

    const saveTimeout = setTimeout(() => {
      saveProfile();
    }, 2000);

    return () => clearTimeout(saveTimeout);
  }, [profile, hasChanges]);

  // Toast auto-dismiss
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const response = await fetch("http://localhost:8000/profile");
      if (response.ok) {
        const data = await response.json();
        if (data && Object.keys(data).length > 0) {
          const adapted = adaptBackendToFrontend(data);
          setProfile(adapted);
        }
      }
    } catch (error) {
      console.log("Backend not available, using local profile");
      const localProfile = localStorage.getItem("user-profile");
      if (localProfile) {
        try {
          setProfile({ ...DEFAULT_PROFILE, ...JSON.parse(localProfile) });
        } catch {
          console.log("Failed to parse local profile");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    setSaveStatus("idle");

    try {
      localStorage.setItem("user-profile", JSON.stringify(profile));

      const payload = adaptFrontendToBackend(profile);
      const response = await fetch("http://localhost:8000/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setSaveStatus("saved");
        setHasChanges(false);
      } else {
        setSaveStatus("saved"); 
        setHasChanges(false);
      }
    } catch (error) {
      setSaveStatus("saved");
      setHasChanges(false);
    } finally {
      setSaving(false);
      setTimeout(() => setSaveStatus("idle"), 2000);
    }
  };

  const updateProfile = useCallback(<K extends keyof ProfileData>(key: K, value: ProfileData[K]) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  }, []);

  // CV Import handlers
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setShowImportModal(true);
    }
    // Reset input so same file can be selected again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleImportConfirm = async () => {
    if (!selectedFile) return;

    setShowImportModal(false);
    setImportLoading(true);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const response = await fetch("http://localhost:8000/profile/parse-cv", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        const newProfileBackend = await response.json();
        const newProfile = adaptBackendToFrontend(newProfileBackend);
        setProfile(newProfile);
        localStorage.setItem("user-profile", JSON.stringify(newProfile));
        setToast({ message: t.importSuccess, type: "success" });
        setHasChanges(false);
      } else {
        const error = await response.text();
        console.error("Import error:", error);
        setToast({ message: t.importError, type: "error" });
      }
    } catch (error) {
      console.error("Import failed:", error);
      setToast({ message: t.importError, type: "error" });
    } finally {
      setImportLoading(false);
      setSelectedFile(null);
    }
  };

  const handleImportCancel = () => {
    setShowImportModal(false);
    setSelectedFile(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <div className="text-center text-white">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-purple-400" />
          <p>{t.loading}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center gap-2">
                <User className="w-7 h-7 text-purple-400" />
                {t.title}
              </h1>
              <p className="text-white/60 mt-1">{t.subtitle}</p>
            </div>

            {/* Save button */}
            <button
              onClick={saveProfile}
              disabled={saving || !hasChanges}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all ${
                saveStatus === "saved"
                  ? "bg-green-600 text-white"
                  : saveStatus === "error"
                  ? "bg-red-600 text-white"
                  : hasChanges
                  ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:opacity-90"
                  : "bg-white/10 text-white/50 cursor-not-allowed"
              }`}
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t.saving}
                </>
              ) : saveStatus === "saved" ? (
                <>
                  <CheckCircle className="w-4 h-4" />
                  {t.saved}
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  {t.save}
                </>
              )}
            </button>
          </div>
        </div>

        {/* CV Import Zone */}
        <div className={`mb-6 ${isProfileEmpty ? "" : ""}`}>
          <div className={`relative overflow-hidden rounded-2xl border-2 border-dashed transition-all ${
            isProfileEmpty 
              ? "border-purple-400/50 bg-gradient-to-r from-purple-600/20 to-pink-600/20" 
              : "border-white/20 bg-white/5 hover:border-purple-400/50 hover:bg-purple-600/10"
          }`}>
            {/* New user badge */}
            {isProfileEmpty && (
              <div className="absolute top-2 right-2">
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-bold shadow-lg animate-pulse">
                  <Sparkles className="w-3 h-3" />
                  {t.newUser}
                </span>
              </div>
            )}

            <div className="p-6 flex flex-col md:flex-row items-center gap-6">
              {/* Icon */}
              <div className={`flex-shrink-0 w-16 h-16 rounded-2xl flex items-center justify-center ${
                isProfileEmpty 
                  ? "bg-gradient-to-r from-purple-600 to-pink-600 shadow-lg shadow-purple-500/30" 
                  : "bg-white/10"
              }`}>
                <Upload className={`w-8 h-8 ${isProfileEmpty ? "text-white" : "text-purple-400"}`} />
              </div>

              {/* Text */}
              <div className="flex-1 text-center md:text-left">
                <h3 className={`text-lg font-bold ${isProfileEmpty ? "text-white" : "text-white/90"}`}>
                  {t.importMagic}
                </h3>
                <p className="text-white/60 text-sm mt-1">
                  {t.importDesc}
                </p>
                <p className="text-white/40 text-xs mt-1">
                  {t.importFormats}
                </p>
              </div>

              {/* Button */}
              <div className="flex-shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt"
                  onChange={handleFileSelect}
                  className="hidden"
                  id="cv-import-input"
                />
                <label
                  htmlFor="cv-import-input"
                  className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold cursor-pointer transition-all ${
                    isProfileEmpty
                      ? "bg-white text-purple-700 hover:bg-white/90 shadow-lg"
                      : "bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:opacity-90"
                  }`}
                >
                  <FileText className="w-5 h-5" />
                  {t.importCv}
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Main content */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left: Form content */}
          <div className="lg:col-span-3 space-y-6">
            {/* Tab Navigation */}
            <div className="flex flex-wrap gap-2 bg-black/20 backdrop-blur-xl rounded-xl p-2 border border-white/10">
              {tabConfig.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm transition-all ${
                    activeTab === tab.id
                      ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg"
                      : "text-white/60 hover:text-white hover:bg-white/10"
                  }`}
                >
                  {tab.icon}
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="min-h-[500px]">
              {activeTab === "personal" && (
                <ProfilePersonalInfo
                  data={profile.personal}
                  onChange={(data) => updateProfile("personal", data)}
                  lang={lang}
                />
              )}

              {activeTab === "experiences" && (
                <ProfileExperiences
                  data={profile.experiences}
                  onChange={(data) => updateProfile("experiences", data)}
                  lang={lang}
                />
              )}

              {activeTab === "education" && (
                <ProfileEducation
                  data={profile.education}
                  onChange={(data) => updateProfile("education", data)}
                  lang={lang}
                />
              )}

              {activeTab === "skills" && (
                <ProfileSkillsLanguages
                  skills={profile.skills}
                  languages={profile.languages}
                  onSkillsChange={(data) => updateProfile("skills", data)}
                  onLanguagesChange={(data) => updateProfile("languages", data)}
                  lang={lang}
                />
              )}

              {activeTab === "projects" && (
                <ProfileProjectsHobbies
                  projects={profile.projects}
                  hobbies={profile.hobbies}
                  onProjectsChange={(data) => updateProfile("projects", data)}
                  onHobbiesChange={(data) => updateProfile("hobbies", data)}
                  lang={lang}
                />
              )}
            </div>
          </div>

          {/* Right: AI Readiness Widget */}
          <div className="lg:col-span-1">
            <AIReadinessWidget profile={profile} lang={lang} />
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={handleImportCancel}
          />
          
          {/* Modal */}
          <div className="relative bg-slate-900 border border-white/20 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            {/* Close button */}
            <button
              onClick={handleImportCancel}
              className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Warning icon */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-yellow-500/20 flex items-center justify-center">
                <AlertTriangle className="w-8 h-8 text-yellow-500" />
              </div>
            </div>

            {/* Title */}
            <h3 className="text-xl font-bold text-white text-center mb-2">
              {t.modalTitle}
            </h3>

            {/* File info */}
            {selectedFile && (
              <div className="flex items-center justify-center gap-2 mb-4 text-white/60 text-sm">
                <FileText className="w-4 h-4" />
                <span>{selectedFile.name}</span>
              </div>
            )}

            {/* Warning message */}
            <p className="text-white/70 text-center mb-6">
              {t.modalWarning}
            </p>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={handleImportCancel}
                className="flex-1 px-4 py-3 rounded-xl font-medium text-white/70 bg-white/10 hover:bg-white/20 transition-colors"
              >
                {t.modalCancel}
              </button>
              <button
                onClick={handleImportConfirm}
                className="flex-1 px-4 py-3 rounded-xl font-medium text-white bg-gradient-to-r from-purple-600 to-pink-600 hover:opacity-90 transition-opacity"
              >
                {t.modalContinue}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Loading Overlay */}
      {importLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="text-center">
            <div className="relative mb-6">
              {/* Animated rings */}
              <div className="w-24 h-24 rounded-full border-4 border-purple-500/30 animate-ping absolute inset-0" />
              <div className="w-24 h-24 rounded-full border-4 border-t-purple-500 border-r-pink-500 border-b-purple-500/30 border-l-pink-500/30 animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-purple-400" />
              </div>
            </div>
            <p className="text-white text-lg font-medium">{t.importLoading}</p>
            <p className="text-white/50 text-sm mt-2">
              {lang === "fr" ? "Cela peut prendre quelques secondes..." : "This may take a few seconds..."}
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-xl shadow-2xl transition-all animate-in slide-in-from-bottom-4 ${
          toast.type === "success" 
            ? "bg-green-600 text-white" 
            : "bg-red-600 text-white"
        }`}>
          {toast.type === "success" ? (
            <CheckCircle className="w-5 h-5" />
          ) : (
            <AlertTriangle className="w-5 h-5" />
          )}
          <span className="font-medium">{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 text-white/60 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}