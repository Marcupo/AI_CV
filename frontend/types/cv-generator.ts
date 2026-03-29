/**
 * CV Generator — Shared Types
 * Implements the API contract for the Active Interrogation flow
 * and cross-state Profile Suggestions injection.
 */

// ─── Active Interrogation ────────────────────────────────────────────────────

export type TargetSection = "skills" | "experience" | "education" | "general";

export interface InterrogatorQuestion {
  id: string;
  text: string;
  target_section: TargetSection;
}

export interface UserAnswer {
  question_id: string;
  has_competence: boolean;
  details?: string;
}

export interface ResumeGenerationRequest {
  session_id: string;
  answers: UserAnswer[];
}

// ─── Profile Suggestions (extracted from interrogation answers) ──────────────

export interface SuggestedChangeData {
  name: string;
  category?: string;
  context?: string;
}

export type SuggestionType =
  | "skill"
  | "language"
  | "experience"
  | "education"
  | "project"
  | "hobby"
  | "preference"
  | "location";

export interface SuggestedChange {
  type: SuggestionType;
  emoji: string;
  data: SuggestedChangeData;
  action?: 'upsert' | 'delete';
}

// ─── Session TTL (Active Interrogation waiting window) ────────────────────────

// ─── CV Generation API Response ──────────────────────────────────────────────

export interface CVGenerationResponse {
  status: "completed" | "requires_input" | "error";
  session_id?: string;
  questions?: InterrogatorQuestion[];
  cv_data?: unknown;
  pdf_path?: string;
  /** New field: suggestions discovered from interrogation answers */
  extracted_suggestions?: SuggestedChange[];
  /** UUID of the cv_history row — used to link an Application Tracker entry */
  cv_history_id?: string;
  /** Job title extracted from the posting by the Architect agent */
  job_title?: string;
  /** Company name extracted from the posting by the Architect agent */
  company?: string;
}

// ─── CV History (Archive / Snapshot) ────────────────────────────────────────

export interface CVHistoryListItem {
  id: string;
  job_title: string;
  company: string;
  generated_at: string; // ISO String
  ats_score?: number;
}

export interface CVHistoryDetail extends CVHistoryListItem {
  job_description_text: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cv_data: any;
  pdf_path: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  gatekeeper_validation: any;
}

// ─── ATS Gatekeeper Matrix (Vue Robot) ──────────────────────────────────────

export interface KeywordMatch {
  keyword: string;
  category: "hard_skill" | "soft_skill";
  is_found: boolean;
  context?: string;
  /** Keyword weight assigned by the Gatekeeper. Legacy data may omit → fallback "medium". */
  importance?: "high" | "medium" | "low";
  /** Number of occurrences found in the CV text. Legacy data may omit → fallback 0. */
  frequency?: number;
}

export type KnockOutCriterionType =
  | "location"
  | "contract_type"
  | "experience_years"
  | "language"
  | "education_level"
  | "work_permit";

export interface KnockOutCheck {
  criterion_type: KnockOutCriterionType;
  requirement_text: string;
  user_profile_value?: string;
  status: "pass" | "fail" | "unknown";
}

export interface GatekeeperValidation {
  overall_score: number;
  /** Whether the CV passed the ATS threshold. */
  passed: boolean;
  /** Flat list of missing keyword strings (for backward compat with legacy ats_validation). */
  missing_keywords: string[];
  /** Formatting issues detected by the ATS engine. */
  formatting_issues: string[];
  /** Actionable recommendations from the Gatekeeper. */
  recommendations: string[];
  knock_out_checks: KnockOutCheck[];
  keyword_matrix: KeywordMatch[];
  ats_readability: "high" | "medium" | "low";
  feedback_summary: string;
  /**
   * Raw text extracted from the CV PDF as seen by the ATS engine.
   * Always present as a string; empty string "" on legacy archives that
   * predate the PDF extraction feature.
   */
  raw_pdf_text: string;
}

// ─── SSE Agent Tracking ─────────────────────────────────────────────────────

export type AgentIdentifier = "architect" | "writer" | "auditor" | "interrogator" | "gatekeeper" | "interviewer";
export type AgentState = "pending" | "running" | "completed" | "error" | "suspended";

export interface AgentStatusEvent {
  agent: AgentIdentifier;
  state: AgentState;
  message?: string;
}

export interface APIErrorDetail {
  code: "PROVIDER_CONNECTION_ERROR" | "PROVIDER_TIMEOUT" | "INTERNAL_ERROR";
  message: string;
}
