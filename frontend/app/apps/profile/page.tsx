"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { 
  User, Briefcase, GraduationCap, Wrench, FolderKanban, Save, CheckCircle, Loader2,
  Upload, Sparkles, AlertTriangle, X, FileText, Wand2, Compass, Paperclip
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";

import ProfilePersonalInfo, { PersonalInfo } from "@/components/profile/ProfilePersonalInfo";
import ProfileExperiences, { Experience } from "@/components/profile/ProfileExperiences";
import ProfileEducation, { Education } from "@/components/profile/ProfileEducation";
import ProfileSkillsLanguages, { Skill, Language } from "@/components/profile/ProfileSkillsLanguages";
import ProfileProjectsHobbies, { Project, Hobby } from "@/components/profile/ProfileProjectsHobbies";
import ProfileAIAssistant from "@/components/profile/ProfileAIAssistant";
import CareerWidgets, { CareerCompassData, DEFAULT_CAREER_COMPASS } from "@/components/profile/CareerWidgets";
import DocScannerWidget from "@/components/profile/DocScannerWidget";
import ProfileDataManagement from "@/components/profile/ProfileDataManagement";
import { AIReadinessWidget } from "@/components/profile";
import { useAppStore } from "@/stores/useAppStore";

interface ProfileData {
  personal: PersonalInfo;
  experiences: Experience[];
  education: Education[];
  skills: Skill[];
  languages: Language[];
  projects: Project[];
  hobbies: Hobby[];
  careerCompass: CareerCompassData;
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
  careerCompass: DEFAULT_CAREER_COMPASS,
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
  photo_url?: string;
  gender?: string;
  gender_other?: string;
  birth_year?: number;
  nationality?: string;
  driving_licenses?: string[];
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
      photoUrl: p.photo_url || "",
      gender: (p.gender as any) || "",
      genderOther: p.gender_other || "",
      birthYear: p.birth_year || undefined,
      nationality: p.nationality || "",
      drivingLicenses: p.driving_licenses || [],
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
    careerCompass: (backend as any).career_compass || DEFAULT_CAREER_COMPASS,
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
      photo_url: frontend.personal.photoUrl || undefined,
      gender: frontend.personal.gender || undefined,
      gender_other: frontend.personal.genderOther || undefined,
      birth_year: frontend.personal.birthYear ? Number(frontend.personal.birthYear) : undefined,
      nationality: frontend.personal.nationality || undefined,
      driving_licenses: frontend.personal.drivingLicenses?.length ? frontend.personal.drivingLicenses : undefined,
    },
    experiences: frontend.experiences,
    education: frontend.education,
    skills: frontend.skills.map(s => ({ category: s.category, items: s.items })),
    languages: frontend.languages,
    projects: frontend.projects,
    hobbies: frontend.hobbies,
    career_compass: frontend.careerCompass,
  } as any;
};

type TabId = "personal" | "experiences" | "education" | "skills" | "projects" | "career" | "assistant";

export default function ProfilePage() {
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [activeTab, setActiveTab] = useState<TabId>("personal");
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">("idle");
  const hasUnsavedChanges = useAppStore(state => state.hasUnsavedChanges);
  const setHasUnsavedChanges = useAppStore(state => state.setHasUnsavedChanges);
  
  // CV Import states
  const [showImportModal, setShowImportModal] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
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
      career: lang === "fr" ? "Ma Recherche" : "My Search",
      assistant: lang === "fr" ? "Assistant IA" : "AI Assistant",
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
    { id: "career", label: t.tabs.career, icon: <Compass className="w-4 h-4" /> },
    { id: "assistant", label: t.tabs.assistant, icon: <Wand2 className="w-4 h-4" /> },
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
    if (!hasUnsavedChanges) return;

    const saveTimeout = setTimeout(() => {
      saveProfile();
    }, 2000);

    return () => clearTimeout(saveTimeout);
  }, [profile, hasUnsavedChanges]);

  // Toast auto-dismiss
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const loadProfile = async () => {
    setLoading(true);
    // Load localStorage early so we can merge careerCompass if needed
    let localCareerCompass: CareerCompassData | null = null;
    const localProfile = localStorage.getItem("user-profile");
    if (localProfile) {
      try {
        const parsed = JSON.parse(localProfile);
        if (parsed.careerCompass) localCareerCompass = parsed.careerCompass;
      } catch { /* ignore */ }
    }

    try {
      const response = await fetch("http://localhost:8000/profile");
      if (response.ok) {
        const data = await response.json();
        if (data && Object.keys(data).length > 0) {
          const adapted = adaptBackendToFrontend(data);
          // Merge: if backend didn't return career_compass, use localStorage version
          if (!(data as any).career_compass && localCareerCompass) {
            adapted.careerCompass = localCareerCompass;
          }
          setProfile(adapted);
        }
      }
    } catch {
      if (localProfile) {
        try {
          setProfile({ ...DEFAULT_PROFILE, ...JSON.parse(localProfile) });
        } catch { /* ignore malformed local profile */ }
      }
    } finally {
      setLoading(false);
    }
  };

  // Silent reload — updates profile data without showing loading spinner
  // Used when the AI assistant validates a proposal, so the chat isn't unmounted
  const silentReloadProfile = async () => {
    try {
      const response = await fetch("http://localhost:8000/profile");
      if (response.ok) {
        const data = await response.json();
        if (data && Object.keys(data).length > 0) {
          const adapted = adaptBackendToFrontend(data);
          setProfile(adapted);
        }
      }
    } catch { /* non-blocking */ }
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
        setHasUnsavedChanges(false);
      } else {
        setSaveStatus("error");
        setHasUnsavedChanges(false);
      }
    } catch {
      setToast({ message: t.saveError, type: "error" });
    } finally {
      setSaving(false);
      setTimeout(() => setSaveStatus("idle"), 2000);
    }
  };

  const updateProfile = useCallback(<K extends keyof ProfileData>(key: K, value: ProfileData[K]) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
    setHasUnsavedChanges(true);
  }, [setHasUnsavedChanges]);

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
        setHasUnsavedChanges(false);
      } else {
        setToast({ message: t.importError, type: "error" });
      }
    } catch {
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
    <div className={activeTab === "assistant" ? "h-full overflow-hidden bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex flex-col" : "min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 md:p-6"}>
      <div className={activeTab === "assistant" ? "flex flex-col flex-1 min-h-0 px-4 pt-4" : "max-w-7xl mx-auto"}>
        {/* Header */}
        <div className={activeTab === "assistant" ? "mb-2 flex-shrink-0" : "mb-6"}>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center gap-2">
                <User className="w-7 h-7 text-purple-400" />
                {t.title}
              </h1>
              <p className="text-white/60 mt-1">{t.subtitle}</p>
            </div>

            {/* Document Drawer Trigger */}
            <button
              onClick={() => setIsDrawerOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 transition-all text-sm font-medium"
            >
              <Paperclip className="w-4 h-4 text-purple-400" />
              {lang === "fr" ? "Gérer mes documents" : "Manage My Documents"}
            </button>
          </div>
        </div>

        {/* CV Import Zone - only show for empty profiles (onboarding) */}
        {isProfileEmpty && activeTab !== "assistant" && activeTab !== "career" && (
          <div className={`mb-6 relative overflow-hidden rounded-2xl border-2 border-dashed transition-all ${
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
        )}

        {/* Main content */}
        <div className={activeTab === "assistant" ? "flex-1 min-h-0 flex flex-col" : "grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-6"}>
          {/* Form content */}
          <div className={activeTab === "assistant" ? "flex-1 min-h-0 flex flex-col" : "space-y-6"}>
            {/* Tab Navigation */}
            <div className="flex flex-wrap gap-2 bg-black/20 backdrop-blur-xl rounded-xl p-2 border border-white/10 flex-shrink-0">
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
            <div className={activeTab === "assistant" ? "flex-1 min-h-0" : "min-h-[500px]"}>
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

              {activeTab === "career" && (
                <CareerWidgets
                  data={profile.careerCompass}
                  onChange={(d: CareerCompassData) => updateProfile("careerCompass", d)}
                  lang={lang}
                />
              )}

              <div className={activeTab !== "assistant" ? "hidden" : "h-full"}>
                <ProfileAIAssistant
                  lang={lang}
                  onProfileUpdated={() => silentReloadProfile()}
                />
              </div>
            </div>
          </div>

          {/* AI Readiness Sidebar — visible on xl+ screens */}
          {activeTab !== "assistant" && (
            <div className="hidden xl:block">
              <AIReadinessWidget
                profile={{
                  personal: {
                    fullName: profile.personal.fullName,
                    email: profile.personal.email,
                    phone: profile.personal.phone,
                    location: profile.personal.location,
                    linkedin: profile.personal.linkedin,
                    portfolio: profile.personal.portfolio,
                    availability: profile.personal.availability,
                  },
                  experiences: profile.experiences,
                  education: profile.education,
                  skills: profile.skills,
                  languages: profile.languages,
                  projects: profile.projects,
                  hobbies: profile.hobbies,
                }}
                lang={lang}
                onNavigate={(section) => {
                  const tabMap: Record<string, string> = {
                    personal: "personal",
                    experiences: "experiences",
                    education: "education",
                    skills: "skills",
                    languages: "skills",
                    projects: "projects",
                    hobbies: "projects",
                  };
                  setActiveTab((tabMap[section] ?? section) as typeof activeTab);
                }}
              />
            </div>
          )}
        </div>

        {/* Document Drawer */}
        <Dialog.Root open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
            <Dialog.Content className="fixed right-0 top-0 bottom-0 z-[100] w-full max-w-sm bg-background/95 backdrop-blur-sm border-l border-white/10 shadow-2xl p-6 overflow-y-auto data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right focus:outline-none flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <Dialog.Title className="text-lg font-bold text-white flex items-center gap-2">
                  <Paperclip className="w-5 h-5 text-purple-400" />
                  {lang === "fr" ? "Mes Documents" : "My Documents"}
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </Dialog.Close>
              </div>
              
              <div className="flex-1">
                <DocScannerWidget lang={lang} />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {/* Data Management Section */}
        {activeTab !== "assistant" && (
          <ProfileDataManagement 
            lang={lang} 
            onImportSuccess={() => {
              loadProfile();
              setToast({ message: "Profil importé avec succès !", type: "success" });
            }} 
          />
        )}
      </div>
      
      {/* Sticky Bottom Save Bar */}
      {activeTab !== "assistant" && (
        <div className="sticky bottom-0 z-40 w-full p-4 bg-slate-900/80 backdrop-blur-md border-t border-white/10 flex justify-end mt-8 shadow-[0_-10px_30px_rgba(0,0,0,0.5)]">
            <button
              onClick={saveProfile}
              disabled={saving || !hasUnsavedChanges}
              className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all ${
                saveStatus === "saved"
                  ? "bg-green-600 text-white"
                  : saveStatus === "error"
                  ? "bg-red-600 text-white"
                  : hasUnsavedChanges
                  ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:opacity-90 hover:shadow-lg hover:-translate-y-0.5"
                  : "bg-white/10 text-white/50 cursor-not-allowed"
              }`}
            >
              {saving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {t.saving}
                </>
              ) : saveStatus === "saved" ? (
                <>
                  <CheckCircle className="w-5 h-5" />
                  {t.saved}
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  {hasUnsavedChanges && (
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse relative">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75 animate-ping"></span>
                    </span>
                  )}
                  {hasUnsavedChanges 
                    ? (lang === "fr" ? "Sauvegarder les modifications" : "Save modifications")
                    : t.save}
                </>
              )}
            </button>
        </div>
      )}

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