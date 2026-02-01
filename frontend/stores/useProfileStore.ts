import { create } from 'zustand'

interface ProfileState {
  documents: File[]
  skills: string[]
  interviews: {
    question: string
    answer: string
    skillTags: string[]
  }[]
  addDocument: (file: File) => void
  addInterviewAnswer: (question: string, answer: string, skills: string[]) => void
  updateSkills: (skills: string[]) => void
}

export const useProfileStore = create<ProfileState>((set) => ({
  documents: [],
  skills: [],
  interviews: [],
  
  addDocument: (file: File) => 
    set((state) => ({ documents: [...state.documents, file] })),
    
  addInterviewAnswer: (question: string, answer: string, skillTags: string[]) =>
    set((state) => ({
      interviews: [...state.interviews, { question, answer, skillTags }]
    })),

  updateSkills: (skills: string[]) => set({ skills })
}))
