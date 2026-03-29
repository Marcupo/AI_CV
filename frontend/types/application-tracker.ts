/**
 * @file types/application-tracker.ts
 *
 * TypeScript interfaces mirroring the backend Pydantic models
 * for the Application Tracker module.
 */

export const APPLICATION_STATUSES = [
  "relance",
  "entretien",
  "offre",
  "refuse",
  "sans_reponse",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Human-readable labels for each status (French UI). */
export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  relance: "Relancé",
  entretien: "Entretien",
  offre: "Offre",
  refuse: "Refusé",
  sans_reponse: "Sans réponse",
};

/** Payload accepted by POST /applications */
export interface ApplicationCreate {
  job_title: string;
  company: string;
  status?: ApplicationStatus;
  application_date: string; // ISO 8601 date string
  interview_date?: string | null;
  contact_person?: string | null;
  documents_sent?: string[];
  job_posting?: string | null;
  notes?: string | null;
  cv_history_id?: string | null;
}

/** Payload accepted by PUT /applications/:id (all fields optional) */
export interface ApplicationUpdate {
  job_title?: string;
  company?: string;
  status?: ApplicationStatus;
  application_date?: string;
  interview_date?: string | null;
  contact_person?: string | null;
  documents_sent?: string[];
  job_posting?: string | null;
  notes?: string | null;
  cv_history_id?: string | null;
}

/** Full record returned by the API (GET / POST / PUT responses) */
export interface Application {
  id: string;
  job_title: string;
  company: string;
  status: ApplicationStatus;
  application_date: string;
  interview_date: string | null;
  contact_person: string | null;
  documents_sent: string[];
  job_posting: string | null;
  notes: string | null;
  cv_history_id: string | null;
  applied_at: string; // ISO timestamp
  updated_at: string; // ISO timestamp
}

export interface EmailRecord {
  id: string;
  application_id: string;
  sender: string;
  recipient: string;
  subject: string;
  date: string; // ISO 8601 UTC
  body_text: string;
  file_path: string;
}

/** AI analysis response from POST /applications/analyze-tracker */
export interface TrackerAnalysisResponse {
  summary: string;
  suggestions: import("@/types/cv-generator").SuggestedChange[];
}
