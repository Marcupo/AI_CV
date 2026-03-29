"use client";

import { useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { User, Mail, Phone, MapPin, Linkedin, Globe, Camera, Car } from "lucide-react";

interface PersonalInfo {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  portfolio: string;
  availability: "immediate" | "1_month" | "2_months" | "3_months_plus";
  photoUrl?: string;
  gender?: "male" | "female" | "other" | "";
  genderOther?: string;
  birthYear?: number;
  nationality?: string;
  drivingLicenses?: string[];
}

interface ProfilePersonalInfoProps {
  data: PersonalInfo;
  onChange: (data: PersonalInfo) => void;
  lang: "fr" | "en";
}

const DRIVING_LICENSES = ["A", "A1", "B", "BE", "C", "C1", "D", "D1", "F", "G", "M"] as const;

export default function ProfilePersonalInfo({ data, onChange, lang }: ProfilePersonalInfoProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const t = {
    title: lang === "fr" ? "Informations Personnelles" : "Personal Information",
    fullName: lang === "fr" ? "Nom complet" : "Full Name",
    email: lang === "fr" ? "Email" : "Email",
    phone: lang === "fr" ? "Téléphone" : "Phone",
    location: lang === "fr" ? "Localisation" : "Location",
    linkedin: "LinkedIn",
    portfolio: lang === "fr" ? "Portfolio / Site web" : "Portfolio / Website",
    availability: lang === "fr" ? "Disponibilité" : "Availability",
    availabilityOptions: {
      immediate: lang === "fr" ? "Immédiate" : "Immediate",
      "1_month": lang === "fr" ? "1 mois de préavis" : "1 month notice",
      "2_months": lang === "fr" ? "2 mois de préavis" : "2 months notice",
      "3_months_plus": lang === "fr" ? "3+ mois de préavis" : "3+ months notice",
    },
    photo: lang === "fr" ? "Photo" : "Photo",
    photoHint: lang === "fr" ? "Cliquez pour changer" : "Click to change",
    gender: lang === "fr" ? "Genre" : "Gender",
    genderOptions: {
      "": lang === "fr" ? "Non précisé" : "Not specified",
      male: lang === "fr" ? "Homme" : "Male",
      female: lang === "fr" ? "Femme" : "Female",
      other: lang === "fr" ? "Autre" : "Other",
    },
    genderOther: lang === "fr" ? "Précisez" : "Please specify",
    birthYear: lang === "fr" ? "Année de naissance" : "Birth Year",
    nationality: lang === "fr" ? "Nationalité" : "Nationality",
    drivingLicense: lang === "fr" ? "Permis de conduire 🇨🇭" : "Driving License 🇨🇭",
  };

  const handleChange = (field: keyof PersonalInfo, value: any) => {
    onChange({ ...data, [field]: value });
  };

  /* ── Image URL resolver ── */
  const getImageUrl = (path?: string): string | null => {
    if (!path) return null;
    if (path.startsWith("blob:")) return path; // Fresh local preview
    if (path.startsWith("http")) return path;   // Already a full URL
    // Relative path from backend → build full URL with cache-busting
    return `http://localhost:8000/uploads/${path}?t=${Date.now()}`;
  };

  const handlePhotoClick = () => {
    fileInputRef.current?.click();
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);

    // Show instant blob preview while uploading
    const blobPreview = URL.createObjectURL(file);
    handleChange("photoUrl", blobPreview);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("http://localhost:8000/profile/photo", {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const result = await res.json();
        // Save the relative path from backend (e.g. "photos/profile.png")
        // so it persists across refreshes
        const savedPath = result.path || result.photo_path || result.url || blobPreview;
        handleChange("photoUrl", savedPath);
      }
      // If upload fails, keep the blob preview — it'll persist in localStorage
    } catch {
      // Keep blob preview as fallback
    } finally {
      setUploading(false);
    }
  };

  const toggleLicense = (license: string) => {
    const current = data.drivingLicenses || [];
    if (current.includes(license)) {
      handleChange("drivingLicenses", current.filter(l => l !== license));
    } else {
      handleChange("drivingLicenses", [...current, license]);
    }
  };

  return (
    <Card className="bg-black/40 backdrop-blur-xl border-white/10">
      <CardHeader>
        <CardTitle className="text-white flex items-center gap-2">
          <User className="w-5 h-5 text-purple-400" />
          {t.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">

        {/* Photo + Identity Row */}
        <div className="flex items-start gap-6">
          {/* Photo Avatar */}
          <div className="flex-shrink-0">
            <button
              onClick={handlePhotoClick}
              className="group relative w-24 h-24 rounded-full bg-white/10 border-2 border-dashed border-white/20 hover:border-purple-400/60 transition-all overflow-hidden flex items-center justify-center"
            >
              {(() => {
                const imgSrc = getImageUrl(data.photoUrl);
                return imgSrc ? (
                  <img src={imgSrc} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-10 h-10 text-white/30" />
                );
              })()}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className={`w-6 h-6 text-white ${uploading ? "animate-pulse" : ""}`} />
              </div>
            </button>
            <p className="text-[10px] text-white/30 text-center mt-1">{t.photoHint}</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>

          {/* Full Name + Gender + Birth */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Full Name */}
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-white/80 flex items-center gap-2">
                <User className="w-4 h-4 text-purple-400" />
                {t.fullName} *
              </Label>
              <Input
                id="fullName"
                value={data.fullName || ""}
                onChange={(e) => handleChange("fullName", e.target.value)}
                placeholder={lang === "fr" ? "Jean Dupont" : "John Doe"}
                className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
              />
            </div>

            {/* Gender */}
            <div className="space-y-2">
              <Label className="text-white/80">{t.gender}</Label>
              <div className="flex gap-2">
                <select
                  value={data.gender || ""}
                  onChange={(e) => handleChange("gender", e.target.value)}
                  className="flex-1 bg-white/10 border border-white/20 text-white rounded-lg px-3 py-2 text-sm focus:border-purple-400 outline-none transition-all [&>option]:bg-slate-800 [&>option]:text-white"
                >
                  {(Object.entries(t.genderOptions) as [string, string][]).map(([val, label]) => (
                    <option key={val} value={val}>{label}</option>
                  ))}
                </select>
                {data.gender === "other" && (
                  <Input
                    value={data.genderOther || ""}
                    onChange={(e) => handleChange("genderOther", e.target.value)}
                    placeholder={t.genderOther}
                    className="flex-1 bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400 animate-pop-in"
                  />
                )}
              </div>
            </div>

            {/* Birth Year */}
            <div className="space-y-2">
              <Label htmlFor="birthYear" className="text-white/80">{t.birthYear}</Label>
              <Input
                id="birthYear"
                type="number"
                value={data.birthYear || ""}
                onChange={(e) => handleChange("birthYear", e.target.value ? Number(e.target.value) : undefined)}
                placeholder="1990"
                min={1940}
                max={2010}
                className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
              />
            </div>

            {/* Nationality */}
            <div className="space-y-2">
              <Label htmlFor="nationality" className="text-white/80">{t.nationality}</Label>
              <Input
                id="nationality"
                value={data.nationality || ""}
                onChange={(e) => handleChange("nationality", e.target.value)}
                placeholder={lang === "fr" ? "Suisse" : "Swiss"}
                className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
              />
            </div>
          </div>
        </div>

        {/* Contact Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Email */}
          <div className="space-y-2">
            <Label htmlFor="email" className="text-white/80 flex items-center gap-2">
              <Mail className="w-4 h-4 text-purple-400" />
              {t.email} *
            </Label>
            <Input
              id="email"
              type="email"
              value={data.email || ""}
              onChange={(e) => handleChange("email", e.target.value)}
              placeholder="email@example.com"
              className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
            />
          </div>

          {/* Phone */}
          <div className="space-y-2">
            <Label htmlFor="phone" className="text-white/80 flex items-center gap-2">
              <Phone className="w-4 h-4 text-purple-400" />
              {t.phone}
            </Label>
            <Input
              id="phone"
              type="tel"
              value={data.phone || ""}
              onChange={(e) => handleChange("phone", e.target.value)}
              placeholder="+41 79 123 45 67"
              className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
            />
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Label htmlFor="location" className="text-white/80 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-purple-400" />
              {t.location}
            </Label>
            <Input
              id="location"
              value={data.location || ""}
              onChange={(e) => handleChange("location", e.target.value)}
              placeholder={lang === "fr" ? "Genève, Suisse" : "Geneva, Switzerland"}
              className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
            />
          </div>

          {/* Nationality (already shown above) */}
        </div>

        {/* Links Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* LinkedIn */}
          <div className="space-y-2">
            <Label htmlFor="linkedin" className="text-white/80 flex items-center gap-2">
              <Linkedin className="w-4 h-4 text-purple-400" />
              {t.linkedin}
            </Label>
            <Input
              id="linkedin"
              value={data.linkedin || ""}
              onChange={(e) => handleChange("linkedin", e.target.value)}
              placeholder="https://linkedin.com/in/username"
              className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
            />
          </div>

          {/* Portfolio */}
          <div className="space-y-2">
            <Label htmlFor="portfolio" className="text-white/80 flex items-center gap-2">
              <Globe className="w-4 h-4 text-purple-400" />
              {t.portfolio}
            </Label>
            <Input
              id="portfolio"
              value={data.portfolio || ""}
              onChange={(e) => handleChange("portfolio", e.target.value)}
              placeholder="https://myportfolio.com"
              className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
            />
          </div>
        </div>

        {/* Driving Licenses */}
        <div className="space-y-2">
          <Label className="text-white/80 flex items-center gap-2">
            <Car className="w-4 h-4 text-purple-400" />
            {t.drivingLicense}
          </Label>
          <div className="flex flex-wrap gap-2">
            {DRIVING_LICENSES.map(license => {
              const isActive = (data.drivingLicenses || []).includes(license);
              return (
                <button
                  key={license}
                  onClick={() => toggleLicense(license)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all border ${
                    isActive
                      ? "bg-purple-600/25 text-purple-300 border-purple-500/30"
                      : "bg-white/5 text-white/40 border-white/10 hover:bg-white/10 hover:text-white/60"
                  }`}
                >
                  {license}
                </button>
              );
            })}
          </div>
        </div>

        {/* Availability */}
        <div className="space-y-2">
          <Label htmlFor="availability" className="text-white/80">
            {t.availability}
          </Label>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {(["immediate", "1_month", "2_months", "3_months_plus"] as const).map((option) => (
              <button
                key={option}
                onClick={() => handleChange("availability", option)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  data.availability === option
                    ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg"
                    : "bg-white/10 text-white/70 hover:bg-white/20 hover:text-white"
                }`}
              >
                {t.availabilityOptions[option]}
              </button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export type { PersonalInfo };
