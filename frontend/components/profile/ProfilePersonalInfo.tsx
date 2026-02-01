"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { User, Mail, Phone, MapPin, Linkedin, Globe } from "lucide-react";

interface PersonalInfo {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  portfolio: string;
  availability: "immediate" | "1_month" | "2_months" | "3_months_plus";
}

interface ProfilePersonalInfoProps {
  data: PersonalInfo;
  onChange: (data: PersonalInfo) => void;
  lang: "fr" | "en";
}

export default function ProfilePersonalInfo({ data, onChange, lang }: ProfilePersonalInfoProps) {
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
  };

  const handleChange = (field: keyof PersonalInfo, value: string) => {
    onChange({ ...data, [field]: value });
  };

  return (
    <Card className="bg-black/40 backdrop-blur-xl border-white/10">
      <CardHeader>
        <CardTitle className="text-white flex items-center gap-2">
          <User className="w-5 h-5 text-purple-400" />
          {t.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
              placeholder="+33 6 12 34 56 78"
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
              placeholder={lang === "fr" ? "Paris, France" : "Paris, France"}
              className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
            />
          </div>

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
