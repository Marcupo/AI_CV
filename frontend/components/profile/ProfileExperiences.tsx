"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Briefcase, Plus, Trash2, Calendar } from "lucide-react";

interface Experience {
  id: string;
  company: string;
  position: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

interface ProfileExperiencesProps {
  data: Experience[];
  onChange: (data: Experience[]) => void;
  lang: "fr" | "en";
}

export default function ProfileExperiences({ data, onChange, lang }: ProfileExperiencesProps) {
  const t = {
    title: lang === "fr" ? "Expériences Professionnelles" : "Professional Experience",
    company: lang === "fr" ? "Entreprise" : "Company",
    position: lang === "fr" ? "Poste" : "Position",
    startDate: lang === "fr" ? "Date de début" : "Start Date",
    endDate: lang === "fr" ? "Date de fin" : "End Date",
    current: lang === "fr" ? "Poste actuel" : "Current position",
    description: lang === "fr" ? "Description" : "Description",
    descriptionPlaceholder: lang === "fr" 
      ? "Décrivez vos responsabilités et accomplissements..." 
      : "Describe your responsibilities and achievements...",
    addExperience: lang === "fr" ? "Ajouter une expérience" : "Add Experience",
    remove: lang === "fr" ? "Supprimer" : "Remove",
    emptyState: lang === "fr" 
      ? "Aucune expérience ajoutée. Cliquez sur le bouton ci-dessous pour commencer."
      : "No experience added. Click the button below to get started.",
  };

  const generateId = () => Math.random().toString(36).substr(2, 9);

  const addExperience = () => {
    const newExperience: Experience = {
      id: generateId(),
      company: "",
      position: "",
      startDate: "",
      endDate: "",
      current: false,
      description: "",
    };
    onChange([...data, newExperience]);
  };

  const removeExperience = (id: string) => {
    onChange(data.filter((exp) => exp.id !== id));
  };

  const updateExperience = (id: string, field: keyof Experience, value: string | boolean) => {
    onChange(
      data.map((exp) =>
        exp.id === id ? { ...exp, [field]: value } : exp
      )
    );
  };

  return (
    <Card className="bg-black/40 backdrop-blur-xl border-white/10">
      <CardHeader>
        <CardTitle className="text-white flex items-center gap-2">
          <Briefcase className="w-5 h-5 text-purple-400" />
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
            {data.map((exp, index) => (
              <div
                key={exp.id || `exp-${index}`}
                className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4 relative group"
              >
                {/* Experience number badge */}
                <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 flex items-center justify-center text-white font-bold text-sm shadow-lg">
                  {index + 1}
                </div>

                {/* Remove button */}
                <button
                  onClick={() => removeExperience(exp.id)}
                  className="absolute top-2 right-2 p-2 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
                  title={t.remove}
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {/* Company */}
                  <div className="space-y-2">
                    <Label className="text-white/80">{t.company} *</Label>
                    <Input
                      value={exp.company || ""}
                      onChange={(e) => updateExperience(exp.id, "company", e.target.value)}
                      placeholder="Google, Microsoft, etc."
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                    />
                  </div>

                  {/* Position */}
                  <div className="space-y-2">
                    <Label className="text-white/80">{t.position} *</Label>
                    <Input
                      value={exp.position || ""}
                      onChange={(e) => updateExperience(exp.id, "position", e.target.value)}
                      placeholder={lang === "fr" ? "Développeur Senior" : "Senior Developer"}
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                    />
                  </div>

                  {/* Start Date */}
                  <div className="space-y-2">
                    <Label className="text-white/80 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-purple-400" />
                      {t.startDate}
                    </Label>
                    <Input
                      type="month"
                      value={exp.startDate || ""}
                      onChange={(e) => updateExperience(exp.id, "startDate", e.target.value)}
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                    />
                  </div>

                  {/* End Date */}
                  <div className="space-y-2">
                    <Label className="text-white/80 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-purple-400" />
                      {t.endDate}
                    </Label>
                    <div className="space-y-2">
                      <Input
                        type="month"
                        value={exp.endDate || ""}
                        onChange={(e) => updateExperience(exp.id, "endDate", e.target.value)}
                        disabled={exp.current}
                        className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 disabled:opacity-50"
                      />
                      <label className="flex items-center gap-2 text-sm text-white/70 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={exp.current}
                          onChange={(e) => {
                            updateExperience(exp.id, "current", e.target.checked);
                            if (e.target.checked) {
                              updateExperience(exp.id, "endDate", "");
                            }
                          }}
                          className="rounded border-white/20 bg-white/10 text-purple-500 focus:ring-purple-400"
                        />
                        {t.current}
                      </label>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label className="text-white/80">{t.description}</Label>
                  <Textarea
                    value={exp.description || ""}
                    onChange={(e) => updateExperience(exp.id, "description", e.target.value)}
                    placeholder={t.descriptionPlaceholder}
                    rows={4}
                    className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 resize-none"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add button */}
        <Button
          onClick={addExperience}
          variant="ghost"
          className="w-full border-2 border-dashed border-white/20 text-white/60 hover:text-white hover:border-purple-400 hover:bg-purple-400/10 py-6"
        >
          <Plus className="w-5 h-5 mr-2" />
          {t.addExperience}
        </Button>
      </CardContent>
    </Card>
  );
}

export type { Experience };
