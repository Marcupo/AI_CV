'use client'

import { useState, useEffect } from 'react'

export default function Auditor() {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [atsScore, setAtsScore] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<string>('')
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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setUploadedFile(e.target.files[0])
    }
  }

  const handleAnalyze = async () => {
    if (!uploadedFile) return

    const formData = new FormData()
    formData.append('file', uploadedFile)

    const response = await fetch('/analyze-pdf', {
      method: 'POST',
      body: formData
    })
    if (response.ok) {
      const data = await response.json()
      setAtsScore(data.score)
      setFeedback(data.feedback)
    } else {
      alert(lang === "fr" ? "Erreur lors de l'analyse" : "Error during analysis")
    }
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">
        {lang === "fr" ? "Auditeur de CV" : "CV Auditor"}
      </h1>
      <p className="text-gray-600 mb-6">
        {lang === "fr" ? "Analyse de CV et rapport ATS" : "CV analysis and ATS report"}
      </p>

      {/* File Upload */}
      <div className="border p-4 rounded-md mb-6">
        <label className="block text-sm font-medium mb-1">
          {lang === "fr" ? "Téléversez un CV au format PDF" : "Upload a CV in PDF format"}
        </label>
        <input
          type="file"
          accept=".pdf"
          onChange={handleFileUpload}
          className="mt-1 w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-200"
        />
      </div>

      {/* Analysis Results */}
      {atsScore !== null && (
        <div className="bg-gray-50 p-4 rounded-md mb-6">
          <p className="text-lg font-medium">
            {lang === "fr" ? "Score ATS" : "ATS Score"}: <strong>{atsScore}/100</strong>
          </p>
          <p className="text-gray-600">
            {lang === "fr" ? "Feedback" : "Feedback"}: {feedback}
          </p>
        </div>
      )}

      {/* Analysis Button */}
      {
        uploadedFile && (
          <button
            onClick={handleAnalyze}
            className="bg-purple-600 text-white px-4 py-2 rounded-md hover:bg-purple-700 transition"
          >
            {lang === "fr" ? "Analyser le CV" : "Analyze CV"}
          </button>
        )
      }
    </div>
  )
}