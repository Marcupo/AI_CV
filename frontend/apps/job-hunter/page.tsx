'use client'

import { useState, useEffect } from 'react'

export default function JobHunter() {
  const [keywords, setKeywords] = useState('')
  const [location, setLocation] = useState('')
  const [recencyDays, setRecencyDays] = useState(30)
  const [results, setResults] = useState<{ title: string; company: string; location: string; link: string }[]>([])
  const [lang, setLang] = useState<"fr" | "en">("fr")

  // Load language from localStorage and listen for changes
  useEffect(() => {
    const savedLang = localStorage.getItem("app-language")
    if (savedLang === "en" || savedLang === "fr") {
      setLang(savedLang)
    }

    const handleLanguageChange = (e: CustomEvent<"fr" | "en">) => {
      setLang(e.detail)
    }

    window.addEventListener("language-change", handleLanguageChange as EventListener)
    return () => {
      window.removeEventListener("language-change", handleLanguageChange as EventListener)
    }
  }, [])

  const handleSearch = async () => {
    const params = new URLSearchParams({
      keywords,
      location,
      recencyDays: recencyDays.toString()
    });
    const response = await fetch(`/search-jobs?${params.toString()}`);
    if (response.ok) {
      const data = await response.json();
      setResults(data.results);
    } else {
      alert(lang === "fr" ? "Erreur lors de la recherche" : "Error during search");
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">
        {lang === "fr" ? "Chasseur d'Emploi" : "Job Hunter"}
      </h1>
      <p className="text-gray-600 mb-6">
        {lang === "fr" 
          ? "Recherche d'offres d'emploi multi-sources" 
          : "Multi-source job search"}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="border p-4 rounded-md">
          <label className="block text-sm font-medium mb-1">
            {lang === "fr" ? "Mots-clés" : "Keywords"}
          </label>
          <input
            type="text"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-200"
            placeholder={lang === "fr" 
              ? "Ex: développement web, intelligence artificielle" 
              : "Ex: web development, artificial intelligence"}
          />
        </div>

        <div className="border p-4 rounded-md">
          <label className="block text-sm font-medium mb-1">
            {lang === "fr" ? "Localisation" : "Location"}
          </label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-200"
            placeholder={lang === "fr" 
              ? "Ex: Paris, France ou Remote" 
              : "Ex: Paris, France or Remote"}
          />
        </div>

        <div className="border p-4 rounded-md flex items-center">
          <label className="block text-sm font-medium mb-1">
            {lang === "fr" ? "Récence (jours)" : "Recency (days)"}
          </label>
          <input
            type="range"
            min="1"
            max="365"
            value={recencyDays}
            onChange={(e) => setRecencyDays(parseInt(e.target.value))}
            className="w-full p-1 mx-2 rounded"
          />
          <span className="text-xs text-gray-500">
            {recencyDays} {lang === "fr" ? "jours" : "days"}
          </span>
        </div>
      </div>

      <button
        onClick={handleSearch}
        className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 transition"
      >
        {lang === "fr" ? "Rechercher des offres" : "Search for jobs"}
      </button>

      {/* Results */}
      {results.length > 0 && (
        <div className="mt-6 space-y-2">
          <p className="font-semibold">
            {lang === "fr" ? "Résultats trouvés" : "Results found"}: {results.length}
          </p>
          <ul className="space-y-1">
            {results.map((job, index) => (
              <li key={index} className="p-2 border rounded-md bg-gray-50">
                <h3 className="font-medium">{job.title}</h3>
                <p className="text-gray-600">{job.company} - {job.location}</p>
                <a 
                  href={job.link}
                  className="inline-block mt-1 text-blue-600 hover:underline text-sm"
                >
                  {lang === "fr" ? "Voir l'offre" : "View job"}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}