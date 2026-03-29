"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Briefcase, Plus, Trash2, Calendar, GripVertical, AlertTriangle } from "lucide-react";

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// ── Types ────────────────────────────────────────────────────────────────────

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

// ── Sortable Card ────────────────────────────────────────────────────────────

interface SortableExperienceCardProps {
  exp: Experience;
  index: number;
  lang: "fr" | "en";
  t: ReturnType<typeof useTranslations>;
  onUpdate: (id: string, field: keyof Experience, value: string | boolean) => void;
  onRemove: (id: string) => void;
}

function SortableExperienceCard({ exp, index, lang, t, onUpdate, onRemove }: SortableExperienceCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: exp.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.8 : 1,
  };

  const datesMissing = !exp.startDate && !exp.current;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`p-5 rounded-xl bg-white/5 border space-y-4 relative group ${
        isDragging ? "border-purple-500/40 shadow-lg shadow-purple-500/10" : "border-white/10"
      }`}
    >
      {/* Header with grip, badge and remove button */}
      <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-2">
        <div className="flex items-center gap-3">
          {/* Grip handle — always visible */}
          <button
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-300 transition-colors touch-none"
            title={lang === "fr" ? "Réordonner" : "Reorder"}
          >
            <GripVertical className="w-5 h-5" />
          </button>
          <div className="w-8 h-8 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 flex items-center justify-center text-white font-bold text-sm shadow-lg">
            {index + 1}
          </div>
          <span className="text-white/60 font-medium text-sm tracking-wide">
            {lang === "fr" ? "Expérience" : "Experience"}
          </span>
          {/* Date warning badge */}
          {datesMissing && (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/25">
              <AlertTriangle className="w-3 h-3" />
              {t.datesMissing}
            </span>
          )}
        </div>

        {/* Remove button */}
        <button
          onClick={() => onRemove(exp.id)}
          className="p-1.5 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
          title={t.remove}
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        {/* Company */}
        <div className="space-y-2">
          <Label className="text-white/80">{t.company} *</Label>
          <Input
            value={exp.company || ""}
            onChange={(e) => onUpdate(exp.id, "company", e.target.value)}
            placeholder="Google, Microsoft, etc."
            className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
          />
        </div>

        {/* Position */}
        <div className="space-y-2">
          <Label className="text-white/80">{t.position} *</Label>
          <Input
            value={exp.position || ""}
            onChange={(e) => onUpdate(exp.id, "position", e.target.value)}
            placeholder={lang === "fr" ? "Développeur Senior" : "Senior Developer"}
            className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
          />
        </div>

        {/* Start Date */}
        <div className="space-y-2">
          <Label className="text-white/80 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-purple-400" />
            {t.startDate}
            {!exp.startDate && (
              <span className="text-amber-400 text-[10px] font-bold">⚠ {t.required}</span>
            )}
          </Label>
          <Input
            type="date"
            value={exp.startDate || ""}
            onChange={(e) => onUpdate(exp.id, "startDate", e.target.value)}
            className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 [color-scheme:dark]"
          />
        </div>

        {/* End Date */}
        <div className="space-y-2">
          <Label className="text-white/80 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-purple-400" />
            {t.endDate}
            {!exp.endDate && !exp.current && (
              <span className="text-amber-400 text-[10px] font-bold">⚠ {t.required}</span>
            )}
          </Label>
          <div className="space-y-2">
            <Input
              type="date"
              value={exp.endDate || ""}
              onChange={(e) => onUpdate(exp.id, "endDate", e.target.value)}
              disabled={exp.current}
              className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 disabled:opacity-50 [color-scheme:dark]"
            />
            <label className="flex items-center gap-2 text-sm text-white/70 cursor-pointer">
              <input
                type="checkbox"
                checked={exp.current}
                onChange={(e) => {
                  onUpdate(exp.id, "current", e.target.checked);
                  if (e.target.checked) {
                    onUpdate(exp.id, "endDate", "");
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
          onChange={(e) => onUpdate(exp.id, "description", e.target.value)}
          placeholder={t.descriptionPlaceholder}
          rows={4}
          className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 resize-none"
        />
      </div>
    </div>
  );
}

// ── Translations helper ──────────────────────────────────────────────────────

function useTranslations(lang: "fr" | "en") {
  return {
    title: lang === "fr" ? "Expériences Professionnelles" : "Professional Experience",
    company: lang === "fr" ? "Entreprise" : "Company",
    position: lang === "fr" ? "Poste" : "Position",
    startDate: lang === "fr" ? "Date de début" : "Start Date",
    endDate: lang === "fr" ? "Date de fin" : "End Date",
    current: lang === "fr" ? "Poste actuel" : "Current position",
    description: lang === "fr" ? "Description" : "Description",
    descriptionPlaceholder:
      lang === "fr"
        ? "Décrivez vos responsabilités et accomplissements..."
        : "Describe your responsibilities and achievements...",
    addExperience: lang === "fr" ? "Ajouter une expérience" : "Add Experience",
    remove: lang === "fr" ? "Supprimer" : "Remove",
    emptyState:
      lang === "fr"
        ? "Aucune expérience ajoutée. Cliquez sur le bouton ci-dessous pour commencer."
        : "No experience added. Click the button below to get started.",
    required: lang === "fr" ? "Requis" : "Required",
    datesMissing: lang === "fr" ? "Dates manquantes" : "Dates missing",
  };
}

// ── Main Component ───────────────────────────────────────────────────────────

export default function ProfileExperiences({ data, onChange, lang }: ProfileExperiencesProps) {
  const t = useTranslations(lang);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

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
      data.map((exp) => (exp.id === id ? { ...exp, [field]: value } : exp))
    );
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = data.findIndex((e) => e.id === active.id);
    const newIndex = data.findIndex((e) => e.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      onChange(arrayMove(data, oldIndex, newIndex));
    }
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
          <div className="text-center py-8 text-white/50 italic">{t.emptyState}</div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={data.map((e) => e.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-6">
                {data.map((exp, index) => (
                  <SortableExperienceCard
                    key={exp.id}
                    exp={exp}
                    index={index}
                    lang={lang}
                    t={t}
                    onUpdate={updateExperience}
                    onRemove={removeExperience}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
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
