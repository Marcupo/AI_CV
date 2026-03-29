/**
 * @file stores/slices/createProfileSlice.ts
 *
 * ProfileSlice — RAG documents (in-memory), library documents (server), skills, interviews.
 * Pure in-memory state. HTTP calls live in components / hooks.
 */

import type { AppStateCreator, ProfileSlice } from '../types';

export const createProfileSlice: AppStateCreator<ProfileSlice> = (set) => ({
  activeRagDocuments: [],
  libraryDocuments: [],
  skills: [],
  interviews: [],
  hasUnsavedChanges: false,

  addRagDocument: (file: File) =>
    set((state) => ({ activeRagDocuments: [...state.activeRagDocuments, file], hasUnsavedChanges: true })),

  setLibraryDocuments: (docs) => set({ libraryDocuments: docs }),

  addInterviewAnswer: (question, answer, skillTags) =>
    set((state) => ({
      interviews: [...state.interviews, { question, answer, skillTags }],
      hasUnsavedChanges: true
    })),

  updateSkills: (skills) => set({ skills, hasUnsavedChanges: true }),

  setHasUnsavedChanges: (val: boolean) => set({ hasUnsavedChanges: val }),
});
