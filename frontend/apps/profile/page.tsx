"use client"

import { useState, useEffect } from 'react'
import { useProfileStore } from '@/stores/useProfileStore'

export default function ProfileArchitect() {
  const { addDocument, addInterviewAnswer } = useProfileStore()
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [documents, setDocuments] = useState<string[]>([])
  const [currentQuestion, setCurrentQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [skillTags, setSkillTags] = useState<string[]>([])
  const [selectedTab, setSelectedTab] = useState<string>('documents')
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

  const starQuestions = lang === "fr" ? [
    {
      id: 1,
      question: 'Pouvez-vous décrire une Situation où vous avez dû résoudre un problème technique complexe ?'
    },
    {
      id: 2,
      question: 'Décrivez une Task que vous deviez accomplir dans ce contexte ?'
    },
    {
      id: 3,
      question: 'Quelle Action avez-vous entreprise pour résoudre le problème ?'
    },
    {
      id: 4,
      question: 'Quels résultats (Result) avez-vous obtenus ?'
    }
  ] : [
    {
      id: 1,
      question: 'Can you describe a Situation where you had to solve a complex technical problem?'
    },
    {
      id: 2,
      question: 'Describe a Task you had to accomplish in this context?'
    },
    {
      id: 3,
      question: 'What Action did you take to solve the problem?'
    },
    {
      id: 4,
      question: 'What Results did you achieve?'
    }
  ]

  const currentQ = currentQuestion || starQuestions[0].question

  // Document Vault handlers
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const file = e.target.files[0]
      setUploadedFiles(prev => [...prev, file])
      addDocument(file)
      setDocuments(prev => [...prev, file.name])
    }
  }

  const handleSubmit = () => {
    const defaultTags = lang === "fr" 
      ? ['Technique', 'Résolution', 'Écoute'] 
      : ['Technical', 'Problem-solving', 'Listening']
    const tags = answer.match(/#(\w+)/g)?.map(tag => tag.substring(1)) || defaultTags
    addInterviewAnswer(currentQ, answer, tags)
    setAnswer('')
    const alertMsg = lang === "fr" 
      ? 'Réponse enregistrée ! Tags détectés : ' + tags.join(', ')
      : 'Answer saved! Detected tags: ' + tags.join(', ')
    alert(alertMsg)
  }

  // Skill Graph data
  const allSkills = Array.from(new Set([...skillTags])).sort()

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold mb-4">
        {lang === "fr" ? "Architecte de Profil" : "Profile Architect"}
      </h1>
      <p className="text-gray-600">
        {lang === "fr" 
          ? "L'Architecte de Profil est en cours de construction." 
          : "Profile Architect is under construction."}
      </p>
    </div>
  )
}