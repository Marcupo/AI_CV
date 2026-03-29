"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Wrench, Languages, Plus, Trash2, X } from "lucide-react";

interface Skill {
  id: string;
  category: string;
  items: string[];
}

interface Language {
  id: string;
  language: string;
  level: "native" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
}

interface ProfileSkillsLanguagesProps {
  skills: Skill[];
  languages: Language[];
  onSkillsChange: (data: Skill[]) => void;
  onLanguagesChange: (data: Language[]) => void;
  lang: "fr" | "en";
}

const LANGUAGE_LEVELS = ["native", "A1", "A2", "B1", "B2", "C1", "C2"] as const;

export default function ProfileSkillsLanguages({ 
  skills, 
  languages, 
  onSkillsChange, 
  onLanguagesChange, 
  lang 
}: ProfileSkillsLanguagesProps) {
  const [newSkillInput, setNewSkillInput] = useState<Record<string, string>>({});


  const t = {
    skillsTitle: lang === "fr" ? "Compétences" : "Skills",
    languagesTitle: lang === "fr" ? "Langues" : "Languages",
    category: lang === "fr" ? "Catégorie" : "Category",
    addCategory: lang === "fr" ? "Ajouter une catégorie" : "Add Category",
    addSkill: lang === "fr" ? "Ajouter une compétence" : "Add skill",
    addLanguage: lang === "fr" ? "Ajouter une langue" : "Add Language",
    language: lang === "fr" ? "Langue" : "Language",
    level: lang === "fr" ? "Niveau" : "Level",
    remove: lang === "fr" ? "Supprimer" : "Remove",
    emptySkills: lang === "fr" 
      ? "Ajoutez des catégories de compétences (ex: Frontend, Backend, DevOps...)"
      : "Add skill categories (e.g., Frontend, Backend, DevOps...)",
    emptyLanguages: lang === "fr" 
      ? "Aucune langue ajoutée."
      : "No languages added.",
    levelDescriptions: {
      native: lang === "fr" ? "Langue Maternelle" : "Native",
      A1: lang === "fr" ? "Débutant" : "Beginner",
      A2: lang === "fr" ? "Élémentaire" : "Elementary",
      B1: lang === "fr" ? "Intermédiaire" : "Intermediate",
      B2: lang === "fr" ? "Intermédiaire avancé" : "Upper Intermediate",
      C1: lang === "fr" ? "Avancé" : "Advanced",
      C2: lang === "fr" ? "Maîtrise" : "Proficient",
    },
  };

  const generateId = () => Math.random().toString(36).substr(2, 9);

  // Skills functions
  const addSkillCategory = () => {
    const newCategory: Skill = {
      id: generateId(),
      category: "",
      items: [],
    };
    onSkillsChange([...skills, newCategory]);
  };

  const removeSkillCategory = (id: string) => {
    onSkillsChange(skills.filter((s) => s.id !== id));
  };

  const updateSkillCategory = (id: string, category: string) => {
    onSkillsChange(
      skills.map((s) => (s.id === id ? { ...s, category } : s))
    );
  };

  const addSkillItem = (categoryId: string) => {
    const value = newSkillInput[categoryId]?.trim();
    if (!value) return;
    
    onSkillsChange(
      skills.map((s) =>
        s.id === categoryId ? { ...s, items: [...s.items, value] } : s
      )
    );
    setNewSkillInput({ ...newSkillInput, [categoryId]: "" });
  };

  const removeSkillItem = (categoryId: string, itemIndex: number) => {
    onSkillsChange(
      skills.map((s) =>
        s.id === categoryId
          ? { ...s, items: s.items.filter((_, i) => i !== itemIndex) }
          : s
      )
    );
  };

  // Languages functions
  const addLanguage = () => {
    const newLanguage: Language = {
      id: generateId(),
      language: "",
      level: "B1",
    };
    onLanguagesChange([...languages, newLanguage]);
  };

  const removeLanguage = (id: string) => {
    onLanguagesChange(languages.filter((l) => l.id !== id));
  };

  const updateLanguage = (id: string, field: keyof Language, value: string) => {
    onLanguagesChange(
      languages.map((l) =>
        l.id === id ? { ...l, [field]: value } : l
      )
    );
  };



  return (
    <div className="space-y-6">
      {/* Skills Section */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Wrench className="w-5 h-5 text-purple-400" />
            {t.skillsTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {skills.length === 0 ? (
            <div className="text-center py-6 text-white/50 italic">
              {t.emptySkills}
            </div>
          ) : (
            <div className="space-y-4">
              {skills.map((skill) => (
                <div
                  key={skill.id}
                  className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3 relative group"
                >
                  {/* Remove button */}
                  <button
                    onClick={() => removeSkillCategory(skill.id)}
                    className="absolute top-2 right-2 p-2 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
                    title={t.remove}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  {/* Category name */}
                  <Input
                    value={skill.category || ""}
                    onChange={(e) => updateSkillCategory(skill.id, e.target.value)}
                    placeholder={t.category}
                    className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 font-medium"
                  />

                  <div className="flex flex-wrap gap-2">
                    {(skill.items || []).map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-3 py-1 bg-purple-500/20 text-purple-300 rounded-full text-sm group/tag animate-in zoom-in fade-in duration-300"
                      >
                        {item}
                        <button
                          onClick={() => removeSkillItem(skill.id, idx)}
                          className="ml-1 text-purple-400 hover:text-red-400 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>

                  {/* Add skill input */}
                  <div className="flex gap-2">
                    <Input
                      value={newSkillInput[skill.id] || ""}
                      onChange={(e) => setNewSkillInput({ ...newSkillInput, [skill.id]: e.target.value })}
                      placeholder={t.addSkill}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addSkillItem(skill.id);
                        }
                      }}
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 text-sm"
                    />
                    <Button
                      onClick={() => addSkillItem(skill.id)}
                      size="sm"
                      className="bg-purple-600 hover:bg-purple-700"
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add category button */}
          <Button
            onClick={addSkillCategory}
            variant="ghost"
            className="w-full border-2 border-dashed border-white/20 text-white/60 hover:text-white hover:border-purple-400 hover:bg-purple-400/10 py-4"
          >
            <Plus className="w-5 h-5 mr-2" />
            {t.addCategory}
          </Button>
        </CardContent>
      </Card>

      {/* Languages Section */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Languages className="w-5 h-5 text-purple-400" />
            {t.languagesTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {languages.length === 0 ? (
            <div className="text-center py-6 text-white/50 italic">
              {t.emptyLanguages}
            </div>
          ) : (
            <div className="space-y-4">
              {languages.map((langItem) => (
                <div
                  key={langItem.id}
                  className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4 relative group"
                >
                  {/* Remove button */}
                  <button
                    onClick={() => removeLanguage(langItem.id)}
                    className="absolute top-2 right-2 p-2 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
                    title={t.remove}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Language name */}
                    <div className="space-y-2">
                      <Label className="text-white/80">{t.language}</Label>
                      <Input
                        value={langItem.language || ""}
                        onChange={(e) => updateLanguage(langItem.id, "language", e.target.value)}
                        placeholder={lang === "fr" ? "Anglais, Français..." : "English, French..."}
                        className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                      />
                    </div>

                    {/* Level selector */}
                    <div className="space-y-2">
                      <Label className="text-white/80">{t.level}</Label>
                      <div className="flex gap-1">
                        {LANGUAGE_LEVELS.map((level) => (
                          <button
                            key={level}
                            onClick={() => updateLanguage(langItem.id, "level", level)}
                            className={`flex-1 px-2 py-2 rounded-lg text-xs font-bold transition-all ${
                              langItem.level === level
                                ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg scale-105"
                                : "bg-white/10 text-white/50 hover:bg-white/20 hover:text-white"
                            }`}
                            title={t.levelDescriptions[level]}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                      <p className="text-xs text-white/40 text-center">
                        {t.levelDescriptions[langItem.level]}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add language button */}
          <Button
            onClick={addLanguage}
            variant="ghost"
            className="w-full border-2 border-dashed border-white/20 text-white/60 hover:text-white hover:border-purple-400 hover:bg-purple-400/10 py-4"
          >
            <Plus className="w-5 h-5 mr-2" />
            {t.addLanguage}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export type { Skill, Language };
