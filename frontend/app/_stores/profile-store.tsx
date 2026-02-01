import { create } from 'zustand'

interface ProfileState {
  documents: File[]
  skills: string[]
  useProfile: boolean
  setUseProfile: (value: boolean) => void
}

export const useProfile = create<ProfileState>((set) => ({
  documents: [],
  skills: [],
  useProfile: false,
  setUseProfile: (value: boolean) => set({ useProfile: value }),
}))