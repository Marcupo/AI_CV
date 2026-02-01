"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FolderKanban, Heart, Plus, Trash2, X, Link as LinkIcon } from "lucide-react";

interface Project {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  url: string;
}

interface Hobby {
  id: string;
  name: string;
  description: string;
}

interface ProfileProjectsHobbiesProps {
  projects: Project[];
  hobbies: Hobby[];
  onProjectsChange: (data: Project[]) => void;
  onHobbiesChange: (data: Hobby[]) => void;
  lang: "fr" | "en";
}

export default function ProfileProjectsHobbies({
  projects,
  hobbies,
  onProjectsChange,
  onHobbiesChange,
  lang,
}: ProfileProjectsHobbiesProps) {
  const [newTechInput, setNewTechInput] = useState<Record<string, string>>({});

  const t = {
    projectsTitle: lang === "fr" ? "Projets" : "Projects",
    hobbiesTitle: lang === "fr" ? "Centres d'intérêt" : "Hobbies & Interests",
    projectName: lang === "fr" ? "Nom du projet" : "Project Name",
    projectDesc: lang === "fr" ? "Description" : "Description",
    projectTech: lang === "fr" ? "Technologies" : "Technologies",
    projectUrl: lang === "fr" ? "Lien (optionnel)" : "Link (optional)",
    addProject: lang === "fr" ? "Ajouter un projet" : "Add Project",
    addTech: lang === "fr" ? "Ajouter une techno" : "Add tech",
    hobbyName: lang === "fr" ? "Centre d'intérêt" : "Hobby/Interest",
    hobbyDesc: lang === "fr" ? "Description (optionnel)" : "Description (optional)",
    addHobby: lang === "fr" ? "Ajouter un centre d'intérêt" : "Add Hobby",
    remove: lang === "fr" ? "Supprimer" : "Remove",
    emptyProjects: lang === "fr"
      ? "Partagez vos projets personnels, open-source ou professionnels."
      : "Share your personal, open-source, or professional projects.",
    emptyHobbies: lang === "fr"
      ? "Vos centres d'intérêt peuvent faire la différence !"
      : "Your hobbies can make a difference!",
  };

  const generateId = () => Math.random().toString(36).substr(2, 9);

  // Projects functions
  const addProject = () => {
    const newProject: Project = {
      id: generateId(),
      name: "",
      description: "",
      technologies: [],
      url: "",
    };
    onProjectsChange([...projects, newProject]);
  };

  const removeProject = (id: string) => {
    onProjectsChange(projects.filter((p) => p.id !== id));
  };

  const updateProject = (id: string, field: keyof Project, value: string | string[]) => {
    onProjectsChange(
      projects.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  const addTechnology = (projectId: string) => {
    const value = newTechInput[projectId]?.trim();
    if (!value) return;

    const project = projects.find((p) => p.id === projectId);
    if (project) {
      updateProject(projectId, "technologies", [...project.technologies, value]);
      setNewTechInput({ ...newTechInput, [projectId]: "" });
    }
  };

  const removeTechnology = (projectId: string, techIndex: number) => {
    const project = projects.find((p) => p.id === projectId);
    if (project) {
      updateProject(
        projectId,
        "technologies",
        project.technologies.filter((_, i) => i !== techIndex)
      );
    }
  };

  // Hobbies functions
  const addHobby = () => {
    const newHobby: Hobby = {
      id: generateId(),
      name: "",
      description: "",
    };
    onHobbiesChange([...hobbies, newHobby]);
  };

  const removeHobby = (id: string) => {
    onHobbiesChange(hobbies.filter((h) => h.id !== id));
  };

  const updateHobby = (id: string, field: keyof Hobby, value: string) => {
    onHobbiesChange(
      hobbies.map((h) => (h.id === id ? { ...h, [field]: value } : h))
    );
  };

  return (
    <div className="space-y-6">
      {/* Projects Section */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-purple-400" />
            {t.projectsTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {projects.length === 0 ? (
            <div className="text-center py-6 text-white/50 italic">
              {t.emptyProjects}
            </div>
          ) : (
            <div className="space-y-6">
              {projects.map((project, index) => (
                <div
                  key={project.id}
                  className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4 relative group"
                >
                  {/* Project number badge */}
                  <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 flex items-center justify-center text-white font-bold text-sm shadow-lg">
                    {index + 1}
                  </div>

                  {/* Remove button */}
                  <button
                    onClick={() => removeProject(project.id)}
                    className="absolute top-2 right-2 p-2 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
                    title={t.remove}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    {/* Project name */}
                    <div className="space-y-2">
                      <Label className="text-white/80">{t.projectName} *</Label>
                      <Input
                        value={project.name || ""}
                        onChange={(e) => updateProject(project.id, "name", e.target.value)}
                        placeholder={lang === "fr" ? "Mon Super Projet" : "My Awesome Project"}
                        className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                      />
                    </div>

                    {/* Project URL */}
                    <div className="space-y-2">
                      <Label className="text-white/80 flex items-center gap-2">
                        <LinkIcon className="w-4 h-4 text-purple-400" />
                        {t.projectUrl}
                      </Label>
                      <Input
                        value={project.url || ""}
                        onChange={(e) => updateProject(project.id, "url", e.target.value)}
                        placeholder="https://github.com/..."
                        className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-2">
                    <Label className="text-white/80">{t.projectDesc}</Label>
                    <Textarea
                      value={project.description || ""}
                      onChange={(e) => updateProject(project.id, "description", e.target.value)}
                      placeholder={
                        lang === "fr"
                          ? "Décrivez votre projet, son objectif et vos contributions..."
                          : "Describe your project, its goal, and your contributions..."
                      }
                      rows={3}
                      className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 resize-none"
                    />
                  </div>

                  {/* Technologies */}
                  <div className="space-y-2">
                    <Label className="text-white/80">{t.projectTech}</Label>
                    <div className="flex flex-wrap gap-2 mb-2">
                      {project.technologies.map((tech, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-3 py-1 bg-cyan-500/20 text-cyan-300 rounded-full text-sm"
                        >
                          {tech}
                          <button
                            onClick={() => removeTechnology(project.id, idx)}
                            className="ml-1 text-cyan-400 hover:text-red-400 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={newTechInput[project.id] || ""}
                        onChange={(e) =>
                          setNewTechInput({ ...newTechInput, [project.id]: e.target.value })
                        }
                        placeholder={t.addTech}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addTechnology(project.id);
                          }
                        }}
                        className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 text-sm"
                      />
                      <Button
                        onClick={() => addTechnology(project.id)}
                        size="sm"
                        className="bg-cyan-600 hover:bg-cyan-700"
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add project button */}
          <Button
            onClick={addProject}
            variant="ghost"
            className="w-full border-2 border-dashed border-white/20 text-white/60 hover:text-white hover:border-purple-400 hover:bg-purple-400/10 py-6"
          >
            <Plus className="w-5 h-5 mr-2" />
            {t.addProject}
          </Button>
        </CardContent>
      </Card>

      {/* Hobbies Section */}
      <Card className="bg-black/40 backdrop-blur-xl border-white/10">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Heart className="w-5 h-5 text-purple-400" />
            {t.hobbiesTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {hobbies.length === 0 ? (
            <div className="text-center py-6 text-white/50 italic">
              {t.emptyHobbies}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {hobbies.map((hobby) => (
                <div
                  key={hobby.id}
                  className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3 relative group"
                >
                  {/* Remove button */}
                  <button
                    onClick={() => removeHobby(hobby.id)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
                    title={t.remove}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>

                  <Input
                    value={hobby.name || ""}
                    onChange={(e) => updateHobby(hobby.id, "name", e.target.value)}
                    placeholder={t.hobbyName}
                    className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
                  />
                  <Input
                    value={hobby.description || ""}
                    onChange={(e) => updateHobby(hobby.id, "description", e.target.value)}
                    placeholder={t.hobbyDesc}
                    className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 text-sm"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Add hobby button */}
          <Button
            onClick={addHobby}
            variant="ghost"
            className="w-full border-2 border-dashed border-white/20 text-white/60 hover:text-white hover:border-purple-400 hover:bg-purple-400/10 py-4"
          >
            <Plus className="w-5 h-5 mr-2" />
            {t.addHobby}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export type { Project, Hobby };
