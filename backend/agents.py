# Penta-Agents Implementation with OpenRouter & Instructor
from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Dict, Any
from openai import AsyncOpenAI
import instructor
import json
import hashlib
import time
from datetime import datetime
import asyncio
from cache_tool import Cache
import os
from prompt_loader import PromptLoader
from models import (
    CVData, ExperienceEntry, EvidenceSource, AgentRole, AgentLog,
    CVBlueprint, ArchitectOutput, VerificationResult, MissingInformation, ATSValidation, JobPosting,
    JobAnalysis, WriterCVOutput, LanguageEntry, ProjectEntry, HobbyEntry, EducationEntry, SkillCategory
)


# ===== Agent Response Models (for Instructor) =====

class JobAnalysisResponse(BaseModel):
    """Response wrapper matching analyst_prompt.txt nested format"""
    job_analysis: Dict[str, Any]
    structured_skills: Dict[str, List[str]]
    
    @field_validator('structured_skills')
    @classmethod
    def validate_required_keys(cls, v):
        """Ensure required skill categories are present"""
        required_keys = ['systems_admin', 'scripting_auto', 'support_logistics', 'soft_skills_lang']
        for key in required_keys:
            if key not in v:
                v[key] = []
        return v


class WriterExperienceEntry(BaseModel):
    """Experience entry in Writer output"""
    title: str
    company: str
    date_range: str
    description_bullets: List[str]


class WriterResponse(BaseModel):
    """Structured CV output from Writer Agent matching writer_prompt.txt"""
    summary: str
    experiences: List[WriterExperienceEntry]
    education: List[EducationEntry]
    skills: List[SkillCategory]
    languages: List[LanguageEntry]
    projects: List[ProjectEntry]
    hobbies: List[HobbyEntry]
    ats_compatibility_score: int = Field(ge=0, le=100)
    job_keywords: List[str]


class AuditorVerification(BaseModel):
    """Structured verification from Auditor Agent matching auditor_prompt.txt"""
    verified: bool
    evidence_score: float = Field(ge=0.0, le=1.0)
    verified_claims: List[str] = Field(default_factory=list)
    missing_evidence: List[str] = Field(default_factory=list)
    suspicious_claims: List[str] = Field(default_factory=list)


class MissingInfoEntry(BaseModel):
    """Single missing information entry from Interrogator"""
    category: str
    description: str
    suggested_questions: List[str]
    priority: int = Field(ge=1, le=5)


class InterrogatorResponse(BaseModel):
    """Response from Interrogator Agent - list of missing info"""
    items: List[MissingInfoEntry]


class GatekeeperValidation(BaseModel):
    """Structured validation from Gatekeeper Agent"""
    score: int = Field(ge=0, le=100)
    passed: bool
    missing_keywords: List[str] = Field(default_factory=list)
    formatting_issues: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)


# ===== Utility Classes =====

class CacheKey:
    """Cache key generator"""
    @staticmethod
    def generate(data: str, agent: str) -> str:
        """Generate unique cache key"""
        hash_input = f"{agent}:{data}"
        return hashlib.md5(hash_input.encode()).hexdigest()


class OpenRouterClient:
    """OpenRouter API client with caching (Async)"""
    
    def __init__(self, api_key: str, model: str, cache_enabled: bool = True):
        self.client = instructor.from_openai(
            AsyncOpenAI(
                api_key=api_key,
                base_url="https://openrouter.ai/api/v1"
            ),
            mode=instructor.Mode.JSON
        )
        self.model = model
        self.cache_enabled = cache_enabled
        self.cache = Cache(ttl=3600) if cache_enabled else None
        
    async def generate_with_cache(self, prompt: str, response_model: type, agent_name: str) -> Any:
        """Generate response with caching"""
        if not self.cache_enabled or self.cache is None:
            return await self._generate(prompt, response_model)
        
        cache_key = CacheKey.generate(prompt, agent_name)
        
        # Try cache first
        cached = self.cache.get(cache_key)
        if cached:
            return response_model(**json.loads(cached))
        
        # Generate new response
        response = await self._generate(prompt, response_model)
        
        # Cache the response
        self.cache.set(cache_key, json.dumps(response.model_dump()))
        return response
    
    async def _generate(self, prompt: str, response_model: type) -> Any:
        """Raw generation call"""
        response = await self.client.chat.completions.create(
            model=self.model,
            messages=[{"role": "user", "content": prompt}],
            response_model=response_model,
            max_retries=2,
        )
        return response


# ===== Agent Classes =====

class ArchitectAgent:
    """
    Architecte (Ex-Analyst): Ne fait pas de résumé, mais définit la STRATÉGIE.
    Utilise le fichier 'architect_persona.txt' (ou .md).
    """
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
    
    async def create_blueprint(self, job_posting: str, max_retries: int = 2) -> CVBlueprint:
        """
        Analyse l'offre et génère un Plan Directeur (Blueprint) pour le Writer.
        """
        # Charge le prompt 'architect_persona' que tu as créé
        prompt_template = PromptLoader.load_prompt("architect_persona")
            
        prompt = prompt_template.replace("{job_posting}", job_posting)
        
        for attempt in range(max_retries + 1):
            try:
                # On appelle le modèle avec la structure stricte ArchitectOutput
                result = await self.client.generate_with_cache(
                    prompt, ArchitectOutput, "architect"
                )
                
                print(f"✅ Architecte : Stratégie définie -> {result.blueprint.strategic_angle}")
                return result.blueprint
                
            except Exception as e:
                if attempt == max_retries:
                    raise ValueError(f"L'Architecte a échoué après {max_retries + 1} tentatives: {e}")
                print(f"⚠️ Tentative {attempt + 1} échouée, nouvelle essai... ({e})")


class WriterAgent:
    """Writer: Rédige le contenu au format JSON Resume standard"""
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
    
    async def generate_cv_content(
        self, 
        blueprint, # On attend maintenant un objet CVBlueprint (et non plus JobAnalysis)
        user_documents: List[str],
        evidence_map: Dict[str, List[EvidenceSource]],
        user_profile: Optional[Dict] = None  # NEW: Structured user profile
    ) -> WriterCVOutput:
        """Generate CV content based on ARCHITECT BLUEPRINT, USER PROFILE and evidence"""
        
        # Format user documents
        evidence_text = "\n\n".join([f"Document {i+1}:\n{doc}" for i, doc in enumerate(user_documents)])
        
        # Format evidence map
        evidence_map_json = json.dumps(
            [{
                "doc_id": doc_id, 
                "sources": [{"content": s.content, "score": s.relevance_score} for s in sources]
            } for doc_id, sources in evidence_map.items()],
            indent=2,
            ensure_ascii=False
        )
        
        # Format Blueprint as JSON
        blueprint_json = json.dumps(blueprint.model_dump(), indent=2, ensure_ascii=False)
        
        # Format User Profile as JSON (NEW)
        profile_json = json.dumps(user_profile or {}, indent=2, ensure_ascii=False)
        
        prompt_template = PromptLoader.load_prompt("writer_persona")

        # Utilisation de .replace pour éviter les problèmes de clés contenant des caractères spéciaux
        prompt = prompt_template.replace("{blueprint}", blueprint_json).replace("{profile}", profile_json).replace("{user_documents}", evidence_text).replace("{evidence_map}", evidence_map_json)

        
        # L'appel au LLM reste le même, car le format de sortie WriterResponse n'a pas changé
        result = await self.client.generate_with_cache(prompt, WriterResponse, "writer")
        
        # Conversion
        experiences = [
            ExperienceEntry(
                title=exp.title,
                company=exp.company,
                date_range=exp.date_range,
                description_bullets=exp.description_bullets,
                evidence_sources=[]
            )
            for exp in result.experiences
        ]
        
        return WriterCVOutput(
            summary=result.summary,
            experiences=experiences,
            education=result.education,
            skills=result.skills,
            languages=result.languages,
            projects=result.projects,
            hobbies=result.hobbies,
            ats_compatibility_score=result.ats_compatibility_score,
            job_keywords=result.job_keywords
        )


class AuditorAgent:
    """Auditor (Hostile): Vérifie la véracité en comparant chaque ligne aux documents locaux"""
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
    
# Dans la classe AuditorAgent
    async def verify_cv_content(
        self,
        cv_content: WriterCVOutput,
        source_documents: List[str],
        blueprint # Reçoit maintenant le CVBlueprint
    ) -> VerificationResult:
        """Verify CV content against evidence AND Architect strategy"""
        
        doc_text = "\n\n".join([f"Document {i+1}:\n{doc}" for i, doc in enumerate(source_documents)])
        cv_content_json = json.dumps(cv_content.model_dump(), indent=2, ensure_ascii=False)
        blueprint_json = json.dumps(blueprint.model_dump(), indent=2, ensure_ascii=False)
        
        prompt_template = PromptLoader.load_prompt("auditor_persona")
        
        # Safely inject variables to avoid KeyError with special characters in placeholders
        prompt = prompt_template.replace("{cv_content}", cv_content_json).replace("{user_documents}", doc_text).replace("{blueprint}", blueprint_json)
        
        # L'appel au LLM
        return await self.client.generate_with_cache(
            prompt, VerificationResult, "auditor"
        )

class InterrogatorAgent:
    """Interrogator: Déclenche une notification UI si une preuve manque"""
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
    
# Dans la classe InterrogatorAgent
    async def identify_missing_information(
        self,
        missing_evidence: List[str],
        suspicious_claims: List[str],
        blueprint # Remplace job_analysis par blueprint
    ) -> List[MissingInformation]:
        """Identify missing info based on Auditor findings and Architect Strategy"""
        
        missing_evidence_json = json.dumps(missing_evidence, indent=2, ensure_ascii=False)
        suspicious_claims_json = json.dumps(suspicious_claims, indent=2, ensure_ascii=False)
        # On sérialise le blueprint
        blueprint_json = json.dumps(blueprint.model_dump(), indent=2, ensure_ascii=False)
        
        try:
            prompt_template = PromptLoader.load_prompt("interrogator_persona")
        except FileNotFoundError:
            # Fallback (attention, l'ancien prompt plantera peut-être s'il cherche job_analysis)
            # Mieux vaut avoir créé le fichier persona.
            prompt_template = PromptLoader.load_prompt("interrogator_persona")
        
        # Safely inject variables to avoid KeyError with special characters in placeholders
        prompt = prompt_template.replace("{missing_evidence}", missing_evidence_json).replace("{suspicious_claims}", suspicious_claims_json).replace("{blueprint}", blueprint_json)
        
        result = await self.client.generate_with_cache(
            prompt, InterrogatorResponse, "interrogator"
        )
        
        return [
            MissingInformation(
                category=item.category,
                description=item.description,
                suggested_questions=item.suggested_questions,
                priority=item.priority
            )
            for item in result.items
        ]

class GatekeeperAgent:
    """Gatekeeper: Simule un parsing ATS sur le texte brut du PDF généré"""
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
    
    async def validate_pdf_content(
        self,
        pdf_text: str,
        job_keywords: List[str],
        cv_content: CVData
    ) -> ATSValidation:
        """Validate PDF content as an ATS would"""
        pdf_text_limited = pdf_text[:2000]  # Limit to prevent token issues
        job_keywords_json = json.dumps(job_keywords, indent=2, ensure_ascii=False)
        cv_content_json = json.dumps(cv_content.model_dump(), indent=2, ensure_ascii=False)
        
        prompt_template = PromptLoader.load_prompt("gatekeeper_prompt")
        prompt = prompt_template.format(
            pdf_text=pdf_text_limited,
            job_keywords=job_keywords_json,
            cv_data=cv_content_json
        )
        
        validation = await self.client.generate_with_cache(
            prompt, GatekeeperValidation, "gatekeeper"
        )
        
        return ATSValidation(
            score=validation.score,
            passed=validation.passed,
            missing_keywords=validation.missing_keywords,
            formatting_issues=validation.formatting_issues,
            recommendations=validation.recommendations
        )


class CVParserAgent:
    """CV Parser: Extracts structured profile data from raw CV text"""
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model, cache_enabled=False)  # No cache for parsing
    
    async def parse_cv_to_profile(self, cv_text: str) -> Dict[str, Any]:
        """
        Parse raw CV text and extract structured UserProfile data.
        Returns a dict matching the UserProfile schema.
        """
        from models import UserProfile
        
        prompt_template = PromptLoader.load_prompt("cv_parser_persona")
        
        # Get the JSON schema for UserProfile
        profile_schema = UserProfile.model_json_schema()
        schema_str = json.dumps(profile_schema, indent=2, ensure_ascii=False)
        
        prompt = prompt_template.replace("{cv_text}", cv_text).replace("{schema}", schema_str)
        
        try:
            # Use UserProfile directly as response model for structured extraction
            result = await self.client._generate(prompt, UserProfile)
            return result.model_dump()
        except Exception as e:
            print(f"CV parsing error: {e}")
            # Return partial/empty profile on error
            return UserProfile().model_dump()

AnalystAgent = ArchitectAgent

# ===== Main Orchestration System =====

class PentaAgentsSystem:
    """Orchestration system for Penta-Agents"""
    
    def __init__(self, api_key: str, model: str):
        self.analyst = AnalystAgent(api_key, model)
        self.writer = WriterAgent(api_key, model)
        self.auditor = AuditorAgent(api_key, model)
        self.interrogator = InterrogatorAgent(api_key, model)
        self.gatekeeper = GatekeeperAgent(api_key, model)
        self.logs: List[AgentLog] = []
    
    def log(self, role: AgentRole, message: str, status: str = "running"):
        """Add agent log for UI display"""
        self.logs.append(AgentLog(
            role=role,
            timestamp=time.time(),
            message=message,
            status=status
        ))
    
    async def generate(
        self,
        job_posting: str,
        user_documents: List[str],
        evidence_map: Dict[str, List[EvidenceSource]],
        user_profile: Optional[Dict] = None  # NEW: User profile for factual information
    ):
        self.logs = []
        
        # 1. ARCHITECTE
        self.log(AgentRole.ANALYST, "Définition de la stratégie (Blueprint)...")
        try:
            blueprint = await self.analyst.create_blueprint(job_posting)
            self.log(AgentRole.ANALYST, f"Stratégie : {blueprint.strategic_angle}", "completed")
        except Exception as e:
            self.log(AgentRole.ANALYST, f"Erreur Architecte : {e}", "error")
            raise

        # 2. WRITER
        self.log(AgentRole.WRITER, "Rédaction du contenu...")
        try:
            cv_content = await self.writer.generate_cv_content(
                blueprint, user_documents, evidence_map, user_profile  # PASS PROFILE
            )
            self.log(AgentRole.WRITER, "Contenu généré", "completed")
        except Exception as e:
            self.log(AgentRole.WRITER, f"Erreur Writer : {e}", "error")
            raise
        
        # 3. AUDITOR (Version BMAD : Vérifie Preuves + Blueprint)
        self.log(AgentRole.AUDITOR, "Audit de vérité et conformité...")
        try:
            # Plus besoin de JobAnalysis factice, on passe le Blueprint
            verification = await self.auditor.verify_cv_content(
                cv_content, user_documents, blueprint
            )
            
            # Log enrichi avec le score de conformité
            compliance_msg = ""
            if verification.blueprint_compliance:
                compliance_msg = f" | Conformité Stratégie: {verification.blueprint_compliance.score}/100"
            
            self.log(
                AgentRole.AUDITOR,
                f"Preuves : {verification.evidence_score:.0%}{compliance_msg}",
                "completed"
            )
        except Exception as e:
            self.log(AgentRole.AUDITOR, f"Erreur Auditor : {e}", "error")
            raise
        
        # 4. INTERROGATOR (Réparé et Activé)
        missing_info = []
        # On lance l'interrogator s'il y a des problèmes OU si la compliance au blueprint est faible
        has_issues = len(verification.missing_evidence) > 0 or len(verification.suspicious_claims) > 0
        
        if has_issues:
            self.log(AgentRole.INTERROGATOR, "Analyse des blocages stratégiques...")
            try:
                missing_info = await self.interrogator.identify_missing_information(
                    verification.missing_evidence,
                    verification.suspicious_claims,
                    blueprint # On passe le Blueprint ici !
                )
                
                # Petit log intelligent : Compte les priorités 1 (Bloquants)
                blockers = sum(1 for i in missing_info if i.priority == 1)
                status_msg = f"{len(missing_info)} questions générées"
                if blockers > 0:
                    status_msg += f" (DONT {blockers} BLOQUANTS)"
                
                self.log(AgentRole.INTERROGATOR, status_msg, "completed")
                
            except Exception as e:
                self.log(AgentRole.INTERROGATOR, f"Erreur Interrogator : {e}", "error")
        else:
            self.log(AgentRole.INTERROGATOR, "Feu vert : Aucune question nécessaire", "completed")
        
        # 5. GATEKEEPER
        self.log(AgentRole.GATEKEEPER, "Prêt pour validation ATS", "running")
        
        return {
            "cv_content": cv_content,
            "verification": verification,
            "missing_info": missing_info,
            "blueprint": blueprint
        }
