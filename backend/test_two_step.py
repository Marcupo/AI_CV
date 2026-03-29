"""
Unit tests for the Two-Step CV Generation feature.

Tests the branching logic without calling real LLM endpoints:
- Phase 1 suspends and returns requires_input when high-priority questions exist.
- Phase 2 (resume) rehydrates state, runs _run_phase2, returns completed.
- Session is deleted from cache after resume.
- Expired/unknown session_id raises ValueError → HTTP 404.
- Low-priority Interrogator output (priority < 3) does NOT suspend.
"""
import asyncio
import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

sys.path.insert(0, str(Path(__file__).parent))

# ── Fixtures ──────────────────────────────────────────────────────────────────

def _make_missing_info(priority: int):
    """Return a MissingInformation with one suggested question at given priority."""
    from models import MissingInformation
    return MissingInformation(
        category="Compétence Technique",
        description="Kubernetes non documenté",
        suggested_questions=["Avez-vous de l'expérience avec Kubernetes ?"],
        priority=priority,
    )


def _make_blueprint():
    from models import CVBlueprint, SectionDirective
    return CVBlueprint(
        target_role_title="DevOps Engineer",
        strategic_angle="Infrastructure as Code expert",
        key_competencies=["Kubernetes", "Terraform", "CI/CD"],
        section_order=["experience", "skills", "education"],
        section_directives=[
            SectionDirective(section="Experience", directive="Focus on infrastructure projects")
        ],
    )


def _make_cv_content():
    from models import WriterCVOutput, ExperienceEntry, SkillCategory
    return WriterCVOutput(
        summary="Experienced DevOps engineer",
        experiences=[
            ExperienceEntry(
                title="DevOps Engineer",
                company="Acme Corp",
                date_range="2020-2024",
                description_bullets=["Deployed K8s clusters"],
            )
        ],
        education=[],
        skills=[SkillCategory(category="Infrastructure", items=["Kubernetes", "Terraform"])],
        languages=[],
        projects=[],
        hobbies=[],
        ats_compatibility_score=85,
        job_keywords=["Kubernetes", "Terraform"],
    )


def _make_verification():
    from models import VerificationResult
    return VerificationResult(
        verified=True,
        evidence_score=0.7,
        verified_claims=["Infrastructure expertise"],
        missing_evidence=["Kubernetes certification"],
        suspicious_claims=[],
    )


# ── Tests ─────────────────────────────────────────────────────────────────────

class TestMissingInfoToQuestions:
    """Unit tests for the private helper that maps MissingInformation → questions."""

    def test_high_priority_item_produces_questions(self):
        from services import CVGenerationService
        items = [_make_missing_info(priority=4)]
        questions = CVGenerationService._missing_info_to_questions(items, min_priority=3)
        assert len(questions) == 1
        assert questions[0].id == "q_0"
        assert "Kubernetes" in questions[0].text

    def test_low_priority_item_is_filtered(self):
        from services import CVGenerationService
        items = [_make_missing_info(priority=2)]
        questions = CVGenerationService._missing_info_to_questions(items, min_priority=3)
        assert questions == []

    def test_section_inference_skills(self):
        from services import CVGenerationService
        from models import MissingInformation
        item = MissingInformation(
            category="Compétence Technique Critique",
            description="Missing skill",
            suggested_questions=["Do you know Docker?"],
            priority=5,
        )
        questions = CVGenerationService._missing_info_to_questions([item])
        assert questions[0].target_section == "skills"

    def test_section_inference_experience(self):
        from services import CVGenerationService
        from models import MissingInformation
        item = MissingInformation(
            category="Expérience Pertinente",
            description="Missing experience",
            suggested_questions=["Any leadership experience?"],
            priority=3,
        )
        questions = CVGenerationService._missing_info_to_questions([item])
        assert questions[0].target_section == "experience"

    def test_fallback_section_is_general(self):
        from services import CVGenerationService
        from models import MissingInformation
        item = MissingInformation(
            category="Autre chose",
            description="Various",
            suggested_questions=["Would you relocate?"],
            priority=3,
        )
        questions = CVGenerationService._missing_info_to_questions([item])
        assert questions[0].target_section == "general"


class TestGenerateCvPhase1Suspend:
    """generate_cv() should return requires_input when Interrogator fires."""

    @pytest.mark.asyncio
    async def test_suspends_on_high_priority_questions(self):
        from services import CVGenerationService, _session_cache
        from models import UserAnswer

        service = CVGenerationService()
        service.agents = MagicMock()

        blueprint = _make_blueprint()
        cv_content = _make_cv_content()
        verification = _make_verification()

        # Agents.generate returns high-priority missing_info
        service.agents.generate = AsyncMock(return_value={
            "blueprint": blueprint,
            "cv_content": cv_content,
            "verification": verification,
            "missing_info": [_make_missing_info(priority=4)],
        })
        service.agents.logs = []

        # Patch away vector store operations
        service.purge_vector_store = MagicMock()
        service.scan_imports_folder = MagicMock()
        service.get_all_documents = MagicMock(return_value=[])

        # Mock profile storage
        with patch("services.Path") as MockPath:
            MockPath.return_value.__truediv__ = lambda self, other: MagicMock(exists=lambda: False)
            # Simpler: just patch directly
            pass

        # Manually set the profile path to not exist
        import services as svc_module
        with patch.object(Path, "exists", return_value=False):
            response = await service.generate_cv(job_posting="Senior DevOps role")

        assert response.status == "requires_input"
        assert response.session_id is not None
        assert response.questions is not None
        assert len(response.questions) == 1
        assert response.cv_data is None
        assert response.pdf_path is None
        # Session must be stored in cache
        raw = _session_cache.get(response.session_id)
        assert raw is not None
        state = json.loads(raw)
        assert "blueprint" in state
        assert "cv_content" in state


class TestGenerateCvNoSuspend:
    """generate_cv() should complete directly when Interrogator has no high-priority items."""

    @pytest.mark.asyncio
    async def test_completes_when_no_high_priority_questions(self):
        from services import CVGenerationService

        service = CVGenerationService()
        service.agents = MagicMock()

        blueprint = _make_blueprint()
        cv_content = _make_cv_content()
        verification = _make_verification()

        service.agents.generate = AsyncMock(return_value={
            "blueprint": blueprint,
            "cv_content": cv_content,
            "verification": verification,
            "missing_info": [_make_missing_info(priority=1)],  # low priority → no suspend
        })
        service.agents.logs = []

        service.purge_vector_store = MagicMock()
        service.scan_imports_folder = MagicMock()
        service.get_all_documents = MagicMock(return_value=[])

        # Mock _run_phase2 to avoid PDF generation
        service._run_phase2 = AsyncMock(return_value=MagicMock(status="completed"))

        with patch.object(Path, "exists", return_value=False):
            response = await service.generate_cv(job_posting="DevOps job")

        assert response.status == "completed"
        service._run_phase2.assert_called_once()


class TestResumeCvGeneration:
    """resume_cv_generation() should load state, call _run_phase2, purge session."""

    @pytest.mark.asyncio
    async def test_resume_happy_path(self):
        from services import CVGenerationService, _session_cache
        from models import UserAnswer

        service = CVGenerationService()
        service.agents = MagicMock()

        # Pre-populate cache with a session
        blueprint = _make_blueprint()
        cv_content = _make_cv_content()
        verification = _make_verification()
        session_id = "test-session-abc-123"
        state = {
            "job_posting": "DevOps role",
            "user_documents": [],
            "user_profile": {},
            "career_goals": {},
            "blueprint": blueprint.model_dump(),
            "cv_content": cv_content.model_dump(),
            "verification": verification.model_dump(),
            "missing_info": [_make_missing_info(priority=4).model_dump()],
            "questions": [],
        }
        _session_cache.set(session_id, json.dumps(state))

        answers = [UserAnswer(question_id="q_0", has_competence=True, details="5 years K8s")]

        from models import CVGenerationResponse
        completed_response = MagicMock(spec=CVGenerationResponse)
        completed_response.status = "completed"
        service._run_phase2 = AsyncMock(return_value=completed_response)

        result = await service.resume_cv_generation(session_id=session_id, answers=answers)

        assert result.status == "completed"
        # Session must be purged after completion
        assert _session_cache.get(session_id) is None
        service._run_phase2.assert_called_once()

    @pytest.mark.asyncio
    async def test_resume_unknown_session_raises(self):
        from services import CVGenerationService
        from models import UserAnswer

        service = CVGenerationService()
        service.agents = MagicMock()

        with pytest.raises(ValueError, match="not found or expired"):
            await service.resume_cv_generation(
                session_id="nonexistent-session",
                answers=[],
            )


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
