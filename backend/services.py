import os
import json
import uuid
import asyncio
import sqlite3
from typing import Any
import time
from datetime import datetime
from pathlib import Path
import pypdf
from typing import List, Dict, Optional
from models import (
    CVData, ExperienceEntry, EvidenceSource, AgentRole, AgentLog,
    VerificationResult, MissingInformation, ATSValidation, JobPosting,
    CVGenerationRequest, CVGenerationResponse, UploadDocument,
    InterrogatorQuestion, UserAnswer, CVBlueprint, WriterCVOutput,
    SuggestedChange, AgentStatusEvent, AgentIdentifier, AgentState,
)
from agents import PentaAgentsSystem
from vector_db import VectorStore, EmbeddingGenerator
from pdf_generator import TypstPDFGenerator
from config import settings
from database import (
    save_suspended_session,
    get_suspended_session,
    delete_suspended_session,
)
import logging

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# SSE Pub/Sub Manager — in-memory event bus indexed by client_id
# ---------------------------------------------------------------------------

class SSEManager:
    """In-memory pub/sub for SSE agent status events, indexed by client_id.

    Usage:
        queue = sse_manager.subscribe("abc-123")   # frontend opens SSE
        await sse_manager.notify("abc-123", event)  # service pushes events
        sse_manager.unsubscribe("abc-123")          # cleanup on disconnect
    """

    def __init__(self) -> None:
        self._channels: Dict[str, asyncio.Queue] = {}

    def subscribe(self, client_id: str) -> asyncio.Queue:
        """Create (or return existing) Queue for a client."""
        if client_id not in self._channels:
            self._channels[client_id] = asyncio.Queue()
        return self._channels[client_id]

    async def notify(self, client_id: str, event: AgentStatusEvent) -> None:
        """Push an event to the client's queue.

        Auto-subscribes the client if no queue exists yet — this prevents
        a race condition where the POST handler emits events before the
        EventSource GET connection has called subscribe().
        """
        queue = self._channels.get(client_id)
        if queue is None:
            queue = self.subscribe(client_id)
        await queue.put(event)

    def unsubscribe(self, client_id: str) -> None:
        """Remove a client channel."""
        self._channels.pop(client_id, None)


# Module-level singleton — imported by api.py
sse_manager = SSEManager()


class CVGenerationService:
    """Main service for CV generation workflow"""

    def __init__(self):
        self.vector_store = VectorStore(settings.storage_path)
        self.pdf_generator = TypstPDFGenerator(Path(settings.exports_path))
        self.embedding_generator: Optional[EmbeddingGenerator] = None
        self.agents: Optional[PentaAgentsSystem] = None
    
    def initialize(self, api_key: str, model: Optional[str] = None):
        """Initialize services with API key"""
        self.embedding_generator = EmbeddingGenerator(api_key)
        self.agents = PentaAgentsSystem(api_key, model or settings.model)

    # ── SSE helper ─────────────────────────────────────────────────────────
    async def _emit(
        self,
        client_id: Optional[str],
        agent: AgentIdentifier,
        state: AgentState,
        message: Optional[str] = None,
    ) -> None:
        """Push an SSE event if a client_id is bound (no-op otherwise)."""
        if client_id:
            await sse_manager.notify(
                client_id,
                AgentStatusEvent(agent=agent, state=state, message=message),
            )
    
    def ingest_document(self, filepath: Path, save_immediately: bool = True) -> UploadDocument:
        """Ingest and index a document"""
        # Check for duplicates first
        all_docs = self.vector_store.get_all_documents()
        for doc in all_docs:
            if doc.filename == filepath.name:
                logger.debug("Skipping duplicate ingestion: %s", filepath.name)
                return doc

        # Read file content
        if filepath.suffix.lower() == '.pdf':
            try:
                reader = pypdf.PdfReader(str(filepath))
                content = ""
                for page in reader.pages:
                    extract = page.extract_text()
                    if extract:
                        content += extract + "\n"
            except Exception as e:
                logger.error("Error reading PDF %s: %s", filepath, e)
                raise ValueError(f"Could not extract text from PDF: {e}")
        else:
            content = filepath.read_text(encoding='utf-8')
        
        # Create document
        document = UploadDocument(
            filename=filepath.name,
            content=content,
            chunks=self.embedding_generator.chunk_text(content)
        )
        
        # Generate embeddings for each chunk
        for chunk in document.chunks:
            embedding = self.embedding_generator.generate(chunk)
            self.vector_store.add_document(document, embedding)
        
        # Save index
        if save_immediately:
            self.vector_store.save_index()
        
        logger.info("Ingested document: %s", filepath.name)
        return document
    
    def scan_imports_folder(self) -> List[UploadDocument]:
        """Scan imports folder for new documents"""
        imports_path = Path(settings.imports_path)
        imports_path.mkdir(parents=True, exist_ok=True)
        
        documents = []
        files_processed = False
        
        for filepath in imports_path.glob("*"):
            if filepath.is_file() and filepath.suffix in ['.txt', '.md', '.pdf']:
                try:
                    # Don't save immediately for batch processing
                    document = self.ingest_document(filepath, save_immediately=False)
                    documents.append(document)
                    files_processed = True
                    
                    # Move processed file to prevent re-processing
                    processed_dir = imports_path / "processed"
                    processed_dir.mkdir(exist_ok=True)
                    target_path = processed_dir / filepath.name
                    if target_path.exists():
                        target_path.unlink()
                    filepath.rename(target_path)
                except Exception as e:
                    logger.error("Error processing %s: %s", filepath, e)
        
        # Save index once after all documents are processed
        if files_processed:
            self.vector_store.save_index()
        
        return documents
    
    # ── Helper: convert MissingInformation → InterrogatorQuestions ────────────
    @staticmethod
    def _missing_info_to_questions(
        missing_info: List[MissingInformation],
        min_priority: int = 3,
    ) -> List[InterrogatorQuestion]:
        """Flatten high-priority MissingInformation items into flat InterrogatorQuestions.

        Categories are mapped to CV sections heuristically so the frontend can
        display questions grouped by section.
        """
        _SECTION_MAP = {
            "skill": "skills",
            "competence": "skills",
            "technique": "skills",
            "experi": "experience",
            "education": "education",
            "formation": "education",
        }

        def _infer_section(category: str) -> str:
            cat_lower = category.lower()
            for keyword, section in _SECTION_MAP.items():
                if keyword in cat_lower:
                    return section
            return "general"

        questions: List[InterrogatorQuestion] = []
        q_index = 0
        for item in missing_info:
            if item.priority < min_priority:
                continue
            section = _infer_section(item.category)
            for q_text in item.suggested_questions:
                questions.append(InterrogatorQuestion(
                    id=f"q_{q_index}",
                    text=q_text,
                    target_section=section,
                ))
                q_index += 1
        return questions

    async def generate_cv(
        self,
        job_posting: str,
        user_context: Optional[str] = None,
        client_id: Optional[str] = None,
        library_document_ids: Optional[List[str]] = None,
    ) -> CVGenerationResponse:
        """Two-phase CV generation entry point.

        **Phase 1** (always runs): Architect → Writer → Auditor → Interrogator.
        If high-priority questions are produced (priority ≥ 3), the pipeline is
        *suspended*: intermediate state is serialised to the module-level session
        cache and a ``requires_input`` response is returned immediately.

        **Phase 2** (called internally or via :meth:`resume_cv_generation`):
        Writer re-runs with enriched context (user answers injected), then
        Gatekeeper + PDF generation completes the pipeline.
        """
        if not self.agents:
            raise ValueError("Service not initialized. Call initialize() first.")

        # ── Pre-Purge ─────────────────────────────────────────────────────────
        self.purge_vector_store()

        # Scan imports folder
        self.scan_imports_folder()

        # Ingest library docs directly into vector store for this session
        if library_document_ids:
            try:
                from database import get_library_document

                library_dir = Path(settings.storage_path) / "library"
                docs_ingested = False
                for doc_id in library_document_ids:
                    doc_meta = get_library_document(doc_id)
                    if doc_meta:
                        abs_path = library_dir / doc_meta["file_path"]
                        if abs_path.exists():
                            try:
                                self.ingest_document(abs_path, save_immediately=False)
                                docs_ingested = True
                                logger.info("Ingested library doc into session RAG: %s", doc_meta["filename"])
                            except Exception as e:
                                logger.error("Error ingesting library doc %s: %s", doc_meta["filename"], e)
                
                if docs_ingested:
                    self.vector_store.save_index()
            except Exception as e:
                logger.error("Error during library_document_ids ingestion: %s", e)

        all_documents = self.get_all_documents()
        user_documents = [doc.content for doc in all_documents]
        evidence_map: Dict = {}

        # Load user profile
        user_profile = {}
        profile_path = Path(settings.storage_path) / "profile.json"
        if profile_path.exists():
            try:
                user_profile = json.loads(profile_path.read_text(encoding='utf-8'))
                logger.info("Loaded user profile for CV generation")
            except Exception as e:
                logger.warning("Could not load profile: %s", e)

        career_goals = user_profile.get("career_goals", {})
        if career_goals:
            logger.info("Career Compass loaded: target_roles=%s, tone=%s",
                        career_goals.get('target_roles', []), career_goals.get('tone_preference', 'N/A'))

        # ── Phase 1: Architect → Writer → Auditor → Interrogator ─────────────
        await self._emit(client_id, AgentIdentifier.ARCHITECT, AgentState.RUNNING, "Définition de la stratégie…")
        workflow_result = await self.agents.generate(
            job_posting=job_posting,
            user_documents=user_documents,
            evidence_map=evidence_map,
            user_profile=user_profile,
            career_goals=career_goals,
        )

        blueprint = workflow_result["blueprint"]
        cv_content = workflow_result["cv_content"]
        verification = workflow_result["verification"]
        missing_info = workflow_result["missing_info"]

        # ── SSE: report Phase 1 agent completions ─────────────────────────────
        await self._emit(client_id, AgentIdentifier.ARCHITECT, AgentState.COMPLETED)
        await self._emit(client_id, AgentIdentifier.WRITER, AgentState.COMPLETED)
        await self._emit(client_id, AgentIdentifier.AUDITOR, AgentState.COMPLETED)
        await self._emit(client_id, AgentIdentifier.INTERROGATOR, AgentState.COMPLETED)

        # ── Evaluate Interrogator output: suspend or proceed? ─────────────────
        questions = self._missing_info_to_questions(missing_info, min_priority=3)
        if questions:
            session_id = str(uuid.uuid4())
            session_state = {
                "job_posting": job_posting,
                "user_documents": user_documents,
                "user_profile": user_profile,
                "career_goals": career_goals,
                "blueprint": blueprint.model_dump(),
                "cv_content": cv_content.model_dump(),
                "verification": verification.model_dump(),
                "missing_info": [m.model_dump() for m in missing_info],
                "questions": [q.model_dump() for q in questions],
            }
            save_suspended_session(session_id, session_state)
            logger.info("Pipeline suspended — session_id=%s, %d question(s) pending", session_id, len(questions))
            # SSE: signal suspension on gatekeeper (it never ran)
            await self._emit(client_id, AgentIdentifier.GATEKEEPER, AgentState.SUSPENDED, "En attente des réponses utilisateur")
            return CVGenerationResponse(
                status="requires_input",
                session_id=session_id,
                questions=questions,
                logs=self.agents.logs,
            )

        # ── No questions: run Phase 2 immediately ─────────────────────────────
        return await self._run_phase2(
            blueprint=blueprint,
            cv_content=cv_content,
            verification=verification,
            missing_info=missing_info,
            user_documents=user_documents,
            user_profile=user_profile,
            career_goals=career_goals,
            answers=[],
            job_posting=job_posting,
            client_id=client_id,
        )

    async def resume_cv_generation(
        self,
        session_id: str,
        answers: List[UserAnswer],
        client_id: Optional[str] = None,
    ) -> CVGenerationResponse:
        """Resume a previously suspended CV generation session.

        Loads state from the in-memory cache, injects user answers as supplemental
        profile context, and delegates to :meth:`_run_phase2` to finish the
        pipeline (Writer re-run + Gatekeeper + PDF).
        The session entry is deleted from cache on success.
        """
        state = get_suspended_session(session_id)
        if state is None:
            raise ValueError(
                f"Session '{session_id}' not found or expired. "
                "Please restart CV generation."
            )


        # Reconstruct typed objects from serialised dicts
        from models import (
            CVBlueprint, WriterCVOutput as WCVOutput,
        )
        blueprint = CVBlueprint(**state["blueprint"])
        cv_content = WCVOutput(**state["cv_content"])
        verification = VerificationResult(**state["verification"])
        missing_info = [MissingInformation(**m) for m in state["missing_info"]]

        result = await self._run_phase2(
            blueprint=blueprint,
            cv_content=cv_content,
            verification=verification,
            missing_info=missing_info,
            user_documents=state["user_documents"],
            user_profile=state["user_profile"],
            career_goals=state["career_goals"],
            answers=answers,
            questions=[InterrogatorQuestion(**q) for q in state.get("questions", [])],
            job_posting=state.get("job_posting", ""),
            client_id=client_id,
        )

        # Destroy session immediately to enforce idempotence (replay-attack guard)
        delete_suspended_session(session_id)
        logger.info("Session %s completed and purged from SQLite", session_id)
        return result

    async def _run_phase2(
        self,
        blueprint,
        cv_content,
        verification: VerificationResult,
        missing_info: List[MissingInformation],
        user_documents: List[str],
        user_profile: dict,
        career_goals: dict,
        answers: List[UserAnswer],
        questions: Optional[List[InterrogatorQuestion]] = None,
        job_posting: str = "",
        client_id: Optional[str] = None,
    ) -> CVGenerationResponse:
        """Phase 2: optionally enrich profile with answers, re-run Writer, Gatekeeper, PDF.

        The ``questions`` parameter (list of original :class:`InterrogatorQuestion` objects)
        is required to map answer IDs back to their question text for the feedback loop.
        When called from the direct path (no suspension), it defaults to ``[]``.
        """
        if not self.agents:
            raise ValueError("Service not initialized.")

        # Inject user answers as supplemental context when present
        if answers:
            enriched_profile = dict(user_profile)
            supplements = [
                ans.details
                for ans in answers
                if ans.has_competence and ans.details
            ] + [
                f"Compétence confirmée (question {ans.question_id})"
                for ans in answers
                if ans.has_competence and not ans.details
            ]
            if supplements:
                enriched_profile["_interrogator_answers"] = (
                    enriched_profile.get("_interrogator_answers", []) + supplements
                )
                logger.info("Injected %d answer(s) into profile for Writer re-run", len(supplements))

            # Re-run Writer with enriched profile
            self.agents.log(AgentRole.WRITER, "Re-rédaction avec les réponses utilisateur...")
            await self._emit(client_id, AgentIdentifier.WRITER, AgentState.RUNNING, "Re-rédaction avec les réponses utilisateur…")
            tone_preference = career_goals.get("tone_preference") if career_goals else None
            try:
                cv_content = await self.agents.writer.generate_cv_content(
                    blueprint, user_documents, {}, enriched_profile,
                    tone_preference=tone_preference,
                )
                self.agents.log(AgentRole.WRITER, "Re-rédaction terminée", "completed")
                await self._emit(client_id, AgentIdentifier.WRITER, AgentState.COMPLETED, "Re-rédaction terminée")
            except Exception as e:
                self.agents.log(AgentRole.WRITER, f"Erreur re-rédaction: {e}", "error")
                await self._emit(client_id, AgentIdentifier.WRITER, AgentState.ERROR, str(e))
                raise

        # Build CVData
        cv_data = CVData(
            title=blueprint.target_role_title,
            usp=blueprint.strategic_angle,
            summary=cv_content.summary,
            experiences=[
                ExperienceEntry(
                    title=exp.title,
                    company=exp.company,
                    date_range=exp.date_range,
                    description_bullets=exp.description_bullets,
                    evidence_sources=[],
                )
                for exp in cv_content.experiences
            ],
            education=cv_content.education,
            skills=cv_content.skills,
            languages=cv_content.languages,
            projects=cv_content.projects,
            hobbies=cv_content.hobbies,
            ats_compatibility_score=cv_content.ats_compatibility_score,
            job_keywords=blueprint.key_competencies,
        )

        # Generate PDF
        filename = f"cv_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        pdf_path = await self.pdf_generator.generate(cv_data, filename, blueprint.model_dump())

        # Save text export explicitly first (so we can fallback to it if PDF extraction fails)
        try:
            if hasattr(cv_data, "model_dump"):
                data_to_extract = cv_data.model_dump()
            elif hasattr(cv_data, "dict"):
                data_to_extract = cv_data.dict()
            else:
                data_to_extract = cv_data
                
            txt_content = self._extract_all_strings(data_to_extract)
            txt_export_path = Path(settings.exports_path) / f"{filename}.txt"
            txt_export_path.write_text(txt_content, encoding='utf-8')
            logger.info("Explicitly saved text CV to: %s", txt_export_path)
        except Exception as e:
            logger.error("Error saving explicit text file: %s", e)

        # Extract PDF text for Gatekeeper
        pdf_text = ""
        if pdf_path and pdf_path.exists():
            if pdf_path.suffix.lower() == '.pdf':
                try:
                    # 1. Tentative pypdf
                    reader = pypdf.PdfReader(str(pdf_path))
                    for page in reader.pages:
                        extract = page.extract_text()
                        if extract:
                            pdf_text += extract + "\n"
                    logger.debug("ATS extraction via pypdf: %d chars", len(pdf_text) if pdf_text else 0)

                    # 2. Vérification de l'échec Typst
                    if not pdf_text or len(pdf_text.strip()) < 50:
                        logger.debug("ATS: pypdf returned insufficient text, switching to in-memory fallback")

                        # Safe cast
                        if hasattr(cv_data, "model_dump"):
                            data_to_extract = cv_data.model_dump()
                        elif hasattr(cv_data, "dict"):
                            data_to_extract = cv_data.dict()
                        else:
                            data_to_extract = cv_data

                        # Appel récursif
                        pdf_text = CVGenerationService._extract_all_strings(data_to_extract)
                        logger.debug("ATS fallback succeeded: %d chars", len(pdf_text))
                        
                except Exception as e:
                    logger.exception("ATS extraction crashed: %s", e)
                    pdf_text = f"[ERREUR D'EXTRACTION] Crash Python détecté: {str(e)}"
            else:
                pdf_text = pdf_path.read_text(encoding='utf-8')

        # Gatekeeper ATS validation (with user profile + job text for KO checks)
        await self._emit(client_id, AgentIdentifier.GATEKEEPER, AgentState.RUNNING, "Validation ATS en cours…")
        if pdf_text and not pdf_text.startswith("[ERREUR"):
            ats_validation = await self.agents.gatekeeper.validate_pdf_content(
                pdf_text, cv_data.job_keywords, cv_data,
                user_profile=user_profile,
                job_text=job_posting,
            )
            # Assigne la chaîne de caractères pure au modèle Pydantic
            ats_validation.raw_pdf_text = pdf_text
            await self._emit(client_id, AgentIdentifier.GATEKEEPER, AgentState.COMPLETED, "Validation ATS terminée")
        else:
            self.agents.log(AgentRole.GATEKEEPER, "PDF text extraction failed or file missing", "error")
            ats_validation = ATSValidation(
                score=0,
                passed=False,
                missing_keywords=[],
                formatting_issues=["Impossible d'extraire le texte du PDF généré"],
                recommendations=["Vérifier le générateur de PDF (Typst)"],
                # Sentinel explicite : le frontend peut distinguer ce cas de
                # "aucun texte brut disponible" vs "champ absent de l'archive".
                raw_pdf_text=pdf_text if pdf_text else "[PDF MANQUANT OU ILLISIBLE — extraction impossible]",
            )
            self.agents.log(AgentRole.GATEKEEPER, "Validation skipped", "completed")
            await self._emit(client_id, AgentIdentifier.GATEKEEPER, AgentState.ERROR, "Extraction PDF échouée")

        self._save_cv_data(cv_data, filename)

        # ── Feedback Loop: extract profile suggestions from positive answers ─────────
        extracted_suggestions: Optional[List[SuggestedChange]] = None
        if answers and questions:
            try:
                extracted_suggestions = await self._extract_profile_suggestions(
                    answers=answers,
                    questions=questions or [],
                    user_profile=user_profile,
                )
                if extracted_suggestions:
                    logger.info("Feedback loop: %d suggestion(s) extracted", len(extracted_suggestions))
            except Exception as e:
                logger.error("[FeedbackLoop] Non-critical error extracting suggestions: %s", e)

        # ── Persist snapshot to cv_history ───────────────────────────────────
        history_id: Optional[str] = None
        try:
            history_id = self._save_history_snapshot(
                blueprint=blueprint,
                cv_data=cv_data,
                pdf_path=str(pdf_path) if pdf_path else "",
                ats_validation=ats_validation,
                job_posting=job_posting,
            )
        except Exception as e:
            logger.error("[History] Non-critical error saving snapshot: %s", e)

        # ── Build final response with tracker metadata ────────────────────────
        response = CVGenerationResponse(
            status="completed",
            cv_data=cv_data,
            pdf_path=str(pdf_path) if pdf_path else None,
            verification=verification,
            missing_info=missing_info,
            ats_validation=ats_validation,
            logs=self.agents.logs,
            extracted_suggestions=extracted_suggestions,
            cv_history_id=history_id,
            job_title=getattr(blueprint, "job_title", None),
            company=getattr(blueprint, "company", None),
        )

        return response
    
    async def _extract_profile_suggestions(
        self,
        answers: List[UserAnswer],
        questions: List[InterrogatorQuestion],
        user_profile: dict,
    ) -> List[SuggestedChange]:
        """Feedback Loop: convert positive Interrogator answers into SuggestedChange objects.

        Workflow:
        1. Filter answers to those with ``has_competence=True``.
        2. Map each to its original question text (question_id lookup).
        3. Call ``InterviewerAgent.extract_suggestions_from_answers()`` — single LLM call.
           The LLM receives the **session-cached** profile (what the user answered against).
        4. Reload ``profile.json`` from disk to get the **live** validated profile state.
        5. Run result through ``_filter_redundant_suggestions`` against the **live** profile
           (not the session snapshot) — guarantees we never filter based on stale data.
        6. Return typed :class:`SuggestedChange` objects.

        Always returns a list — never raises — so a failure never aborts the HTTP response.
        """
        if not self.agents:
            return []

        # Build question_id → question_text lookup
        q_map: Dict[str, str] = {q.id: q.text for q in questions}

        # Only process positive answers that have a matching question
        answered_questions = [
            {
                "question_text": q_map[ans.question_id],
                "answer_details": ans.details or "",
            }
            for ans in answers
            if ans.has_competence and ans.question_id in q_map
        ]

        if not answered_questions:
            return []  # No positive answers — skip LLM call entirely

        # Call Interviewer LLM with session profile for contextual accuracy
        raw_suggestions = await self.agents.interviewer.extract_suggestions_from_answers(
            answered_questions=answered_questions,
            user_profile=user_profile,  # session-cached: matches what user answered against
        )

        if not raw_suggestions:
            return []

        # ── CRITICAL: reload live profile for deduplication ───────────────────
        # The session-cached profile was snapshotted at Phase 1. Between Phase 1
        # and this resume call, the user may have updated their profile manually.
        # We MUST use the current validated state as the dedup reference, NEVER
        # the stale Phase-1 snapshot — otherwise we'd suppress valid new suggestions.
        live_profile: dict = {}
        profile_path = Path(settings.storage_path) / "profile.json"
        if profile_path.exists():
            try:
                live_profile = json.loads(profile_path.read_text(encoding="utf-8"))
                logger.debug("[FeedbackLoop] Dedup uses live profile.json (not session snapshot)")
            except Exception as e:
                logger.warning("[FeedbackLoop] Could not reload profile.json for dedup: %s", e)
                live_profile = user_profile  # graceful fallback to session copy
        else:
            live_profile = user_profile  # no profile on disk, session copy is best available

        filtered = self._filter_redundant_suggestions(raw_suggestions, live_profile)

        # Convert to typed SuggestedChange objects
        result: List[SuggestedChange] = []
        for sc in filtered:
            try:
                if isinstance(sc, dict):
                    result.append(SuggestedChange(**sc))
                else:
                    result.append(sc)  # already typed instance
            except Exception as e:
                logger.warning("[FeedbackLoop] Skipping invalid suggestion: %s — %s", sc, e)

        return result

    def _save_history_snapshot(
        self,
        blueprint,
        cv_data: CVData,
        pdf_path: str,
        ats_validation: ATSValidation,
        job_posting: str = "",
    ) -> str:
        """Persist a full generation snapshot to the cv_history SQLite table.

        Returns the generated UUID for the new entry.
        """
        from database_setup import init_database

        db_path = Path(settings.storage_path) / "cv_generator.db"
        if not db_path.exists():
            init_database()

        entry_id = str(uuid.uuid4())
        job_title = getattr(blueprint, "job_title", "") or ""
        company = getattr(blueprint, "company", "") or ""
        cv_data_json = json.dumps(cv_data.model_dump(), ensure_ascii=False)
        ats_score = ats_validation.score if ats_validation else None
        gatekeeper_json = json.dumps(ats_validation.model_dump(), ensure_ascii=False) if ats_validation else "{}"

        conn = sqlite3.connect(str(db_path))
        try:
            conn.execute(
                """
                INSERT INTO cv_history
                    (id, job_title, company, job_description_text, cv_data, pdf_path, ats_score, gatekeeper_validation, generated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                """,
                (entry_id, job_title, company, job_posting, cv_data_json, pdf_path, ats_score, gatekeeper_json),
            )
            conn.commit()
            logger.info("[History] Snapshot saved → id=%s, job='%s', company='%s'", entry_id, job_title, company)
        finally:
            conn.close()

        return entry_id

    @staticmethod
    def _extract_all_strings(data: Any) -> str:
        strings = []
        if isinstance(data, dict):
            for v in data.values():
                strings.append(CVGenerationService._extract_all_strings(v))
        elif isinstance(data, list):
            for item in data:
                strings.append(CVGenerationService._extract_all_strings(item))
        elif isinstance(data, str):
            strings.append(data.strip())
        elif data is not None:
            strings.append(str(data))

        # Filtre les chaînes vides et joint avec des sauts de ligne
        return "\n".join(filter(bool, strings))

    def _save_cv_data(self, cv_data: CVData, filename: str):
        """Save CV data as JSON"""
        exports_path = Path(settings.exports_path)
        exports_path.mkdir(parents=True, exist_ok=True)
        
        json_path = exports_path / f"{filename}.json"
        with open(json_path, 'w', encoding='utf-8') as f:
            json.dump(cv_data.model_dump(), f, indent=2, ensure_ascii=False)
        
        logger.info("CV data saved to: %s", json_path)
    
    def get_document_content(self, document_id: str) -> Optional[UploadDocument]:
        """Get document by ID"""
        for doc in self.vector_store.get_all_documents():
            if doc.id == document_id:
                return doc
        return None
    
    def get_all_documents(self) -> List[UploadDocument]:
        """Get all unique documents"""
        # Dedup documents by ID since vector store contains one entry per chunk
        all_docs = self.vector_store.get_all_documents()
        unique_docs = {}
        for doc in all_docs:
            if doc.id not in unique_docs:
                unique_docs[doc.id] = doc
        return list(unique_docs.values())
    
    def delete_document(self, document_id: str) -> bool:
        """Delete a specific document by ID"""
        # Get the document first to know its filename
        doc = self.get_document_content(document_id)
        
        if not doc:
            return False
        
        # Also delete the physical file from imports folder if it exists
        imports_path = Path(settings.imports_path)
        processed_dir = imports_path / "processed"
        
        # Check in imports folder and processed folder
        for folder in [imports_path, processed_dir]:
            if folder.exists():
                file_path = folder / doc.filename
                if file_path.exists():
                    try:
                        file_path.unlink()
                        logger.info("Deleted physical file: %s", file_path)
                    except Exception as e:
                        logger.warning("Could not delete physical file %s: %s", file_path, e)
        
        return self.vector_store.delete_document(document_id)
    
    def clear_documents(self):
        """Clear all documents"""
        self.vector_store.clear()
        self.vector_store.save_index()

    def purge_vector_store(self) -> None:
        """Pre-Purge: physically delete FAISS files and reset in-memory index.

        Delegates to VectorStore.purge_all() — see that method for full docs.
        Call this at the beginning of every generation run to enforce the
        ephemeral-index contract.
        """
        self.vector_store.purge_all()
    
    def get_logs(self) -> List[AgentLog]:
        """Get agent logs"""
        if self.agents:
            return self.agents.logs
        return []

    async def chat_with_interviewer(
        self,
        message: str,
        history: List[Dict[str, str]],
        current_profile: Dict[str, Any] = None
    ):
        """
        Chat with the Profile Architect Agent.
        Stateless but context-aware: receives full history + profile from frontend.
        Returns suggested changes for frontend validation — no auto-save.
        """
        if not self.agents:
            raise ValueError("Service not initialized")

        # Use profile from request, fallback to disk if not provided
        user_profile = current_profile or {}
        if not user_profile:
            profile_path = Path(settings.storage_path) / "profile.json"
            if profile_path.exists():
                try:
                    user_profile = json.loads(profile_path.read_text(encoding='utf-8'))
                except Exception as e:
                    logger.error("Error loading profile: %s", e)

        # Call Interviewer Agent
        result = await self.agents.interviewer.interview_user(
            message=message,
            history=history,
            user_profile=user_profile
        )

        # Dedup filter: remove suggestions that already exist in the profile
        if user_profile and hasattr(result, 'suggested_changes') and result.suggested_changes:
            result.suggested_changes = self._filter_redundant_suggestions(
                result.suggested_changes, user_profile
            )

        return result

    @staticmethod
    def _filter_redundant_suggestions(
        suggestions: list,
        profile: Dict[str, Any]
    ) -> list:
        """Remove suggestions that are exact duplicates of existing profile data."""
        filtered = []
        
        # Build lookup sets from current profile
        existing_languages = set()
        for lang in profile.get("languages", []):
            name = (lang.get("language") or lang.get("name", "")).lower().strip()
            if name:
                existing_languages.add(name)
        
        existing_skills = set()
        for cat in profile.get("skills", []):
            for item in cat.get("items", []):
                existing_skills.add(item.lower().strip())
        
        existing_experiences = set()
        for exp in profile.get("experiences", []):
            key = (
                (exp.get("company") or "").lower().strip(),
                (exp.get("position") or "").lower().strip()
            )
            if any(key):
                existing_experiences.add(key)
        
        existing_education = set()
        for edu in profile.get("education", []):
            key = (
                (edu.get("school") or "").lower().strip(),
                (edu.get("degree") or "").lower().strip()
            )
            if any(key):
                existing_education.add(key)
        
        existing_hobbies = set()
        for h in profile.get("hobbies", []):
            name = (h.get("name") or "").lower().strip()
            if name:
                existing_hobbies.add(name)
        
        for sc in suggestions:
            data = sc if isinstance(sc, dict) else (sc.get("data") if hasattr(sc, "get") else getattr(sc, "data", {}))
            sc_dict = sc if isinstance(sc, dict) else sc
            sc_type = sc_dict.get("type") if isinstance(sc_dict, dict) else getattr(sc_dict, "type", "")
            sc_data = sc_dict.get("data") if isinstance(sc_dict, dict) else getattr(sc_dict, "data", {})
            
            if not isinstance(sc_data, dict):
                filtered.append(sc)
                continue
            
            is_duplicate = False
            
            if sc_type == "language":
                name = (sc_data.get("language") or sc_data.get("name") or "").lower().strip()
                level = (sc_data.get("level") or "").lower().strip()
                # Duplicate if same language with same or no level change
                if name in existing_languages:
                    # Check if level is actually different
                    existing_level = ""
                    for lang in profile.get("languages", []):
                        ln = (lang.get("language") or lang.get("name", "")).lower().strip()
                        if ln == name:
                            existing_level = (lang.get("level") or "").lower().strip()
                            break
                    if level == existing_level or not level:
                        is_duplicate = True
            
            elif sc_type == "skill":
                # New format: individual skill with name+category
                skill_name = (sc_data.get("name") or "").lower().strip()
                if skill_name and skill_name in existing_skills:
                    is_duplicate = True
                elif not skill_name:
                    # Legacy format: category+items[] — filter known items
                    new_items = sc_data.get("items", [])
                    novel_items = [i for i in new_items if i.lower().strip() not in existing_skills]
                    if not novel_items:
                        is_duplicate = True
                    else:
                        sc_data["items"] = novel_items
            
            elif sc_type == "experience":
                key = (
                    (sc_data.get("company") or "").lower().strip(),
                    (sc_data.get("position") or "").lower().strip()
                )
                if key in existing_experiences:
                    is_duplicate = True
            
            elif sc_type == "education":
                key = (
                    (sc_data.get("school") or "").lower().strip(),
                    (sc_data.get("degree") or "").lower().strip()
                )
                if key in existing_education:
                    is_duplicate = True
            
            elif sc_type == "hobby":
                name = (sc_data.get("name") or "").lower().strip()
                if name in existing_hobbies:
                    is_duplicate = True
            
            elif sc_type == "canton":
                canton_name = (sc_data.get("name") or "").lower().strip()
                existing_cantons = set()
                prefs = profile.get("preferences", {})
                for c in prefs.get("target_locations", []):
                    existing_cantons.add(c.lower().strip())
                if canton_name in existing_cantons:
                    is_duplicate = True
            
            if not is_duplicate:
                filtered.append(sc)
            else:
                logger.debug("[Dedup] Filtered redundant suggestion: %s - %s", sc_type, sc_data)
        
        return filtered

