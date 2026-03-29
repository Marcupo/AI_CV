# Penta-Agents Implementation with OpenRouter & Instructor
from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Dict, Any, Literal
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
    JobAnalysis, WriterCVOutput, LanguageEntry, ProjectEntry, HobbyEntry, EducationEntry, SkillCategory,
    KeywordMatch, KnockOutCheck,
    DossierCheckResponse, CheckItem, SuggestionItem,
)
import logging

logger = logging.getLogger(__name__)


# ===== Agent Response Models (for Instructor) =====

class InterviewerResponseStructure(BaseModel):
    """Structure for Interviewer Agent response"""
    response: str
    suggested_changes: List[Dict[str, Any]] = Field(default_factory=list)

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
    """Structured validation from Gatekeeper Agent — ATS keyword matrix + KO checks"""
    overall_score: int = Field(ge=0, le=100)
    knock_out_checks: List[KnockOutCheck] = Field(default_factory=list)
    keyword_matrix: List[KeywordMatch]
    ats_readability: Literal["high", "medium", "low"]
    feedback_summary: str


# ===== Utility Classes =====

class CacheKey:
    """Cache key generator"""
    @staticmethod
    def generate(data: str, agent: str) -> str:
        """Generate unique cache key"""
        hash_input = f"{agent}:{data}"
        return hashlib.md5(hash_input.encode()).hexdigest()


class OpenRouterClient:
    """OpenRouter API client with caching (Async) + Reasoning Model Fallback"""
    
    def __init__(self, api_key: str, model: str, cache_enabled: bool = True):
        from config import settings
        
        self.provider = settings.provider
        self.base_url = "https://openrouter.ai/api/v1"
        self.api_key = api_key
        
        if self.provider == "antigravity":
            self.base_url = settings.antigravity_base_url
            self.api_key = settings.antigravity_api_key
            # If using Antigravity, we might want to override the model or use the one passed
            # For now, let's respect the passed model but Antigravity has its own defaults in config
            if settings.antigravity_model:
                 self.model = settings.antigravity_model
        
        raw_client = AsyncOpenAI(
            api_key=self.api_key,
            base_url=self.base_url
        )
        self.client = instructor.from_openai(raw_client, mode=instructor.Mode.JSON)
        self.raw_client = AsyncOpenAI(
            api_key=self.api_key,
            base_url=self.base_url
        )
        self.model = model if self.provider != "antigravity" else settings.antigravity_model
        self.cache_enabled = cache_enabled
        self.cache = Cache(ttl=3600) if cache_enabled else None

    @staticmethod
    def _extract_json_from_text(text: str) -> str:
        """Extract JSON from text that may contain <think> tags or other wrapper content."""
        import re
        if not text:
            return ""
        
        # Remove <think>...</think> blocks
        cleaned = re.sub(r'<think>.*?</think>', '', text, flags=re.DOTALL).strip()
        
        # Try to find a JSON object {...}
        match = re.search(r'\{.*\}', cleaned, flags=re.DOTALL)
        if match:
            return match.group(0)
        
        return cleaned

    async def _fallback_raw_call(self, messages: List[Dict[str, str]], response_model: type) -> Any:
        """Fallback: call raw OpenAI client, extract JSON from reasoning/content, parse manually."""
        logger.warning("[OpenRouterClient] Instructor failed. Trying raw API fallback for reasoning model...")
        
        raw_response = await self.raw_client.chat.completions.create(
            model=self.model,
            messages=messages,
        )
        
        choice = raw_response.choices[0].message
        content = choice.content or ""
        
        # Try reasoning fields if content is empty
        reasoning = ""
        if hasattr(choice, 'reasoning_content') and choice.reasoning_content:
            reasoning = choice.reasoning_content
        elif hasattr(choice, 'reasoning') and choice.reasoning:
            reasoning = choice.reasoning
        
        # Determine which text to parse
        text_to_parse = content if content.strip() else reasoning
        
        if not text_to_parse.strip():
            raise ValueError("Both content and reasoning fields are empty in API response")
        
        # Extract JSON
        json_str = OpenRouterClient._extract_json_from_text(text_to_parse)
        if not json_str:
            raise ValueError(f"Could not extract JSON from response: {text_to_parse[:200]}")
        
        # Parse with Pydantic model
        parsed = json.loads(json_str)
        logger.debug("[OpenRouterClient] Fallback succeeded — parsed %d keys from reasoning field", len(parsed))
        return response_model(**parsed)
        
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
        """Generation call with single prompt + reasoning model fallback"""
        messages = [{"role": "user", "content": prompt}]
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                response_model=response_model,
                max_retries=2,
            )
            return response
        except Exception as e:
            if "json" in str(e).lower() or "eof" in str(e).lower() or "validation" in str(e).lower():
                return await self._fallback_raw_call(messages, response_model)
            raise

    async def _generate_with_messages(self, messages: List[Dict[str, str]], response_model: type) -> Any:
        """Multi-message generation with reasoning model fallback"""
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                response_model=response_model,
                max_retries=2,
            )
            return response
        except Exception as e:
            if "json" in str(e).lower() or "eof" in str(e).lower() or "validation" in str(e).lower():
                return await self._fallback_raw_call(messages, response_model)
            raise

    async def generate_chat(self, messages: List[Dict[str, str]], response_model: type) -> Any:
        """Generate response from a full conversation (no cache — conversations are unique)"""
        return await self._generate_with_messages(messages, response_model)


# ===== Agent Classes =====

class ArchitectAgent:
    """
    Architecte (Ex-Analyst): Ne fait pas de résumé, mais définit la STRATÉGIE.
    Utilise le fichier 'architect_persona.txt' (ou .md).
    """
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
    
    async def create_blueprint(self, job_posting: str, career_goals: Optional[Dict] = None, max_retries: int = 2) -> CVBlueprint:
        """
        Analyse l'offre et génère un Plan Directeur (Blueprint) pour le Writer.
        Intègre le Career Compass pour détecter les incompatibilités.
        """
        # Charge le prompt 'architect_persona' que tu as créé
        prompt_template = PromptLoader.load_prompt("architect_persona")
        
        # Inject career goals if available
        career_goals_json = json.dumps(career_goals or {}, indent=2, ensure_ascii=False)
        
        prompt = prompt_template.replace("{job_posting}", job_posting)
        prompt = prompt.replace("{career_goals}", career_goals_json)
        
        for attempt in range(max_retries + 1):
            try:
                # On appelle le modèle avec la structure stricte ArchitectOutput
                result = await self.client.generate_with_cache(
                    prompt, ArchitectOutput, "architect"
                )
                
                logger.info("Architecte : [%s] %s → Stratégie → %s", result.blueprint.company, result.blueprint.job_title, result.blueprint.strategic_angle)
                if result.blueprint.alignment_warnings:
                    for w in result.blueprint.alignment_warnings:
                        logger.warning("Career Compass Alert: %s", w)
                return result.blueprint
                
            except Exception as e:
                if attempt == max_retries:
                    raise ValueError(f"L'Architecte a échoué après {max_retries + 1} tentatives: {e}")
                logger.warning("Tentative %d échouée, nouvel essai... (%s)", attempt + 1, e)



class WriterAgent:
    """Writer: Rédige le contenu au format JSON Resume standard"""
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
    
    _TONE_INSTRUCTIONS = {
        "Formal/Corporate": (
            "TON FORMEL / CORPORATE : Utilise un vocabulaire soutenu et professionnel. "
            "Verbes d'action : 'A piloté', 'A orchestré', 'A supervisé', 'A conduit'. "
            "Structure classique et rigoureuse. Évite le jargon startup."
        ),
        "Modern/Startup": (
            "TON MODERNE / STARTUP : Utilise un ton dynamique, direct et impactant. "
            "Verbes d'action : 'A shipé', 'A boosté', 'A drivé le projet', 'A scalé'. "
            "Phrases courtes et percutantes. Vocabulaire tech/startup accepté."
        ),
        "Creative": (
            "TON CRÉATIF : Utilise des phrases originales et expressives. "
            "Métaphores et tournures personnelles acceptées. Mets en valeur la personnalité du candidat. "
            "Sois audacieux dans le choix des mots tout en restant professionnel."
        ),
        "Academic": (
            "TON ACADÉMIQUE : Utilise un registre recherche/académique. "
            "Verbes : 'A mené une étude', 'A publié', 'A contribué à la recherche en...'. "
            "Focus sur la méthodologie, la rigueur et les résultats mesurables."
        ),
    }

    async def generate_cv_content(
        self, 
        blueprint, # On attend maintenant un objet CVBlueprint (et non plus JobAnalysis)
        user_documents: List[str],
        evidence_map: Dict[str, List[EvidenceSource]],
        user_profile: Optional[Dict] = None,  # Structured user profile
        tone_preference: Optional[str] = None  # Career Compass tone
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
        
        # Build tone instructions
        tone_key = tone_preference or "Formal/Corporate"
        tone_instructions = self._TONE_INSTRUCTIONS.get(
            tone_key, self._TONE_INSTRUCTIONS["Formal/Corporate"]
        )
        
        prompt_template = PromptLoader.load_prompt("writer_persona")

        # Utilisation de .replace pour éviter les problèmes de clés contenant des caractères spéciaux
        prompt = (prompt_template
            .replace("{blueprint}", blueprint_json)
            .replace("{profile}", profile_json)
            .replace("{user_documents}", evidence_text)
            .replace("{evidence_map}", evidence_map_json)
            .replace("{tone_instructions}", tone_instructions)
        )

        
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
        cv_content: CVData,
        user_profile: Optional[Dict] = None,
        job_text: str = "",
    ) -> ATSValidation:
        """Validate PDF content as an ATS would — keyword matrix + mathematical score + KO checks"""
        pdf_text_limited = pdf_text[:3000]  # Limit to prevent token issues
        job_keywords_json = json.dumps(job_keywords, indent=2, ensure_ascii=False)
        cv_content_json = json.dumps(cv_content.model_dump(), indent=2, ensure_ascii=False)
        user_profile_json = json.dumps(user_profile or {}, indent=2, ensure_ascii=False)
        job_text_limited = (job_text or "")[:2000]  # Limit offer text
        
        prompt_template = PromptLoader.load_prompt("gatekeeper_prompt")
        prompt = prompt_template.format(
            pdf_text=pdf_text_limited,
            job_keywords=job_keywords_json,
            cv_data=cv_content_json,
            user_profile=user_profile_json,
            job_text=job_text_limited,
        )
        
        validation = await self.client.generate_with_cache(
            prompt, GatekeeperValidation, "gatekeeper"
        )
        
        # ── Weighted score derivation (Python-side, deterministic) ──
        WEIGHT_MAP = {"high": 3, "medium": 2, "low": 1}
        total_weight = sum(WEIGHT_MAP.get(km.importance, 2) for km in validation.keyword_matrix)
        found_weight = sum(
            WEIGHT_MAP.get(km.importance, 2)
            for km in validation.keyword_matrix if km.is_found
        )
        weighted_score = int(found_weight / total_weight * 100) if total_weight > 0 else 0

        missing_keywords = [
            km.keyword for km in validation.keyword_matrix if not km.is_found
        ]
        passed = weighted_score >= 75
        
        return ATSValidation(
            score=weighted_score,
            passed=passed,
            missing_keywords=missing_keywords,
            formatting_issues=[],
            recommendations=[validation.feedback_summary] if validation.feedback_summary else [],
            keyword_matrix=validation.keyword_matrix,
            ats_readability=validation.ats_readability,
            feedback_summary=validation.feedback_summary,
            knock_out_checks=validation.knock_out_checks or [],
            raw_pdf_text=pdf_text,
        )



class InterviewerAgent:
    """Profile Architect: Classifie intelligemment les informations du profil"""
    
    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)
        
    async def interview_user(
        self,
        message: str,
        history: List[Dict[str, str]],
        user_profile: Dict[str, Any]
    ) -> InterviewerResponseStructure:
        """
        Builds a multi-message conversation for context-aware interaction.
        """
        # Load system prompt
        prompt_template = PromptLoader.load_prompt("interviewer_persona")
        
        # Inject profile into system prompt
        profile_json = json.dumps(user_profile, indent=2, ensure_ascii=False)
        system_prompt = prompt_template.replace("{user_profile}", profile_json)\
                                       .replace("{history}", "voir messages ci-dessous")\
                                       .replace("{message}", "voir messages ci-dessous")
        
        # Build conversation messages
        messages = [
            {"role": "system", "content": system_prompt}
        ]
        
        # Add full conversation history
        for entry in history:
            role = entry.get("role", "user")
            content = entry.get("content", "")
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content})
        
        # Add current user message
        messages.append({"role": "user", "content": message})
        
        # Generate response (no cache — conversations are unique)
        return await self.client.generate_chat(
            messages, InterviewerResponseStructure
        )

    async def extract_suggestions_from_answers(
        self,
        answered_questions: List[Dict[str, str]],
        user_profile: Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        """Extract structured SuggestedChange objects from confirmed Interrogator answers.

        Single-shot LLM call (no conversation history). Each entry in
        ``answered_questions`` has:
          - ``question_text``: original question shown to the user
          - ``answer_details``:  user's free-text confirmation (may be empty)

        Returns list of raw ``SuggestedChange``-compatible dicts, ready for
        deduplication and packing into ``CVGenerationResponse.extracted_suggestions``.
        """
        if not answered_questions:
            return []

        profile_json = json.dumps(user_profile, indent=2, ensure_ascii=False)
        answers_text = "\n".join(
            f"- Question: {qa['question_text']}\n  Réponse: {qa.get('answer_details') or 'Confirmé (sans détail)'}"
            for qa in answered_questions
        )

        prompt = f"""Tu es un extracteur de profil professionnel.

L'utilisateur a confirmé les informations suivantes lors de la génération de son CV :

{answers_text}

Profil actuel (JSON) :
{profile_json}

Ta tâche : pour CHAQUE information confirmée ci-dessus qui n'est PAS déjà présente dans le profil actuel, génère un objet SuggestedChange.

Réponds UNIQUEMENT avec ce JSON valide :
{{
  "response": "Voici les suggestions extraites de vos réponses.",
  "suggested_changes": [
    {{
      "type": "<skill|language|experience|education|project|hobby>",
      "emoji": "<emoji pertinent>",
      "data": {{ ... }}
    }}
  ]
}}

Formats de data selon le type :
- skill      → {{"name": "<compétence>", "category": "<catégorie>"}}
- language   → {{"language": "<langue>", "level": "<niveau CEFR>"}}
- experience → {{"company": "<entreprise>", "position": "<poste>", "description": "<détail>"}}
- education  → {{"school": "<école>", "degree": "<diplôme>", "year": "<année>"}}
- project    → {{"name": "<projet>", "description": "<détail>"}}
- hobby      → {{"name": "<loisir>"}}

Règles : N'invente rien. Si déjà dans le profil, ignore. Si rien à extraire, retourne "suggested_changes": [].
"""

        try:
            result = await self.client._generate(prompt, InterviewerResponseStructure)
            return result.suggested_changes
        except Exception as e:
            logger.error("[InterviewerAgent] extract_suggestions_from_answers failed: %s", e)
            return []

    async def analyze_tracker_data(
        self,
        stats: Dict[str, Any],
        current_profile: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Analyse application tracker statistics and suggest profile improvements.

        Returns a dict with ``summary`` (str) and ``suggested_changes`` (list of
        SuggestedChange-compatible dicts).
        """
        profile_json = json.dumps(current_profile, indent=2, ensure_ascii=False)
        stats_json = json.dumps(stats, indent=2, ensure_ascii=False)

        prompt = f"""Tu es un architecte de carrière expert. Ton rôle est d'analyser les statistiques de candidatures d'un utilisateur et de proposer des ajustements concrets à son profil professionnel.

STATISTIQUES DE CANDIDATURES :
{stats_json}

PROFIL ACTUEL DE L'UTILISATEUR (JSON) :
{profile_json}

INSTRUCTIONS :
1. Analyse les patterns de succès (entretiens, offres) et d'échecs (refus).
2. Identifie les compétences manquantes, les cibles géographiques à ajuster, les types de postes mieux adaptés.
3. Rédige un résumé concis (3-5 phrases) de ton analyse.
4. Propose des ajustements sous forme de SuggestedChange.

Réponds UNIQUEMENT avec ce JSON valide :
{{
  "response": "<Résumé de l'analyse en 3-5 phrases. Mentionne les tendances observées, les points forts et les axes d'amélioration.>",
  "suggested_changes": [
    {{
      "type": "<skill|language|experience|education|project|hobby|preference|location>",
      "emoji": "<emoji pertinent>",
      "data": {{ ... }}
    }}
  ]
}}

Formats de data selon le type :
- skill      → {{"name": "<compétence>", "category": "<catégorie>"}}
- language   → {{"language": "<langue>", "level": "<niveau CEFR>"}}
- experience → {{"company": "<entreprise>", "position": "<poste>", "description": "<détail>"}}
- education  → {{"school": "<école>", "degree": "<diplôme>", "year": "<année>"}}
- project    → {{"name": "<projet>", "description": "<détail>"}}
- hobby      → {{"name": "<loisir>"}}
- location   → {{"name": "<lieu cible>"}}

Règles :
- N'invente rien. Base-toi UNIQUEMENT sur les statistiques fournies.
- Si une compétence est déjà dans le profil, ne la propose PAS.
- Si rien à suggérer, retourne "suggested_changes": [].
- Concentre-toi sur les actions les plus impactantes pour améliorer le taux de succès.
"""

        try:
            result = await self.client._generate(prompt, InterviewerResponseStructure)
            return {
                "summary": result.response,
                "suggested_changes": result.suggested_changes,
            }
        except Exception as e:
            logger.error("[InterviewerAgent] analyze_tracker_data failed: %s", e)
            return {"summary": "", "suggested_changes": []}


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
            logger.error("CV parsing error: %s", e)
            # Return partial/empty profile on error
            return UserProfile().model_dump()

class DossierCheckerAgent:
    """Dossier Checker: Analyse un dossier de candidature complet vs une offre d'emploi"""

    def __init__(self, api_key: str, model: str = "anthropic/claude-3.5-sonnet"):
        self.client = OpenRouterClient(api_key, model)

    async def analyze(
        self,
        job_posting: str,
        dossier_content: str,
    ) -> DossierCheckResponse:
        """Analyse the assembled dossier against the job posting.

        Args:
            job_posting: Full text of the job offer.
            dossier_content: Pre-assembled XML-tagged text containing CV,
                cover letter and supporting documents.

        Returns:
            A validated ``DossierCheckResponse``.
        """
        prompt_template = PromptLoader.load_prompt("dossier_checker_persona")

        prompt = (
            prompt_template
            .replace("{job_posting}", job_posting)
            .replace("{dossier_content}", dossier_content)
        )

        result = await self.client.generate_with_cache(
            prompt, DossierCheckResponse, "dossier_checker"
        )
        return result


# ===== Main Orchestration System =====

class PentaAgentsSystem:
    """Orchestration system for Penta-Agents"""
    
    def __init__(self, api_key: str, model: str):
        self.analyst = ArchitectAgent(api_key, model)
        self.writer = WriterAgent(api_key, model)
        self.auditor = AuditorAgent(api_key, model)
        self.interrogator = InterrogatorAgent(api_key, model)
        self.gatekeeper = GatekeeperAgent(api_key, model)
        self.interviewer = InterviewerAgent(api_key, model)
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
        user_profile: Optional[Dict] = None,  # User profile for factual information
        career_goals: Optional[Dict] = None  # Career Compass goals
    ):
        self.logs = []
        
        # Extract tone_preference from career_goals
        tone_preference = None
        if career_goals:
            tone_preference = career_goals.get("tone_preference", None)
        
        # 1. ARCHITECTE
        self.log(AgentRole.ANALYST, "Définition de la stratégie (Blueprint)...")
        try:
            blueprint = await self.analyst.create_blueprint(job_posting, career_goals=career_goals)
            log_msg = f"Stratégie : {blueprint.strategic_angle}"
            if blueprint.alignment_warnings:
                log_msg += f" | ⚠️ {len(blueprint.alignment_warnings)} alerte(s) Career Compass"
            self.log(AgentRole.ANALYST, log_msg, "completed")
        except Exception as e:
            self.log(AgentRole.ANALYST, f"Erreur Architecte : {e}", "error")
            raise

        # 2. WRITER
        self.log(AgentRole.WRITER, "Rédaction du contenu...")
        try:
            cv_content = await self.writer.generate_cv_content(
                blueprint, user_documents, evidence_map, user_profile,
                tone_preference=tone_preference  # Pass tone preference
            )
            tone_msg = f" (Ton: {tone_preference})" if tone_preference else ""
            self.log(AgentRole.WRITER, f"Contenu généré{tone_msg}", "completed")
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
