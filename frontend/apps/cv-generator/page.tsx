"use client"

import { useState, useEffect } from 'react'
import { useProfileStore } from '@/stores/useProfileStore'

export default function CVGenerator() {
  const { documents, skills, interviews } = useProfileStore()
  const [jobPosting, setJobPosting] = useState('')
  const [coverLetter, setCoverLetter] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generatedCvUrl, setGeneratedCvUrl] = useState<string | null>(null)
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

  const handleGenerate = async () => {
    if (!jobPosting.trim()) {
      alert(lang === "fr" 
        ? "Veuillez saisir la description de l'offre d'emploi" 
        : "Please enter the job description")
      return
    }
    setIsGenerating(true)
    try {
      const response = await fetch('/generate-cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobPosting: jobPosting,
          user_context: ''
        })
      })
      if (!response.ok) throw new Error('Server error')
      const result = await response.json()
      if (result.pdf_path) {
        setGeneratedCvUrl(result.pdf_path)
      }
    } catch (err) {
      alert(lang === "fr" ? "Échec de la génération du CV" : "CV generation failed")
      console.error(err)
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">
        {lang === "fr" ? "Générateur de CV" : "CV Generator"}
      </h1>
      
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex-1 mr-2">
          <label className="block text-sm font-medium mb-1">
            {lang === "fr" ? "Description de l'offre d'emploi :" : "Job Description:"}
          </label>
          <textarea
            value={jobPosting}
            onChange={(e) => setJobPosting(e.target.value)}
            className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-200"
            rows={4}
            placeholder={lang === "fr" 
              ? "Exemple : Nous recherchons un développeur full-stack..." 
              : "Example: We are looking for a full-stack developer..."}
          />
        </div>
        <div className="flex items-start">
          <div className="flex items-center">
            <input
              type="checkbox"
              id="coverLetter"
              checked={coverLetter}
              onChange={() => setCoverLetter(!coverLetter)}
              className="mr-2"
            />
            <label htmlFor="coverLetter" className="text-sm font-medium mr-1">
              {lang === "fr" 
                ? "Générer la lettre de motivation associée" 
                : "Generate associated cover letter"}
            </label>
          </div>
          {isGenerating && (
            <span className="text-xs text-gray-500 ml-2">
              {lang === "fr" ? "Génération en cours..." : "Generating..."}
            </span>
          )}
        </div>
      </div>

      <button
        onClick={handleGenerate}
        disabled={isGenerating}
        className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition disabled:opacity-50"
      >
        {isGenerating 
          ? (lang === "fr" ? "Génération en cours..." : "Generating...") 
          : (lang === "fr" ? "Générer le CV" : "Generate CV")}
      </button>

      {generatedCvUrl && (
        <div className="mt-6">
          <a
            href={generatedCvUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 underline"
          >
            {lang === "fr" ? "Télécharger le CV généré" : "Download generated CV"}
          </a>
        </div>
      )}

      <div className="mt-4 space-y-2">
        <h3 className="text-lg font-semibold">
          {lang === "fr" ? "Données utilisées :" : "Data used:"}
        </h3>
        <p>{lang === "fr" ? "Documents" : "Documents"}: {documents.length}</p>
        <p>{lang === "fr" ? "Compétences" : "Skills"}: {skills.join(', ')}</p>
        <p>{lang === "fr" ? "Entretiens enregistrés" : "Recorded interviews"}: {interviews.length}</p>
      </div>
    </div>
  )
}