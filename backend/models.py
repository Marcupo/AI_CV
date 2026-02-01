# Pydantic Models for CV Data
from pydantic import BaseModel, Field
from typing import List, Optional, Dict
from enum import Enum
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
    experiences: List[ExperienceEntry]
    education: List[EducationEntry] = Field(default_factory=list)
    skills: List[SkillCategory]
    languages: List[LanguageEntry] = Field(default_factory=list)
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


class AgentLog(BaseModel):
    """Agent execution log for UI real-time display"""
    role: AgentRole
    timestamp: float
    message: str
    status: str = "running"  # running, completed, error


class UploadDocument(BaseModel):
    """Uploaded document metadata"""
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    filename: str
    content: str
    embeddings: Optional[List[float]] = None
    chunks: List[str] = Field(default_factory=list)


# ===== User Profile Models =====

class UserProfilePersonalInfo(BaseModel):
    """Personal contact information"""
    first_name: Optional[str] = Field(None, description="User's first name")
    last_name: Optional[str] = Field(None, description="User's last name")
    address: Optional[str] = Field(None, description="Full address")
    email: Optional[str] = Field(None, description="Contact email")
    phone: Optional[str] = Field(None, description="Phone number")
    nationality: Optional[str] = Field(None, description="Nationality")
    availability: Optional[str] = Field(None, description="Availability (e.g., 'Immediate', '2 weeks notice')")
    linkedin_url: Optional[str] = Field(None, description="LinkedIn profile URL")
    portfolio_url: Optional[str] = Field(None, description="Portfolio or personal website URL")
    gender: Optional[str] = Field(None, description="Gender")
    age: Optional[int] = Field(None, description="Age")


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


class UserProfileLanguage(BaseModel):
    """Language skill for user profile"""
    language: str = Field(..., description="Language name")
    level: str = Field(..., description="CEFR level (A1, A2, B1, B2, C1, C2, Native)")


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


class UserProfile(BaseModel):
    """Complete structured user profile - source of truth for factual information"""
    personal_info: UserProfilePersonalInfo = Field(default_factory=UserProfilePersonalInfo)
    education: List[UserProfileEducation] = Field(default_factory=list)
    experiences: List[UserProfileExperience] = Field(default_factory=list)
    languages: List[UserProfileLanguage] = Field(default_factory=list)
    projects: List[UserProfileProject] = Field(default_factory=list)
    hobbies: List[UserProfileHobby] = Field(default_factory=list)
    skills: List[SkillCategory] = Field(default_factory=list, description="List of structured skills with categories")


class ProfileCompleteness(BaseModel):
    """Profile completeness analysis result"""
    score: int = Field(..., ge=0, le=100, description="Completeness score 0-100")
    filled_fields: int = Field(..., description="Number of filled fields")
    total_fields: int = Field(..., description="Total number of trackable fields")
    next_actions: List[str] = Field(default_factory=list, description="Suggested actions to improve profile")


class UserSettings(BaseModel):
    """User settings stored in SQLite"""
    openrouter_api_key: Optional[str] = None
    model: str = "anthropic/claude-3.5-sonnet"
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


class ATSValidation(BaseModel):
    """Gatekeeper Agent validation result"""
    score: int
    passed: bool
    missing_keywords: List[str]
    formatting_issues: List[str]
    recommendations: List[str]


class CVGenerationRequest(BaseModel):
    """Request for CV generation"""
    job_posting: str
    user_context: Optional[str] = None
    model: Optional[str] = None


class CVGenerationResponse(BaseModel):
    """Response from CV generation"""
    cv_data: CVData
    verification: VerificationResult
    missing_info: List[MissingInformation]
    ats_validation: ATSValidation
    logs: List[AgentLog]
    generated_pdf_path: Optional[str] = None

class SectionDirective(BaseModel):
    """Instruction spécifique pour une section du CV"""
    section: str = Field(..., description="Nom de la section (Ex: Experience, Skills)")
    directive: str = Field(..., description="Consigne de rédaction (Ex: Focus sur le leadership)")

class CVBlueprint(BaseModel):
    """Le plan stratégique généré par l'Architecte"""
    target_role_title: str = Field(..., description="Le titre exact du poste cible")
    strategic_angle: str = Field(..., description="L'angle d'attaque principal (USP)")
    key_competencies: List[str] = Field(..., description="Top 5 compétences techniques")
    section_order: List[str] = Field(..., description="Ordre optimal des sections")
    section_directives: List[SectionDirective] = Field(..., description="Stratégie par section")
    critical_gaps: List[str] = Field(default_factory=list, description="Compétences manquantes critiques")

class ArchitectOutput(BaseModel):
    """Wrapper pour la réponse de l'agent"""
    blueprint: CVBlueprint