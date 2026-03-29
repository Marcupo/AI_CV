"""
Unit tests for Pydantic models — strict contract validation.

Verifies that refactored field names are enforced and old aliases are gone:
- CVGenerationResponse uses ``pdf_path`` (not ``generated_pdf_path``)
- CareerPreferences uses ``target_locations`` (not ``target_cantons``)
- SuggestedChange.type accepts "location" as canonical geographic type
- UserProfileLanguage normalises "Maternel" → "Native"
- CVBlueprint exposes job_title and company fields
"""

import pytest
from pydantic import ValidationError

from models import (
    ATSValidation,
    CVBlueprint,
    CVData,
    CVGenerationRequest,
    CVGenerationResponse,
    CareerPreferences,
    EducationEntry,
    ExperienceEntry,
    InterrogatorQuestion,
    KeywordMatch,
    KnockOutCheck,
    SectionDirective,
    SkillCategory,
    SuggestedChange,
    UserProfile,
    UserProfileLanguage,
    VerificationResult,
    AgentIdentifier,
    AgentState,
    AgentStatusEvent,
)


# ── Shared fixtures ────────────────────────────────────────────────────────────

def _minimal_cv_data() -> CVData:
    return CVData(
        title="Software Engineer",
        usp="Experienced backend developer",
        summary="Experienced developer with 5+ years",
        experiences=[
            ExperienceEntry(
                title="Developer",
                company="ACME Corp",
                date_range="2020-2024",
                description_bullets=["Built REST APIs with FastAPI"],
            )
        ],
        skills=[SkillCategory(category="Backend", items=["Python", "FastAPI"])],
        ats_compatibility_score=75,
        job_keywords=["Python", "FastAPI"],
    )


def _minimal_verification() -> VerificationResult:
    return VerificationResult(verified=True, evidence_score=0.8)


def _minimal_ats() -> ATSValidation:
    return ATSValidation(
        score=75,
        passed=True,
        missing_keywords=[],
        formatting_issues=[],
        recommendations=[],
    )


# ── CVGenerationResponse contract ─────────────────────────────────────────────

class TestCVGenerationResponseContract:
    """CVGenerationResponse must use pdf_path, never generated_pdf_path."""

    def test_completed_response_accepts_pdf_path(self):
        """pdf_path is the only valid field name for the PDF location."""
        response = CVGenerationResponse(
            status="completed",
            cv_data=_minimal_cv_data(),
            pdf_path="/exports/cv_20240101_120000.pdf",
        )
        assert response.pdf_path == "/exports/cv_20240101_120000.pdf"

    def test_generated_pdf_path_field_does_not_exist_on_model(self):
        """The deprecated alias generated_pdf_path must not be declared on the model."""
        assert "generated_pdf_path" not in CVGenerationResponse.model_fields, (
            "The deprecated 'generated_pdf_path' alias must not exist on "
            "CVGenerationResponse.model_fields"
        )

    def test_serialized_dict_contains_pdf_path_key(self):
        """model_dump() uses the key 'pdf_path', not 'generated_pdf_path'."""
        response = CVGenerationResponse(
            status="completed",
            cv_data=_minimal_cv_data(),
            pdf_path="/exports/test.pdf",
        )
        data = response.model_dump()
        assert "pdf_path" in data
        assert "generated_pdf_path" not in data

    def test_pdf_path_is_none_by_default(self):
        response = CVGenerationResponse(status="error")
        assert response.pdf_path is None

    def test_requires_input_response_shape(self):
        """requires_input: session_id populated, cv_data and pdf_path are None."""
        response = CVGenerationResponse(
            status="requires_input",
            session_id="abc-123",
            questions=[
                InterrogatorQuestion(
                    id="q_0",
                    text="Do you have Kubernetes experience?",
                    target_section="skills",
                )
            ],
        )
        assert response.status == "requires_input"
        assert response.session_id == "abc-123"
        assert response.cv_data is None
        assert response.pdf_path is None
        assert len(response.questions) == 1

    def test_completed_response_with_all_fields(self):
        """Completed response populates all expected fields."""
        response = CVGenerationResponse(
            status="completed",
            cv_data=_minimal_cv_data(),
            pdf_path="/exports/cv.pdf",
            verification=_minimal_verification(),
            ats_validation=_minimal_ats(),
            extracted_suggestions=[
                SuggestedChange(type="location", emoji="🌍", data={"name": "Genève"})
            ],
        )
        assert response.status == "completed"
        assert response.pdf_path == "/exports/cv.pdf"
        assert response.extracted_suggestions is not None
        assert len(response.extracted_suggestions) == 1

    def test_accessing_generated_pdf_path_raises_attribute_error(self):
        """Accessing the old attribute name raises AttributeError at runtime."""
        response = CVGenerationResponse(status="error")
        with pytest.raises(AttributeError):
            _ = response.generated_pdf_path


# ── CareerPreferences contract ─────────────────────────────────────────────────

class TestCareerPreferencesContract:
    """CareerPreferences must expose target_locations, not target_cantons."""

    def test_target_locations_is_the_canonical_field(self):
        prefs = CareerPreferences(target_locations=["Vaud", "Genève"])
        assert prefs.target_locations == ["Vaud", "Genève"]

    def test_target_locations_in_model_fields(self):
        assert "target_locations" in CareerPreferences.model_fields

    def test_target_cantons_not_in_model_fields(self):
        assert "target_cantons" not in CareerPreferences.model_fields, (
            "target_cantons was removed; use target_locations instead"
        )

    def test_default_target_locations_is_empty_list(self):
        prefs = CareerPreferences()
        assert prefs.target_locations == []

    def test_target_cantons_silently_ignored_on_construction(self):
        """Passing the old 'target_cantons' key leaves target_locations empty.

        Pydantic v2 ignores extra fields by default. This verifies that legacy
        profile data using target_cantons won't crash but also won't populate
        the new field — a migration path is required.
        """
        prefs = CareerPreferences(**{"target_cantons": ["Vaud", "Genève"]})
        assert prefs.target_locations == [], (
            "target_cantons is a retired field; it must not silently populate "
            "target_locations"
        )

    def test_serialized_output_has_target_locations_key(self):
        prefs = CareerPreferences(target_locations=["Berne"])
        data = prefs.model_dump()
        assert "target_locations" in data
        assert "target_cantons" not in data

    def test_user_profile_preferences_reflects_target_locations(self):
        """UserProfile.preferences.target_locations is reachable and correct."""
        profile = UserProfile.model_validate(
            {"preferences": {"target_locations": ["Vaud", "Genève"]}}
        )
        assert profile.preferences.target_locations == ["Vaud", "Genève"]

    def test_user_profile_ignores_old_target_cantons_key(self):
        """Legacy JSON with target_cantons in preferences does not populate the field."""
        profile = UserProfile.model_validate(
            {"preferences": {"target_cantons": ["Vaud"]}}
        )
        assert profile.preferences.target_locations == []


# ── SuggestedChange contract ───────────────────────────────────────────────────

class TestSuggestedChangeContract:
    """SuggestedChange.type accepts 'location' as the new canonical geographic type."""

    def test_location_type_is_accepted(self):
        sc = SuggestedChange(type="location", emoji="🌍", data={"name": "Genève"})
        assert sc.type == "location"

    def test_mission_fixture_validates_correctly(self):
        """The exact fixture shape from the mission spec must validate."""
        sc = SuggestedChange(
            type="location",
            emoji="🌍",
            data={"name": "Genève"},
        )
        assert sc.emoji == "🌍"
        assert sc.data == {"name": "Genève"}

    def test_all_canonical_types_accepted(self):
        """All standard type strings validate (type is a free str field)."""
        canonical = [
            "experience", "education", "skill", "language",
            "project", "hobby", "preference", "location", "canton",
        ]
        for t in canonical:
            sc = SuggestedChange(type=t, data={})
            assert sc.type == t

    def test_emoji_is_optional(self):
        sc = SuggestedChange(type="skill", data={"name": "Python"})
        assert sc.emoji is None

    def test_data_accepts_any_structure(self):
        """data field is typed as Any — nested dicts and lists are valid."""
        sc = SuggestedChange(type="experience", data={"company": "ACME", "position": "Dev"})
        assert sc.data["company"] == "ACME"

    def test_action_defaults_to_upsert(self):
        """When action is not specified, it defaults to 'upsert' (non-breaking)."""
        sc = SuggestedChange(type="skill", data={"name": "Python"})
        assert sc.action == "upsert"

    def test_action_delete_accepted(self):
        """action='delete' is a valid value for proposing item removal."""
        sc = SuggestedChange(type="skill", action="delete", emoji="🗑️", data={"name": "Python"})
        assert sc.action == "delete"
        assert sc.emoji == "🗑️"

    def test_action_invalid_rejected(self):
        """action must be one of 'upsert' or 'delete'."""
        with pytest.raises(ValidationError):
            SuggestedChange(type="skill", action="replace", data={"name": "Python"})

    def test_legacy_data_without_action_still_validates(self):
        """Old SuggestedChange payloads (without action) must still deserialize."""
        legacy = {"type": "language", "emoji": "🌍", "data": {"language": "Anglais", "level": "C1"}}
        sc = SuggestedChange.model_validate(legacy)
        assert sc.action == "upsert"
        assert sc.type == "language"


# ── UserProfileLanguage normalization ─────────────────────────────────────────

class TestUserProfileLanguageNormalization:
    """UserProfileLanguage.normalize_level validator converts 'Maternel' → 'Native'."""

    def test_maternel_normalized_to_native(self):
        lang = UserProfileLanguage(language="French", level="Maternel")
        assert lang.level == "Native"

    def test_native_unchanged(self):
        lang = UserProfileLanguage(language="English", level="Native")
        assert lang.level == "Native"

    def test_cefr_levels_pass_through_unchanged(self):
        for level in ["A1", "A2", "B1", "B2", "C1", "C2"]:
            lang = UserProfileLanguage(language="German", level=level)
            assert lang.level == level, f"Expected {level} to be unchanged"


# ── CVBlueprint contract ───────────────────────────────────────────────────────

class TestCVBlueprintContract:
    """CVBlueprint must include job_title and company extracted from the offer."""

    def _make_blueprint(self, **kwargs) -> CVBlueprint:
        defaults = dict(
            job_title="Data Engineer",
            company="Accenture",
            target_role_title="Data Engineer",
            strategic_angle="Big Data expertise",
            key_competencies=["Spark", "Kafka", "Python"],
            section_order=["experience", "skills", "education"],
            section_directives=[
                SectionDirective(
                    section="Experience",
                    directive="Focus on data pipeline projects",
                )
            ],
        )
        defaults.update(kwargs)
        return CVBlueprint(**defaults)

    def test_blueprint_has_job_title(self):
        bp = self._make_blueprint()
        assert bp.job_title == "Data Engineer"

    def test_blueprint_has_company(self):
        bp = self._make_blueprint()
        assert bp.company == "Accenture"

    def test_blueprint_company_non_mentionne_accepted(self):
        """Company can be 'Non mentionné' when not stated in the offer."""
        bp = self._make_blueprint(company="Non mentionné")
        assert bp.company == "Non mentionné"

    def test_blueprint_serializes_job_title_and_company(self):
        bp = self._make_blueprint()
        data = bp.model_dump()
        assert "job_title" in data
        assert "company" in data

    def test_alignment_warnings_defaults_to_empty_list(self):
        bp = self._make_blueprint()
        assert bp.alignment_warnings == []

    def test_critical_gaps_defaults_to_empty_list(self):
        bp = self._make_blueprint()
        assert bp.critical_gaps == []


# ── KeywordMatch backward compatibility ───────────────────────────────────────

class TestKeywordMatchBackwardCompat:
    """KeywordMatch with importance/frequency fields must deserialize from
    both legacy (old snapshots missing the fields) and enriched payloads."""

    def test_legacy_data_without_new_fields_gets_defaults(self):
        """Old DB snapshots without importance/frequency still load."""
        legacy = {"keyword": "Python", "category": "hard_skill", "is_found": True}
        km = KeywordMatch.model_validate(legacy)
        assert km.importance == "medium"
        assert km.frequency == 0
        assert km.context == ""

    def test_enriched_data_with_all_fields(self):
        """Full payload with new fields validates correctly."""
        data = {
            "keyword": "Kubernetes",
            "category": "hard_skill",
            "is_found": True,
            "context": "Section Compétences",
            "importance": "high",
            "frequency": 3,
        }
        km = KeywordMatch.model_validate(data)
        assert km.importance == "high"
        assert km.frequency == 3

    def test_importance_accepts_all_levels(self):
        """All three importance levels are valid."""
        for level in ["high", "medium", "low"]:
            km = KeywordMatch(
                keyword="x", category="hard_skill", is_found=False, importance=level
            )
            assert km.importance == level

    def test_invalid_importance_rejected(self):
        """Importance must be one of the three literals."""
        with pytest.raises(ValidationError):
            KeywordMatch(
                keyword="x", category="hard_skill", is_found=False, importance="critical"
            )

    def test_frequency_zero_when_not_found(self):
        km = KeywordMatch(keyword="Go", category="hard_skill", is_found=False, frequency=0)
        assert km.frequency == 0

    def test_ats_validation_roundtrip_with_weighted_matrix(self):
        """ATSValidation with enriched keyword_matrix serializes and deserializes."""
        matrix = [
            KeywordMatch(keyword="Python", category="hard_skill", is_found=True,
                         importance="high", frequency=5, context="Skills"),
            KeywordMatch(keyword="Leadership", category="soft_skill", is_found=False,
                         importance="low", frequency=0, context="Manquant"),
        ]
        ats = ATSValidation(
            score=83,
            passed=True,
            missing_keywords=["Leadership"],
            formatting_issues=[],
            recommendations=["Add Leadership"],
            keyword_matrix=matrix,
            ats_readability="high",
            feedback_summary="Good ATS score",
            knock_out_checks=[],
            raw_pdf_text="sample text",
        )
        data = ats.model_dump()
        restored = ATSValidation.model_validate(data)
        assert restored.keyword_matrix[0].importance == "high"
        assert restored.keyword_matrix[0].frequency == 5
        assert restored.keyword_matrix[1].importance == "low"
        assert restored.keyword_matrix[1].frequency == 0

    def test_legacy_ats_validation_without_new_keyword_fields(self):
        """Old ATSValidation snapshots with keyword_matrix missing importance/frequency."""
        legacy_ats = {
            "score": 60,
            "passed": False,
            "missing_keywords": ["Docker"],
            "formatting_issues": [],
            "recommendations": [],
            "keyword_matrix": [
                {"keyword": "Docker", "category": "hard_skill", "is_found": False, "context": "Manquant"},
                {"keyword": "Python", "category": "hard_skill", "is_found": True, "context": "Skills"},
            ],
            "ats_readability": "medium",
            "feedback_summary": "Needs improvement",
        }
        ats = ATSValidation.model_validate(legacy_ats)
        assert ats.keyword_matrix[0].importance == "medium"
        assert ats.keyword_matrix[0].frequency == 0
        assert ats.keyword_matrix[1].importance == "medium"
        assert ats.keyword_matrix[1].frequency == 0


# ── SSE Agent Status contract ─────────────────────────────────────────────────

class TestAgentStatusEventContract:
    """AgentIdentifier, AgentState, AgentStatusEvent for SSE streaming."""

    def test_agent_identifier_has_all_agents(self):
        expected = {"architect", "writer", "auditor", "interrogator", "gatekeeper", "interviewer"}
        actual = {member.value for member in AgentIdentifier}
        assert actual == expected

    def test_agent_state_has_all_states(self):
        expected = {"pending", "running", "completed", "error", "suspended"}
        actual = {member.value for member in AgentState}
        assert actual == expected

    def test_event_construction_minimal(self):
        event = AgentStatusEvent(
            agent=AgentIdentifier.WRITER,
            state=AgentState.RUNNING,
        )
        assert event.agent == "writer"
        assert event.state == "running"
        assert event.message is None

    def test_event_construction_with_message(self):
        event = AgentStatusEvent(
            agent=AgentIdentifier.GATEKEEPER,
            state=AgentState.ERROR,
            message="LLM timeout",
        )
        assert event.message == "LLM timeout"

    def test_event_serialization_roundtrip(self):
        event = AgentStatusEvent(
            agent=AgentIdentifier.ARCHITECT,
            state=AgentState.COMPLETED,
            message="Blueprint generated",
        )
        data = event.model_dump()
        restored = AgentStatusEvent.model_validate(data)
        assert restored.agent == AgentIdentifier.ARCHITECT
        assert restored.state == AgentState.COMPLETED
        assert restored.message == "Blueprint generated"

    def test_event_json_output_is_flat(self):
        event = AgentStatusEvent(
            agent=AgentIdentifier.WRITER,
            state=AgentState.PENDING,
        )
        json_str = event.model_dump_json()
        assert '"agent":"writer"' in json_str
        assert '"state":"pending"' in json_str

    def test_invalid_agent_rejected(self):
        with pytest.raises(ValidationError):
            AgentStatusEvent(agent="unknown_agent", state="running")

    def test_invalid_state_rejected(self):
        with pytest.raises(ValidationError):
            AgentStatusEvent(agent="writer", state="unknown_state")


# ── CVGenerationRequest.client_id (non-breaking) ─────────────────────────────

class TestCVGenerationRequestClientId:
    """client_id must be optional and non-breaking for existing payloads."""

    def test_client_id_absent_by_default(self):
        req = CVGenerationRequest(job_posting="test")
        assert req.client_id is None

    def test_client_id_accepted_when_provided(self):
        req = CVGenerationRequest(job_posting="test", client_id="abc-123")
        assert req.client_id == "abc-123"

    def test_legacy_payload_without_client_id_still_validates(self):
        """Existing frontend payloads must not break."""
        legacy = {"job_posting": "Backend Python Developer"}
        req = CVGenerationRequest.model_validate(legacy)
        assert req.job_posting == "Backend Python Developer"
        assert req.client_id is None

    def test_serialized_output_includes_client_id(self):
        req = CVGenerationRequest(job_posting="x", client_id="test-id")
        data = req.model_dump()
        assert "client_id" in data
        assert data["client_id"] == "test-id"
