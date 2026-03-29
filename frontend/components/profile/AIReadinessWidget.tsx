"use client";

import { Sparkles, User, Briefcase, GraduationCap, Wrench, Languages, FolderKanban, Heart, AlertCircle, CheckCircle2, ArrowRight } from "lucide-react";

interface ProfileData {
  personal: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    portfolio: string;
    availability: string;
  };
  experiences: Array<{ id: string; company: string; position: string; description: string }>;
  education: Array<{ id: string; degree: string; school: string }>;
  skills: Array<{ id: string; category: string; items: string[] }>;
  languages: Array<{ id: string; language: string; level: string }>;
  projects: Array<{ id: string; name: string; description: string }>;
  hobbies: Array<{ id: string; name: string }>;
}

interface AIReadinessWidgetProps {
  profile: ProfileData;
  lang: "fr" | "en";
  onNavigate?: (section: string) => void;
}

interface SectionScore {
  sectionKey: string;
  name: string;
  icon: React.ReactNode;
  score: number;
  maxScore: number;
  tip: string;
}

export default function AIReadinessWidget({ profile, lang, onNavigate }: AIReadinessWidgetProps) {
  const t = {
    title: lang === "fr" ? "Prêt pour l'IA" : "AI Readiness",
    score: lang === "fr" ? "Score de profil" : "Profile Score",
    tips: lang === "fr" ? "Conseils IA" : "AI Tips",
    nextSteps: lang === "fr" ? "Prochaines étapes" : "Next Steps",
    personal: lang === "fr" ? "Infos perso" : "Personal",
    experiences: lang === "fr" ? "Expériences" : "Experiences",
    education: lang === "fr" ? "Formation" : "Education",
    skills: lang === "fr" ? "Compétences" : "Skills",
    languages: lang === "fr" ? "Langues" : "Languages",
    projects: lang === "fr" ? "Projets" : "Projects",
    hobbies: lang === "fr" ? "Intérêts" : "Hobbies",
    excellent: lang === "fr" ? "Excellent ! Votre profil est complet." : "Excellent! Your profile is complete.",
    tipPersonal: lang === "fr" 
      ? "Complétez vos informations personnelles (nom, email)."
      : "Complete your personal information (name, email).",
    tipExperiences: lang === "fr"
      ? "Ajoutez au moins une expérience avec une description détaillée."
      : "Add at least one experience with a detailed description.",
    tipEducation: lang === "fr"
      ? "Ajoutez votre formation pour renforcer votre profil."
      : "Add your education to strengthen your profile.",
    tipSkills: lang === "fr"
      ? "Ajoutez vos compétences pour aider l'IA à matcher les mots-clés du job."
      : "Add your skills to help AI match job keywords.",
    tipLanguages: lang === "fr"
      ? "Indiquez vos langues pour les postes internationaux."
      : "Add your languages for international positions.",
    tipProjects: lang === "fr"
      ? "Les projets personnels démontrent votre initiative."
      : "Personal projects demonstrate your initiative.",
    tipHobbies: lang === "fr"
      ? "Les centres d'intérêt peuvent faire la différence !"
      : "Hobbies can make a difference!",
  };

  // Calculate section scores
  const calculateSections = (): SectionScore[] => {
    const sections: SectionScore[] = [];

    // Null-safe access to profile arrays
    const experiences = profile.experiences || [];
    const education = profile.education || [];
    const skills = profile.skills || [];
    const languages = profile.languages || [];
    const projects = profile.projects || [];
    const hobbies = profile.hobbies || [];
    const personal = profile.personal || { fullName: "", email: "" };

    // Personal (20%)
    const personalFilled = [
      personal.fullName,
      personal.email,
    ].filter(Boolean).length;
    sections.push({
      sectionKey: "personal",
      name: t.personal,
      icon: <User className="w-4 h-4" />,
      score: personalFilled >= 2 ? 20 : personalFilled * 10,
      maxScore: 20,
      tip: t.tipPersonal,
    });

    // Experiences (25%)
    const hasDetailedExp = experiences.some(
      (e) => e.company && e.position && e.description && e.description.length > 50
    );
    const expScore = hasDetailedExp ? 25 : experiences.length > 0 ? 15 : 0;
    sections.push({
      sectionKey: "experiences",
      name: t.experiences,
      icon: <Briefcase className="w-4 h-4" />,
      score: expScore,
      maxScore: 25,
      tip: t.tipExperiences,
    });

    // Education (15%)
    const eduScore = education.length > 0 ? 15 : 0;
    sections.push({
      sectionKey: "education",
      name: t.education,
      icon: <GraduationCap className="w-4 h-4" />,
      score: eduScore,
      maxScore: 15,
      tip: t.tipEducation,
    });

    // Skills (20%)
    const totalSkills = skills.reduce((acc, s) => acc + (s.items?.length || 0), 0);
    const skillScore = totalSkills >= 5 ? 20 : totalSkills >= 3 ? 15 : totalSkills > 0 ? 10 : 0;
    sections.push({
      sectionKey: "skills",
      name: t.skills,
      icon: <Wrench className="w-4 h-4" />,
      score: skillScore,
      maxScore: 20,
      tip: t.tipSkills,
    });

    // Languages (10%)
    const langScore = languages.length > 0 ? 10 : 0;
    sections.push({
      sectionKey: "languages",
      name: t.languages,
      icon: <Languages className="w-4 h-4" />,
      score: langScore,
      maxScore: 10,
      tip: t.tipLanguages,
    });

    // Projects (5%)
    const projScore = projects.length > 0 ? 5 : 0;
    sections.push({
      sectionKey: "projects",
      name: t.projects,
      icon: <FolderKanban className="w-4 h-4" />,
      score: projScore,
      maxScore: 5,
      tip: t.tipProjects,
    });

    // Hobbies (5%)
    const hobbyScore = hobbies.length > 0 ? 5 : 0;
    sections.push({
      sectionKey: "hobbies",
      name: t.hobbies,
      icon: <Heart className="w-4 h-4" />,
      score: hobbyScore,
      maxScore: 5,
      tip: t.tipHobbies,
    });

    return sections;
  };

  const sections = calculateSections();
  const totalScore = sections.reduce((acc, s) => acc + s.score, 0);
  const incompleteSections = sections.filter((s) => s.score < s.maxScore);

  const getScoreColor = (score: number) => {
    if (score >= 80) return "from-green-500 to-emerald-500";
    if (score >= 60) return "from-yellow-500 to-orange-500";
    if (score >= 40) return "from-orange-500 to-red-500";
    return "from-red-500 to-pink-500";
  };

  const getScoreTextColor = (score: number) => {
    if (score >= 80) return "text-green-400";
    if (score >= 60) return "text-yellow-400";
    if (score >= 40) return "text-orange-400";
    return "text-red-400";
  };

  return (
    <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl p-4 space-y-4 sticky top-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="p-2 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <h3 className="text-white font-bold">{t.title}</h3>
      </div>

      {/* Score Circle */}
      <div className="flex justify-center py-4">
        <div className="relative w-32 h-32">
          {/* Background circle */}
          <svg className="w-full h-full transform -rotate-90">
            <circle
              cx="64"
              cy="64"
              r="56"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="8"
              fill="none"
            />
            {/* Progress circle */}
            <circle
              cx="64"
              cy="64"
              r="56"
              stroke="url(#gradient)"
              strokeWidth="8"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${(totalScore / 100) * 352} 352`}
              className="transition-all duration-500"
            />
            <defs>
              <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#ec4899" />
              </linearGradient>
            </defs>
          </svg>
          {/* Score text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-3xl font-bold ${getScoreTextColor(totalScore)}`}>
              {totalScore}%
            </span>
            <span className="text-xs text-white/50">{t.score}</span>
          </div>
        </div>
      </div>

      {/* Section breakdown */}
      <div className="space-y-2">
        {sections.map((section, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className={section.score >= section.maxScore ? "text-green-400" : "text-white/40"}>
              {section.icon}
            </span>
            <span className="text-sm text-white/70 flex-1">{section.name}</span>
            <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${
                  section.score >= section.maxScore
                    ? "from-green-500 to-emerald-500"
                    : "from-purple-500 to-pink-500"
                }`}
                style={{ width: `${(section.score / section.maxScore) * 100}%` }}
              />
            </div>
            {section.score >= section.maxScore ? (
              <CheckCircle2 className="w-4 h-4 text-green-400" />
            ) : (
              <span className="text-xs text-white/40 w-8 text-right">
                {section.score}/{section.maxScore}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Next Steps — Interactive CTAs */}
      {incompleteSections.length > 0 ? (
        <div className="space-y-2 pt-2 border-t border-white/10">
          <h4 className="text-xs uppercase text-white/40 font-semibold flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            {t.nextSteps}
          </h4>
          <div className="space-y-2">
            {incompleteSections.slice(0, 3).map((section, idx) => (
              <button
                key={idx}
                onClick={() => onNavigate?.(section.sectionKey)}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-white/5 hover:bg-purple-500/10 border border-white/10 hover:border-purple-500/30 transition-all text-left group"
              >
                <span className="text-purple-400 group-hover:text-purple-300 flex-shrink-0">
                  {section.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-white/70 group-hover:text-white font-medium block">
                    {section.name}
                  </span>
                  <span className="text-xs text-white/40 block truncate">{section.tip}</span>
                </div>
                <ArrowRight className="w-4 h-4 text-white/30 group-hover:text-purple-400 flex-shrink-0 transition" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="pt-2 border-t border-white/10">
          <div className="flex items-center gap-2 text-green-400 text-sm">
            <CheckCircle2 className="w-4 h-4" />
            {t.excellent}
          </div>
        </div>
      )}
    </div>
  );
}
