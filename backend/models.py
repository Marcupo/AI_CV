# Pydantic Models for CV Data
from pydantic import BaseModel, Field, field_validator, ConfigDict
from typing import List, Optional, Dict, Any, Literal
from enum import Enum
from datetime import datetime
import uuid

class EvidenceSource(BaseModel):
    """Represents a source document that proves a CV claim"""
    document_id: str
    chunk_id: str
    content: str
    relevance_score: float


class SkillCategory(BaseModel):
    """Category of skills with descriptive items"""
    category: str = Field(..., description="Category name (e.g., 'System Administration')")
    items: List[str] = Field(..., description="List of descriptive skill sentences")


class ExperienceEntry(BaseModel):
    """Experience entry with evidence tracking"""
    title: str = Field(..., description="Job title")
    company: str = Field(..., description="Company name")
    date_range: str = Field(..., description="Employment dates")
    description_bullets: List[str] = Field(..., description="Bullet points with **bold** ATS keywords")
    evidence_sources: List[EvidenceSource] = Field(
        default_factory=list,
        description="Source documents that prove these claims"
    )


class JobAnalysis(BaseModel):
    """Structured output from Analyst Agent - matches analyst_prompt.txt format"""
    target_title: str = Field(..., description="Titre exact pour le CV")
    usp_hook: str = Field(..., description="Phrase d'accroche (USP)")
    company_culture: str = Field(..., description="Ton de l'entreprise")
    experience_level: str = Field(..., description="Niveau d'expérience requis")
    top_ats_keywords: List[str] = Field(..., description="Mots-clés ATS prioritaires")
    structured_skills: Dict[str, List[str]] = Field(
        ...,
        description="Compétences structurées avec clés: systems_admin, scripting_auto, support_logistics, soft_skills_lang"
    )



class LanguageEntry(BaseModel):
    """Language skill"""
    language: str = Field(..., description="Language name (e.g., 'English', 'French')")
    proficiency: str = Field(..., description="Proficiency level (e.g., 'Native', 'C1', 'Fluent')")

class HobbyEntry(BaseModel):
    """Hobby or interest"""
    name: str = Field(..., description="Name of the hobby")
    description: Optional[str] = Field(None, description="Short detail about the hobby")

class ProjectEntry(BaseModel):
    """Personal or professional project"""
    name: str = Field(..., description="Project name")
    description: str = Field(..., description="Project description")
    technologies: List[str] = Field(default_factory=list, description="Technologies used")
    url: Optional[str] = Field(None, description="Link to project")

class EducationEntry(BaseModel):
    """Education entry"""
    degree: str = Field(..., description="Degree obtained")
    school: str = Field(..., description="School or University name")
    year: str = Field(..., description="Year of graduation or period")
    description: Optional[str] = Field(None, description="Details or honors")

class WriterCVOutput(BaseModel):
    """Structured CV output from Writer Agent - matches writer_prompt.txt format"""
    summary: str = Field(..., description="Résumé avec USP et mots-clés")
    experiences: List[ExperienceEntry] = Field(..., description="Liste des expériences")
    education: List[EducationEntry] = Field(default_factory=list, description="Parcours académique")
    skills: List[SkillCategory] = Field(
        ..., 
        description="Compétences structurées par catégories (ex: 'Systèmes et Administration', 'Scripting'...)"
    )
    languages: List[LanguageEntry] = Field(default_factory=list, description="Langues parlées")
    projects: List[ProjectEntry] = Field(default_factory=list, description="Projets personnels ou professionnels")
    hobbies: List[HobbyEntry] = Field(default_factory=list, description="Loisirs et intérêts")
    ats_compatibility_score: int = Field(ge=0, le=100, description="Score ATS 0-100")
    job_keywords: List[str] = Field(..., description="Mots-clés utilisés dans le CV")




class CVData(BaseModel):
    """Complete CV data structure (JSON Resume compatible)"""
    title: str = Field(..., description="Title of the CV (e.g., 'Senior Full Stack Developer')")
    usp: str = Field(..., description="Unique Selling Proposition / Hook")
    summary: str
    experiences: List[ExperienceEntry]
    education: List[EducationEntry] = Field(default_factory=list)
    skills: List[SkillCategory]
    languages: List[LanguageEntry] = Field(default_factory=list)
    projects: List[ProjectEntry] = Field(default_factory=list)
    hobbies: List[HobbyEntry] = Field(default_factory=list)
    ats_compatibility_score: int = Field(
        ge=0, le=100,
        description="ATS compatibility score out of 100"
    )
    job_keywords: List[str] = Field(
        default_factory=list,
        description="Keywords extracted from job posting"
    )


class JobPosting(BaseModel):
    """Job posting data"""
    title: str
    company: str
    description: str
    url: Optional[str] = None


class AgentRole(str, Enum):
    """Penta-Agents roles"""
    ANALYST = "analyst"
    WRITER = "writer"
    AUDITOR = "auditor"
    INTERROGATOR = "interrogator"
    GATEKEEPER = "gatekeeper"
    INTERVIEWER = "interviewer"


class AgentLog(BaseModel):
    """Agent execution log for UI real-time display"""
    role: AgentRole
    timestamp: float
    message: str
    status: str = "running"  # running, completed, error


class AgentIdentifier(str, Enum):
    """Identifies each agent in the SSE stream (distinct from AgentRole used by logs)."""
    ARCHITECT = "architect"
    WRITER = "writer"
    AUDITOR = "auditor"
    INTERROGATOR = "interrogator"
    GATEKEEPER = "gatekeeper"
    INTERVIEWER = "interviewer"


class AgentState(str, Enum):
    """Lifecycle state of an agent during a generation run."""
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    ERROR = "error"
    SUSPENDED = "suspended"  # End of Phase 1 when inputs are required


class AgentStatusEvent(BaseModel):
    """Single SSE event payload pushed to the client."""
    agent: AgentIdentifier
    state: AgentState
    message: str | None = None


class UploadDocument(BaseModel):
    """Uploaded document metadata"""
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    filename: str
    content: str
    embeddings: Optional[List[float]] = None
    chunks: List[str] = Field(default_factory=list)


# ===== Career Compass Enums & Models =====

class WorkEnvironment(str, Enum):
    """Preferred work environment"""
    REMOTE = "Remote"
    HYBRID = "Hybrid"
    ON_SITE = "On-site"


class ContractType(str, Enum):
    """Preferred contract type"""
    CDI = "CDI"
    FREELANCE = "Freelance"
    CDD = "CDD"
    STAGE = "Stage"


class TonePreference(str, Enum):
    """CV writing tone preference (the 'CV Vibe')"""
    FORMAL = "Formal/Corporate"
    MODERN = "Modern/Startup"
    CREATIVE = "Creative"
    ACADEMIC = "Academic"


class SalaryExpectation(BaseModel):
    """Salary expectation details"""
    min: Optional[int] = Field(None, description="Minimum expected salary")
    currency: str = Field("EUR", description="Currency code (e.g., EUR, USD)")
    period: str = Field("annual", description="Salary period (e.g., annual, monthly)")


class CareerGoals(BaseModel):
    """Career Compass: user's future intentions and preferences"""
    target_roles: List[str] = Field(default_factory=list, description="Target job titles (e.g., ['Product Owner', 'Product Manager'])")
    preferred_industries: List[str] = Field(default_factory=list, description="Target industries (e.g., 'Fintech', 'HealthTech')")
    salary_expectations: Optional[SalaryExpectation] = Field(None, description="Salary expectations")
    work_environment: List[WorkEnvironment] = Field(default_factory=list, description="Preferred work environments")
    contract_type: List[ContractType] = Field(default_factory=list, description="Preferred contract types")
    relocation: bool = Field(False, description="Willing to relocate?")
    tone_preference: TonePreference = Field(TonePreference.FORMAL, description="CV writing tone preference")

class SalaryPreference(BaseModel):
    """Salary preference with hard limit vs ideal target"""
    currency: str = Field("CHF", description="Currency (default CHF)")
    min_acceptable: Optional[int] = Field(None, description="Le plancher absolu (Hard limit)")
    target: Optional[int] = Field(None, description="L'objectif idéal")
    period: str = Field("yearly", description="Period: yearly, monthly, hourly")

    @field_validator('target')
    @classmethod
    def target_must_be_gte_min(cls, v, info):
        """Auto-correct: if target < min_acceptable, swap them"""
        min_val = info.data.get('min_acceptable')
        if v is not None and min_val is not None and v < min_val:
            # Swap: the higher value becomes target, lower becomes min
            info.data['min_acceptable'] = v
            return min_val
        return v



class WorkFlexibility(BaseModel):
    """Work flexibility and location preferences"""
    remote_policy: str = Field("hybrid_accepted", description="remote_first, hybrid_accepted, onsite_accepted")
    min_remote_days: int = Field(0, description="Minimum jours de TT exigés (0 = OK pour 100% présentiel)")
    relocation_accepted: bool = Field(False, description="Willing to relocate?")


class RolePreference(BaseModel):
    """Role targeting: ideal vs acceptable"""
    target_roles: List[str] = Field(default_factory=list, description="Ce que je veux VRAIMENT (ex: ['Senior React Dev'])")
    accepted_roles: List[str] = Field(default_factory=list, description="Ce que j'accepte (ex: ['Frontend Dev', 'Fullstack Dev'])")


class CareerPreferences(BaseModel):
    """Career Preferences: rules of engagement for job search.

    ``extra='forbid'`` makes ``target_cantons`` (legacy alias) and any other
    unknown field a hard 422 error.  The canonical field is ``target_locations``.
    """
    model_config = ConfigDict(extra='forbid')

    roles: RolePreference = Field(default_factory=RolePreference, description="Target vs accepted roles")
    salary: SalaryPreference = Field(default_factory=SalaryPreference, description="Salary hard limit + target")
    work: WorkFlexibility = Field(default_factory=WorkFlexibility, description="Remote policy and flexibility")
    contract_types: List[str] = Field(default_factory=list, description="Accepted contract types (CDI, CDD, Freelance)")
    deal_breakers: List[str] = Field(default_factory=list, description="Liste noire (ex: 'Pas de Gambling', 'Pas de Java 8')")
    target_locations: List[str] = Field(default_factory=list, description="Lieux géographiques cibles : cantons, villes ou pays (ex: ['Genève', 'Lausanne', 'France'])")


# ===== Swiss Driving Licenses =====

SWISS_DRIVING_LICENSES = [
    "A", "A1", "A35kW", "B", "B1", "BE",
    "C", "C1", "C1E", "CE",
    "D", "D1", "D1E", "DE",
    "F", "G", "M"
]


class Gender(str, Enum):
    """Gender options"""
    HOMME = "Homme"
    FEMME = "Femme"
    AUTRE = "Autre"


# ===== User Profile Models =====

class UserProfilePersonalInfo(BaseModel):
    """Personal contact information and civil status.

    model_config extra='forbid' ensures that any unknown field sent by the
    frontend raises a 422 Validation Error immediately, preventing silent data
    corruption from mis-named keys.
    """
    model_config = ConfigDict(extra='forbid')

    first_name: Optional[str] = Field("", description="User's first name")
    last_name: Optional[str] = Field("", description="User's last name")
    address: Optional[str] = Field("", description="Full address")
    email: Optional[str] = Field("", description="Contact email")
    phone: Optional[str] = Field("", description="Phone number")
    nationality: Optional[str] = Field("", description="Nationality (e.g., 'Suisse', 'Français')")
    availability: Optional[str] = Field("", description="Availability (e.g., 'Immediate', '2 weeks notice')")
    linkedin_url: Optional[str] = Field("", description="LinkedIn profile URL")
    portfolio_url: Optional[str] = Field("", description="Portfolio or personal website URL")
    gender: Optional[str] = Field("", description="Gender: Homme, Femme, Autre")
    gender_other: Optional[str] = Field("", description="Custom gender if gender='Autre' (e.g., 'Non-binaire')")
    birth_year: Optional[int] = Field(None, description="Birth year (e.g., 1995)")
    driving_licenses: List[str] = Field(default_factory=list, description="Swiss driving licenses (e.g., ['B', 'A1'])")
    photo_path: Optional[str] = Field("", description="Path or URL to profile photo")


class UserProfileEducation(BaseModel):
    """Education entry for user profile"""
    school: str = Field(..., description="School or university name")
    degree: str = Field(..., description="Degree or diploma obtained")
    start_date: Optional[str] = Field(None, description="Start date (e.g., '2018')")
    end_date: Optional[str] = Field(None, description="End date (e.g., '2022')")
    description: Optional[str] = Field(None, description="Additional details or honors")


class UserProfileExperience(BaseModel):
    """Work experience entry for user profile"""
    company: str = Field(..., description="Company name")
    position: str = Field(..., description="Job title/position")
    start_date: Optional[str] = Field(None, description="Start date")
    end_date: Optional[str] = Field(None, description="End date (or 'Present')")
    description: Optional[str] = Field(None, description="Job description and achievements")
    tech_stack: List[str] = Field(default_factory=list, description="Technologies used")


# Valid CEFR levels + Native/Maternel
VALID_LANGUAGE_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2", "Native", "Maternel"]


class UserProfileLanguage(BaseModel):
    """Language skill for user profile"""
    language: str = Field(..., description="Language name")
    level: str = Field(..., description="CEFR level (A1, A2, B1, B2, C1, C2, Native, Maternel)")

    @field_validator('level')
    @classmethod
    def normalize_level(cls, v):
        """Normalize 'Maternel' to 'Native' for consistency"""
        if v == "Maternel":
            return "Native"
        return v


class UserProfileProject(BaseModel):
    """Personal or professional project for user profile"""
    name: str = Field(..., description="Project name")
    description: Optional[str] = Field(None, description="Project description")
    technologies: List[str] = Field(default_factory=list, description="Technologies used")
    url: Optional[str] = Field(None, description="Project URL")


class UserProfileHobby(BaseModel):
    """Hobby or interest for user profile"""
    name: str = Field(..., description="Hobby name")
    description: Optional[str] = Field(None, description="Short description")


# ---------------------------------------------------------------------------
# Domain Slices — Backend contracts aligned with Frontend Zustand stores
# ---------------------------------------------------------------------------

class CoreProfileData(BaseModel):
    """Contract for the ProfileSlice: raw factual data about the user.

    Maps 1-to-1 to the Frontend ``profileSlice`` Zustand store.  Every field
    is required at the type level; ``default_factory=list`` only means the list
    can be empty, not absent.
    """
    personal_info: UserProfilePersonalInfo = Field(
        default_factory=UserProfilePersonalInfo,
        description="Contact info, civil status and personal identifiers"
    )
    education: List[UserProfileEducation] = Field(
        default_factory=list,
        description="Academic background"
    )
    experiences: List[UserProfileExperience] = Field(
        default_factory=list,
        description="Professional work history"
    )
    languages: List[UserProfileLanguage] = Field(
        default_factory=list,
        description="Spoken languages with CEFR levels"
    )
    skills: List[SkillCategory] = Field(
        default_factory=list,
        description="Structured skill categories"
    )
    projects: List[UserProfileProject] = Field(
        default_factory=list,
        description="Personal or professional projects"
    )
    hobbies: List[UserProfileHobby] = Field(
        default_factory=list,
        description="Hobbies and extra-professional interests"
    )


class CareerGoalsAndPreferences(BaseModel):
    """Contract for the CompassSlice: strategic job-search criteria.

    Maps 1-to-1 to the Frontend ``compassSlice`` Zustand store.  Both fields
    are required; they must always be sent together to avoid partial overwrite
    of the stored career strategy.

    Note: ``CareerPreferences.target_locations`` (List[str]) is the canonical
    field for geographical targets — no alias ``target_cantons`` is accepted.
    """
    career_goals: CareerGoals = Field(
        default_factory=CareerGoals,
        description="Career Compass: target roles, industries, tone preference"
    )
    preferences: CareerPreferences = Field(
        default_factory=CareerPreferences,
        description="Search criteria: salary, work flexibility, contract types, deal-breakers, target_locations"
    )


class UserProfile(CoreProfileData, CareerGoalsAndPreferences):
    """Complete structured user profile — recomposed from both domain slices.

    This is the single source of truth persisted in ``storage/profile.json``
    and exposed by GET /profile / PUT /profile.  It inherits every field from
    CoreProfileData and CareerGoalsAndPreferences — no extra fields are added
    here; the MRO guarantees all validators from both parent classes run.
    """
    model_config = ConfigDict(extra='forbid')


class ProfileCompleteness(BaseModel):
    """Profile completeness analysis result"""
    score: int = Field(..., ge=0, le=100, description="Completeness score 0-100")
    filled_fields: int = Field(..., description="Number of filled fields")
    total_fields: int = Field(..., description="Total number of trackable fields")
    next_actions: List[str] = Field(default_factory=list, description="Suggested actions to improve profile")


class UserSettings(BaseModel):
    """User settings stored in SQLite"""
    provider: Literal["openrouter", "antigravity"] = "antigravity"
    openrouter_api_key: Optional[str] = None
    antigravity_api_key: Optional[str] = None
    model: str = "g-3-flash"  # Gemini 3 Flash via Antigravity (default); fallback OpenRouter: nvidia/nemotron-3-nano-30b-a3b:free
    cache_enabled: bool = True


class BlueprintCompliance(BaseModel):
    """Rapport de conformité au plan de l'Architecte"""
    score: int = Field(..., description="Score de respect des consignes (0-100)")
    issues: List[str] = Field(default_factory=list, description="Liste des directives non respectées")

class VerificationResult(BaseModel):
    """Résultat complet de l'audit (Vérité + Conformité)"""
    verified: bool
    evidence_score: float = Field(ge=0.0, le=1.0)
    verified_claims: List[str] = Field(default_factory=list)
    missing_evidence: List[str] = Field(default_factory=list)
    suspicious_claims: List[str] = Field(default_factory=list)
    # Nouveau champ BMAD :
    blueprint_compliance: Optional[BlueprintCompliance] = None


class MissingInformation(BaseModel):
    """Missing information detected by Interrogator - matches interrogator_prompt.txt format"""
    category: str = Field(..., description="Catégorie (ex: 'Compétence Technique Critique')")
    description: str = Field(..., description="Description du manque")
    suggested_questions: List[str] = Field(..., description="Questions à poser à l'utilisateur")
    priority: int = Field(ge=1, le=5, description="Priorité 1-5 (5=critique)")


# ===== Two-Step Generation Models =====

class InterrogatorQuestion(BaseModel):
    """A single question produced by the Interrogator for the user to answer"""
    id: str = Field(..., description="Unique question identifier (e.g. 'q_0', 'q_1')")
    text: str = Field(..., description="The question text to display to the user")
    target_section: Literal["skills", "experience", "education", "general"] = Field(
        ..., description="Which CV section this question targets"
    )


class UserAnswer(BaseModel):
    """User's answer to an InterrogatorQuestion"""
    question_id: str = Field(..., description="ID of the question being answered")
    has_competence: bool = Field(..., description="Whether the user has this competence/experience")
    details: Optional[str] = Field(None, description="Optional free-text details from the user")


class ResumeGenerationRequest(BaseModel):
    """Request to resume a suspended CV generation session"""
    session_id: str = Field(..., description="Session ID returned by POST /generate-cv when status=requires_input")
    answers: List[UserAnswer] = Field(..., description="List of answers to the Interrogator questions")
    client_id: Optional[str] = Field(None, description="SSE client ID for real-time agent status updates")


class KeywordMatch(BaseModel):
    """Single keyword checked against extracted PDF text by the Gatekeeper"""
    keyword: str
    category: Literal["hard_skill", "soft_skill"]
    is_found: bool
    context: str = ""  # e.g. "Section Compétences" or "Manquant"
    # Weighted ATS fields (defaults guarantee backward compat with old snapshots)
    importance: Literal["high", "medium", "low"] = "medium"
    frequency: int = 0  # 0 if not found, else strict case-insensitive occurrence count


class KnockOutCheck(BaseModel):
    """Binary eligibility check comparing an offer requirement to the real user profile"""
    criterion_type: Literal["location", "contract_type", "experience_years", "language", "education_level", "work_permit"]
    requirement_text: str  # What the offer demands (e.g. "5 ans d'expérience min", "Anglais C1")
    user_profile_value: Optional[str] = None  # What the profile has (e.g. "3 ans d'XP", "Anglais B2")
    status: Literal["pass", "fail", "unknown"]  # unknown when the offer does not specify


class ATSValidation(BaseModel):
    """Gatekeeper Agent validation result — extended with ATS keyword matrix + KO checks"""
    score: int
    passed: bool
    missing_keywords: List[str]
    formatting_issues: List[str]
    recommendations: List[str]
    # ATS Matrix fields (all optional with defaults for backward compat)
    keyword_matrix: List[KeywordMatch] = Field(default_factory=list)
    ats_readability: Literal["high", "medium", "low"] = "medium"
    feedback_summary: str = ""
    # Knock-Out checks (new)
    knock_out_checks: List[KnockOutCheck] = Field(default_factory=list)
    # Raw PDF text as read by pypdf — never processed by LLM
    # Field(default="") guarantees rétrocompatibilité: old SQLite snapshots that
    # pre-date this field deserialise to "" instead of raising a validation error.
    raw_pdf_text: str = Field(default="")


class CVGenerationRequest(BaseModel):
    """Request for CV generation"""
    job_posting: str
    user_context: Optional[str] = None
    model: Optional[str] = None
    # Links HTTP request to an SSE stream (optional, non-breaking)
    client_id: Optional[str] = None
    library_document_ids: Optional[List[str]] = None


class CVGenerationResponse(BaseModel):
    """Two-phase CV generation response.

    - ``status='requires_input'``: Interrogator has questions — ``session_id`` and
      ``questions`` are populated; ``cv_data`` / ``pdf_path`` are None.
    - ``status='completed'``: Full pipeline finished — ``cv_data``, ``pdf_path`` and
      the legacy audit fields are populated.
    - ``status='error'``: Unrecoverable error during generation.
    """
    status: Literal["completed", "requires_input", "error"] = Field(
        ..., description="Generation status"
    )
    # --- requires_input fields ---
    session_id: Optional[str] = Field(None, description="Resume token (present when status=requires_input)")
    questions: Optional[List[InterrogatorQuestion]] = Field(None, description="Questions to show the user")
    # --- completed fields ---
    cv_data: Optional[CVData] = Field(None, description="Generated CV data (present when status=completed)")
    pdf_path: Optional[str] = Field(None, description="Path to generated PDF (present when status=completed)")
    # --- legacy / backward-compat fields (present when status=completed) ---
    verification: Optional[VerificationResult] = None
    missing_info: Optional[List[MissingInformation]] = None
    ats_validation: Optional[ATSValidation] = None
    logs: Optional[List[AgentLog]] = None
    # --- feedback loop field (present when status=completed via resume) ---
    extracted_suggestions: Optional[List["SuggestedChange"]] = Field(
        None,
        description=(
            "Profile suggestions extracted from user's positive Interrogator answers. "
            "Present only when status=completed via POST /generate-cv/resume. "
            "Frontend should display these as profile update proposals (same shape as "
            "the /profile/interview/chat suggested_changes)."
        )
    )
    # --- tracker integration fields (present when status=completed) ---
    cv_history_id: Optional[str] = Field(
        None,
        description="UUID of the cv_history row created for this generation run. "
                    "Used by the frontend to link an Application Tracker entry."
    )
    job_title: Optional[str] = Field(
        None,
        description="Job title extracted from the posting by the Architect agent."
    )
    company: Optional[str] = Field(
        None,
        description="Company name extracted from the posting by the Architect agent."
    )

class SectionDirective(BaseModel):
    """Instruction spécifique pour une section du CV"""
    section: str = Field(..., description="Nom de la section (Ex: Experience, Skills)")
    directive: str = Field(..., description="Consigne de rédaction (Ex: Focus sur le leadership)")

class CVBlueprint(BaseModel):
    """Le plan stratégique généré par l'Architecte"""
    job_title: str = Field(..., description="Titre exact du poste extrait de l'offre (ex: 'Data Engineer')")
    company: str = Field(..., description="Nom de la société recrutrice extrait de l'offre (ex: 'Accenture' ou 'Non mentionné')")
    target_role_title: str = Field(..., description="Le titre exact du poste cible")
    strategic_angle: str = Field(..., description="L'angle d'attaque principal (USP)")
    key_competencies: List[str] = Field(..., description="Top 5 compétences techniques")
    section_order: List[str] = Field(..., description="Ordre optimal des sections")
    section_directives: List[SectionDirective] = Field(..., description="Stratégie par section")
    critical_gaps: List[str] = Field(default_factory=list, description="Compétences manquantes critiques")
    alignment_warnings: List[str] = Field(default_factory=list, description="Alertes d'alignement Career Compass vs offre")

class ArchitectOutput(BaseModel):
    """Wrapper pour la réponse de l'agent"""
    blueprint: CVBlueprint


class ChatRequest(BaseModel):
    """Request structure for the Interviewer chat endpoint"""
    message: str = Field(..., description="User's message")
    history: List[Dict[str, str]] = Field(default_factory=list, description="Chat history (role/content)")
    current_profile: Dict[str, Any] = Field(default_factory=dict, description="Current user profile JSON")


class SuggestedChange(BaseModel):
    """A single suggested change to the user profile"""
    type: str = Field(..., description="Type of change: experience, education, skill, language, project, hobby, preference, canton")
    action: Literal["upsert", "delete"] = Field("upsert", description="Action to perform: upsert (add/modify) or delete (remove existing item)")
    emoji: Optional[str] = Field(None, description="Contextual emoji for the card (e.g. 🔒, ⚽, 💻)")
    data: Any = Field(..., description="Payload for the change (structure depends on type)")


class ChatResponse(BaseModel):
    """Response structure for the Interviewer chat endpoint"""
    response: str = Field(..., description="Agent's response")
    suggested_changes: List[SuggestedChange] = Field(default_factory=list, description="List of suggested profile changes")


# ===== Utility Models =====

class DocumentUploadError(BaseModel):
    """Standard error payload returned when an upload is rejected.

    Returned as the ``detail`` field of HTTP 413 / 409 responses so that the
    frontend can display a localized, actionable message without parsing raw
    strings.

    Attributes:
        code:      Machine-readable error code (``FILE_TOO_LARGE`` or
                   ``DOCUMENT_LIMIT_EXCEEDED``).
        message:   Human-readable reason (French / English depending on locale).
        filename:  The offending file name, if applicable.
        limit:     The enforced limit (bytes or count, depending on code).
        current:   The actual value that triggered the rejection.
    """
    code: Literal["FILE_TOO_LARGE", "DOCUMENT_LIMIT_EXCEEDED"]
    message: str
    filename: Optional[str] = None
    limit: int
    current: int


class APIErrorDetail(BaseModel):
    """Standardized error payload for API-level failures (e.g. provider down).

    Used as the ``detail`` field of HTTP 503 / 500 responses so that the
    frontend can display a structured, actionable message.
    """
    code: Literal["PROVIDER_CONNECTION_ERROR", "INTERNAL_ERROR"]
    message: str


class DocumentListResponse(BaseModel):
    """Response listing all documents currently indexed in the vector store."""
    documents: List[str]
    count: int


class LibraryDocumentMetadata(BaseModel):
    """Metadata for a single document stored in the persistent Document Library."""
    id: str
    filename: str
    mime_type: str
    uploaded_at: str  # ISO timestamp string


class LibraryListResponse(BaseModel):
    """Response listing all documents in the persistent Document Library."""
    documents: List[LibraryDocumentMetadata]
    count: int


class BridgeRequest(BaseModel):
    """Request to bridge library documents into the ephemeral FAISS index."""
    document_ids: List[str] = Field(..., description="Library document IDs to ingest into the RAG index")


class JobDescriptionParseResponse(BaseModel):
    """Response from the job-description PDF text extractor utility.

    This endpoint does NOT index the document into the vector store —
    it simply returns the raw extracted text so the frontend can display
    it and pass it to the CV generation pipeline.
    """
    text_content: str
    warnings: Optional[list[str]] = None


# ===== CV History Models =====

class CVHistoryListItem(BaseModel):
    """Lightweight item for the CV history list endpoint"""
    id: str
    job_title: str
    company: str
    generated_at: datetime
    ats_score: Optional[int] = None


class CVHistoryDetail(CVHistoryListItem):
    """Full snapshot for the CV history detail endpoint"""
    job_description_text: str
    cv_data: Dict[str, Any]
    pdf_path: str
    gatekeeper_validation: Dict[str, Any]  # Données de la Vue Robot


# ===== Dossier Checker Models =====

class DossierCheckRequest(BaseModel):
    """Request payload for the Dossier Checker analysis"""
    job_posting: str = Field(..., description="Full text of the job posting")
    cv_text: str = Field(..., description="Full text of the candidate's CV")
    cover_letter_text: Optional[str] = Field(None, description="Full text of the cover letter (optional)")
    library_document_ids: List[str] = Field(default_factory=list, description="IDs of library documents to include as supporting evidence")


class CheckItem(BaseModel):
    """A single mandatory verification item"""
    criterion: str = Field(..., description="Name of the criterion checked (e.g., 'Diplôme requis')")
    passed: bool = Field(..., description="Whether the criterion is met")
    details: str = Field(..., description="Explanation of the check result")


class SuggestionItem(BaseModel):
    """A single optional improvement suggestion"""
    category: Literal["certification", "experience", "document", "other"] = Field(..., description="Category of the suggestion")
    description: str = Field(..., description="Description of the suggestion")
    impact: Literal["high", "medium", "low"] = Field(..., description="Expected impact level")


class DossierCheckResponse(BaseModel):
    """Full response from the Dossier Checker analysis"""
    job_title: str = Field("", description="Job title extracted from the posting (for Application Tracker)")
    company: str = Field("Non mentionné", description="Company name extracted from the posting, or 'Non mentionné'")
    mandatory_checks: List[CheckItem] = Field(default_factory=list, description="List of mandatory verification items")
    optional_suggestions: List[SuggestionItem] = Field(default_factory=list, description="List of optional improvement suggestions")
    missing_documents: List[str] = Field(default_factory=list, description="List of documents that should be provided")
    general_feedback: str = Field("", description="General feedback on the application dossier")


# ===== Application Tracker Models =====

class ApplicationStatus(str, Enum):
    """Status of a job application — French-labelled pipeline stages."""
    RELANCE = "relance"
    ENTRETIEN = "entretien"
    OFFRE = "offre"
    REFUSE = "refuse"
    SANS_REPONSE = "sans_reponse"


class ApplicationCreate(BaseModel):
    """Payload to create a new tracked application."""
    job_title: str = Field(..., description="Job title from the posting")
    company: str = Field(..., description="Hiring company name")
    status: ApplicationStatus = Field(default=ApplicationStatus.SANS_REPONSE, description="Current pipeline stage")
    application_date: str = Field(..., description="Date of application (ISO 8601 date string, e.g. '2026-03-13')")
    interview_date: Optional[str] = Field(None, description="Scheduled interview date (ISO 8601)")
    contact_person: Optional[str] = Field(None, description="Recruiter or contact name")
    documents_sent: List[str] = Field(default_factory=list, description="List of document labels sent (e.g. ['CV', 'Lettre'])")
    job_posting: Optional[str] = Field(None, description="Full job posting text")
    notes: Optional[str] = Field(None, description="Free-form user notes")
    cv_history_id: Optional[str] = Field(None, description="Linked CV generation ID (FK to cv_history.id)")


class ApplicationUpdate(BaseModel):
    """Partial update payload — every field is optional."""
    job_title: Optional[str] = None
    company: Optional[str] = None
    status: Optional[ApplicationStatus] = None
    application_date: Optional[str] = None
    interview_date: Optional[str] = None
    contact_person: Optional[str] = None
    documents_sent: Optional[List[str]] = None
    job_posting: Optional[str] = None
    notes: Optional[str] = None
    cv_history_id: Optional[str] = None


class ApplicationResponse(ApplicationCreate):
    """Full application record returned by the API."""
    id: str = Field(..., description="UUID of the application")
    applied_at: datetime = Field(..., description="Row creation timestamp")
    updated_at: datetime = Field(..., description="Last modification timestamp")


class EmailRecord(BaseModel):
    """Parsed .eml email attached to an application."""
    id: str = Field(..., description="UUID of the email record")
    application_id: str = Field(..., description="FK to applications.id")
    sender: str = Field("", description="From header")
    recipient: str = Field("", description="To header")
    subject: str = Field("", description="Subject header")
    date: str = Field("", description="Parsed date in ISO 8601 UTC")
    body_text: str = Field("", description="Plain-text body extracted from the email")
    file_path: str = Field("", description="Relative path to the saved .eml file in storage/emails/")


class TrackerAnalysisResponse(BaseModel):
    """AI analysis of application tracker data — career advice based on success/failure patterns."""
    summary: str = Field(..., description="Textual summary of the analysis")
    suggestions: List[SuggestedChange] = Field(default_factory=list, description="Profile improvement suggestions")
