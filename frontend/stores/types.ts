/**
 * @file stores/types.ts
 *
 * Contrats d'interface pour les 4 slices Zustand.
 * Chaque slice utilise `AppStateCreator<T>` pour connaître le type global
 * du store, ce qui permet les actions cross-slice via `get()`.
 */

import type { StateCreator } from 'zustand';
import type { SuggestedChange, AgentIdentifier, AgentState } from '@/types/cv-generator';
import type { CareerCompassData } from '@/components/profile/CareerWidgets';
import type { Application, ApplicationCreate, ApplicationUpdate, EmailRecord, TrackerAnalysisResponse } from '@/types/application-tracker';

// ─── Combined Store ─────────────────────────────────────────────────────────

export type AppStore = ProfileSlice & CompassSlice & ChatSlice & CvGenSlice & TrackerSlice;

/**
 * Utilitaire de typage : chaque `createXxxSlice` utilise ce type
 * pour que `set` et `get` exposent l'intégralité de `AppStore`.
 */
export type AppStateCreator<T> = StateCreator<AppStore, [], [], T>;

// ─── 1. ProfileSlice ────────────────────────────────────────────────────────

export interface DocumentMetadata {
  id: string;
  filename: string;
  mime_type: string;
  uploaded_at: string;
}

export interface ProfileSlice {
  /** In-memory only — File objects are NOT JSON-serializable */
  activeRagDocuments: File[];
  /** Persistent library documents fetched from the backend */
  libraryDocuments: DocumentMetadata[];
  skills: string[];
  interviews: {
    question: string;
    answer: string;
    skillTags: string[];
  }[];
  /** Indicates if there are unsaved modifications */
  hasUnsavedChanges: boolean;

  addRagDocument: (file: File) => void;
  setLibraryDocuments: (docs: DocumentMetadata[]) => void;
  addInterviewAnswer: (question: string, answer: string, skills: string[]) => void;
  updateSkills: (skills: string[]) => void;
  setHasUnsavedChanges: (val: boolean) => void;
}

// ─── 2. CompassSlice ────────────────────────────────────────────────────────

export interface CompassSlice {
  preferences: CareerCompassData;
  updatePreferences: (data: Partial<CareerCompassData>) => void;
}

// ─── 3. ChatSlice ───────────────────────────────────────────────────────────

export interface ChatSlice {
  /**
   * AI-extracted suggestions persisted across page refreshes via localStorage.
   * Consumed by the Profile Architect page.
   */
  pendingSuggestions: SuggestedChange[];
  isTyping: boolean;

  /** Append suggestions (deduplicates by type + name) */
  addPendingSuggestions: (suggestions: SuggestedChange[]) => void;

  /**
   * Accept a suggestion: remove it from the pending list.
   * Consumers can send it to the backend themselves after calling this.
   */
  acceptSuggestion: (suggestion: SuggestedChange) => void;

  /**
   * Reject a suggestion: silently remove it from the pending list.
   * No backend payload — the AI may repropose it in future sessions.
   */
  rejectSuggestion: (suggestion: SuggestedChange) => void;

  /** Wipe all pending suggestions (bulk clear) */
  clearSuggestions: () => void;
}

// ─── 4. CvGenSlice ──────────────────────────────────────────────────────────

export interface CvGenSlice {
  /** Placeholder — ready for future CV generation session state */
  cvGenSessionId: string | null;

  /** SSE volatile state — NOT persisted in localStorage */
  sseClientId: string | null;
  agentStatuses: Record<AgentIdentifier, AgentState>;
  /** Latest SSE message per agent (displayed under the stepper node) */
  agentMessages: Record<AgentIdentifier, string>;
  isSseConnected: boolean;

  setSseClientId: (id: string | null) => void;
  updateAgentStatus: (agent: AgentIdentifier, state: AgentState) => void;
  updateAgentMessage: (agent: AgentIdentifier, message: string) => void;
  resetAgentStatuses: () => void;
}

// ─── 5. TrackerSlice ─────────────────────────────────────────────────────────

export interface TrackerSlice {
  applications: Application[];
  isLoadingTracker: boolean;

  /** Emails indexed by application ID */
  applicationEmails: Record<string, EmailRecord[]>;
  isUploadingEmail: boolean;

  fetchApplications: () => Promise<void>;
  addApplication: (payload: ApplicationCreate) => Promise<Application>;
  updateApplication: (id: string, payload: ApplicationUpdate) => Promise<Application>;
  removeApplication: (id: string) => Promise<void>;

  /** Upload a .eml file to an application */
  uploadEmail: (appId: string, file: File) => Promise<void>;
  /** Fetch emails for a specific application */
  fetchEmails: (appId: string) => Promise<void>;

  /** AI Advice state */
  trackerAnalysis: TrackerAnalysisResponse | null;
  isAnalyzingTracker: boolean;
  trackerAnalysisError: string | null;
  analyzeTrackerData: () => Promise<void>;
}

