"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { GraduationCap, Plus, Trash2 } from "lucide-react";

interface Education {
  id: string;
  degree: string;
  school: string;
  year: string;
  description: string;
}

interface ProfileEducationProps {
  data: Education[];
  onChange: (data: Education[]) => void;
  lang: "fr" | "en";
}

export default function ProfileEducation({ data, onChange, lang }: ProfileEducationProps) {
  const t = {
    title: lang === "fr" ? "Formation" : "Education",
    degree: lang === "fr" ? "Diplôme" : "Degree",
    school: lang === "fr" ? "Établissement" : "School/University",
    year: lang === "fr" ? "Année" : "Year",
    description: lang === "fr" ? "Description (optionnel)" : "Description (optional)",
    descriptionPlaceholder: lang === "fr" 
      ? "Mention, spécialisation, projets notables..." 
      : "Honors, specialization, notable projects...",
    addEducation: lang === "fr" ? "Ajouter une formation" : "Add Education",
    remove: lang === "fr" ? "Supprimer" : "Remove",
    emptyState: lang === "fr" 
      ? "Aucune formation ajoutée. Cliquez sur le bouton ci-dessous pour commencer."
      : "No education added. Click the button below to get started.",
  };

  const generateId = () => Math.random().toString(36).substr(2, 9);

  const addEducation = () => {
    const newEducation: Education = {
      id: generateId(),
      degree: "",
      school: "",
      year: "",
      description: "",
    };
    onChange([...data, newEducation]);
  };

  const removeEducation = (id: string) => {
    onChange(data.filter((edu) => edu.id !== id));
  };

  const updateEducation = (id: string, field: keyof Education, value: string) => {
    onChange(
      data.map((edu) =>
        edu.id === id ? { ...edu, [field]: value } : edu
      )
    );
  };

  return (
    <Card className="bg-black/40 backdrop-blur-xl border-white/10">
      <CardHeader>
        <CardTitle className="text-white flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-purple-400" />
          {t.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {data.length === 0 ? (
          <div className="text-center py-8 text-white/50 italic">
            {t.emptyState}
          </div>
        ) : (
          <div className="space-y-6">
            {data.map((edu, index) => (
              <div
                key={edu.id}
                className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4 relative group"
              >
                {/* Education number badge */}
                <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 flex items-center justify-center text-white font-bold text-sm shadow-lg">
                  {index + 1}
                </div>

                {/* Remove button */}
                <button
                  onClick={() => removeEducation(edu.id)}
                  className="absolute top-2 right-2 p-2 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
                  title={t.remove}
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  {/* Degree */}
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-white/80">{t.degree} *</Label>
                    <Input
                      value={edu.degree || ""}
                      onChange={(e) => updateEducation(edu.id, "degree", e.target.value)}
                      placeholder={lang === "fr" ? "Master Informatique" : "Computer Science MSc"}
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                    />
                  </div>

                  {/* Year */}
                  <div className="space-y-2">
                    <Label className="text-white/80">{t.year}</Label>
                    <Input
                      value={edu.year || ""}
                      onChange={(e) => updateEducation(edu.id, "year", e.target.value)}
                      placeholder="2020"
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                    />
                  </div>

                  {/* School */}
                  <div className="space-y-2 md:col-span-3">
                    <Label className="text-white/80">{t.school} *</Label>
                    <Input
                      value={edu.school || ""}
                      onChange={(e) => updateEducation(edu.id, "school", e.target.value)}
                      placeholder={lang === "fr" ? "Université Paris-Saclay" : "Stanford University"}
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                    />
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label className="text-white/80">{t.description}</Label>
                  <Textarea
                    value={edu.description || ""}
                    onChange={(e) => updateEducation(edu.id, "description", e.target.value)}
                    placeholder={t.descriptionPlaceholder}
                    rows={2}
                    className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 resize-none"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add button */}
        <Button
          onClick={addEducation}
          variant="ghost"
          className="w-full border-2 border-dashed border-white/20 text-white/60 hover:text-white hover:border-purple-400 hover:bg-purple-400/10 py-6"
        >
          <Plus className="w-5 h-5 mr-2" />
          {t.addEducation}
        </Button>
      </CardContent>
    </Card>
  );
}

export type { Education };
