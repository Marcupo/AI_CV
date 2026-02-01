"use client";

import { useState, useEffect } from "react";

export default function Templates() {
  const [lang, setLang] = useState<"fr" | "en">("fr");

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

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 text-white">
      <div className="container mx-auto flex flex-col items-center justify-center">
        <h1 className="text-3xl font-bold mb-4">
          {lang === "fr" ? "Studio de Modèles" : "Template Studio"}
        </h1>
        <p className="text-lg text-gray-300 mb-6">
          {lang === "fr" 
            ? "Cette fonctionnalité arrive bientôt. Restez connectés !"
            : "This feature is coming soon. Stay tuned!"}
        </p>
        <div className="bg-white/20 p-4 rounded-lg shadow-md text-gray-200">
          {lang === "fr" ? "En cours de développement" : "Under development"}
        </div>
      </div>
    </div>
  );
}