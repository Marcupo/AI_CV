"""
Unit tests for CVGenerationService.

Covers:
- _filter_redundant_suggestions: dedup logic for all suggestion types,
  with special focus on the target_locations contract (not target_cantons).
- Service initialization guard: generate_cv() and resume_cv_generation()
  raise ValueError when the service has not been initialized.
- UserProfile.preferences.target_locations round-trip via model_validate.
"""

import sys
from pathlib import Path
from unittest.mock import MagicMock

import pytest

sys.path.insert(0, str(Path(__file__).parent))


# ── Fixture helpers ────────────────────────────────────────────────────────────

def _profile(
    *,
    languages=None,
    skills=None,
    experiences=None,
    education=None,
    hobbies=None,
    target_locations=None,
) -> dict:
    """Build a minimal serialised profile dict suitable for the dedup filter."""
    return {
        "languages": languages or [],
        "skills": skills or [],
        "experiences": experiences or [],
        "education": education or [],
        "hobbies": hobbies or [],
        "preferences": {
            "target_locations": target_locations or [],
        },
    }


def _sc(type_: str, data: dict, emoji: str = None) -> dict:
    """Build a raw SuggestedChange dict."""
    sc = {"type": type_, "data": data}
    if emoji:
        sc["emoji"] = emoji
    return sc


# ── _filter_redundant_suggestions: language ───────────────────────────────────

class TestFilterLanguageSuggestions:

    def test_duplicate_language_same_level_is_filtered(self):
        from services import CVGenerationService
        profile = _profile(languages=[{"language": "French", "level": "Native"}])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("language", {"language": "French", "level": "Native"})], profile
        )
        assert result == []

    def test_duplicate_language_case_insensitive(self):
        from services import CVGenerationService
        profile = _profile(languages=[{"language": "french", "level": "native"}])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("language", {"language": "French", "level": "Native"})], profile
        )
        assert result == []

    def test_novel_language_passes_through(self):
        from services import CVGenerationService
        profile = _profile(languages=[{"language": "French", "level": "Native"}])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("language", {"language": "English", "level": "C1"})], profile
        )
        assert len(result) == 1

    def test_same_language_different_level_passes_through(self):
        """A language upgrade (level change) must NOT be filtered."""
        from services import CVGenerationService
        profile = _profile(languages=[{"language": "German", "level": "B1"}])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("language", {"language": "German", "level": "C1"})], profile
        )
        assert len(result) == 1

    def test_empty_profile_languages_allows_all(self):
        from services import CVGenerationService
        profile = _profile()
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("language", {"language": "Spanish", "level": "B2"})], profile
        )
        assert len(result) == 1


# ── _filter_redundant_suggestions: skill ──────────────────────────────────────

class TestFilterSkillSuggestions:

    def test_duplicate_skill_by_name_is_filtered(self):
        from services import CVGenerationService
        profile = _profile(
            skills=[{"category": "Backend", "items": ["Python", "FastAPI"]}]
        )
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("skill", {"name": "python"})], profile
        )
        assert result == []

    def test_duplicate_skill_case_insensitive(self):
        from services import CVGenerationService
        profile = _profile(
            skills=[{"category": "Backend", "items": ["FastAPI"]}]
        )
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("skill", {"name": "FASTAPI"})], profile
        )
        assert result == []

    def test_novel_skill_passes_through(self):
        from services import CVGenerationService
        profile = _profile(
            skills=[{"category": "Backend", "items": ["Python"]}]
        )
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("skill", {"name": "Kubernetes"})], profile
        )
        assert len(result) == 1

    def test_empty_skill_list_allows_any_skill(self):
        from services import CVGenerationService
        profile = _profile()
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("skill", {"name": "Docker"})], profile
        )
        assert len(result) == 1


# ── _filter_redundant_suggestions: canton/location uses target_locations ───────

class TestFilterCantonSuggestionsUsesTargetLocations:
    """
    The dedup filter for canton-type suggestions must read
    preferences.target_locations — NOT the deprecated target_cantons field.
    """

    def test_canton_duplicate_in_target_locations_is_filtered(self):
        """A canton suggestion is filtered when its name is already in target_locations."""
        from services import CVGenerationService
        profile = _profile(target_locations=["Vaud", "Genève"])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("canton", {"name": "Genève"})], profile
        )
        assert result == [], (
            "canton suggestion for 'Genève' must be filtered when "
            "'Genève' is already in preferences.target_locations"
        )

    def test_canton_duplicate_case_insensitive(self):
        from services import CVGenerationService
        profile = _profile(target_locations=["genève"])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("canton", {"name": "Genève"})], profile
        )
        assert result == []

    def test_canton_novel_location_passes_through(self):
        """A canton suggestion for a new location must NOT be filtered."""
        from services import CVGenerationService
        profile = _profile(target_locations=["Vaud"])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("canton", {"name": "Berne"})], profile
        )
        assert len(result) == 1

    def test_empty_target_locations_allows_any_canton(self):
        """When target_locations is empty every canton suggestion passes through."""
        from services import CVGenerationService
        profile = _profile(target_locations=[])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("canton", {"name": "Zürich"})], profile
        )
        assert len(result) == 1

    def test_old_target_cantons_key_does_not_trigger_dedup(self):
        """Using the old target_cantons key in the profile MUST NOT accidentally
        deduplicate suggestions — the filter only reads target_locations."""
        from services import CVGenerationService
        # Simulate a stale profile that still uses the old key name
        profile = {
            "languages": [], "skills": [], "experiences": [],
            "education": [], "hobbies": [],
            "preferences": {
                "target_cantons": ["Genève"],      # old field
                "target_locations": [],             # new field — empty
            },
        }
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("canton", {"name": "Genève"})], profile
        )
        # target_locations is empty → suggestion must NOT be filtered
        assert len(result) == 1, (
            "Dedup must read target_locations, not the deprecated target_cantons key"
        )

    def test_multiple_cantons_only_duplicates_filtered(self):
        from services import CVGenerationService
        profile = _profile(target_locations=["Vaud", "Genève"])
        suggestions = [
            _sc("canton", {"name": "Genève"}),   # duplicate → filtered
            _sc("canton", {"name": "Berne"}),     # novel → passes
        ]
        result = CVGenerationService._filter_redundant_suggestions(suggestions, profile)
        assert len(result) == 1
        assert result[0]["data"]["name"] == "Berne"


# ── _filter_redundant_suggestions: experience ─────────────────────────────────

class TestFilterExperienceSuggestions:

    def test_duplicate_experience_company_position_is_filtered(self):
        from services import CVGenerationService
        profile = _profile(
            experiences=[{"company": "ACME", "position": "Developer"}]
        )
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("experience", {"company": "acme", "position": "developer"})], profile
        )
        assert result == []

    def test_novel_experience_passes_through(self):
        from services import CVGenerationService
        profile = _profile(
            experiences=[{"company": "ACME", "position": "Developer"}]
        )
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("experience", {"company": "Globex", "position": "Lead Developer"})],
            profile,
        )
        assert len(result) == 1


# ── _filter_redundant_suggestions: education ──────────────────────────────────

class TestFilterEducationSuggestions:

    def test_duplicate_education_is_filtered(self):
        from services import CVGenerationService
        profile = _profile(
            education=[{"school": "EPFL", "degree": "MSc Computer Science"}]
        )
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("education", {"school": "epfl", "degree": "msc computer science"})],
            profile,
        )
        assert result == []

    def test_novel_education_passes_through(self):
        from services import CVGenerationService
        profile = _profile(education=[{"school": "EPFL", "degree": "BSc"}])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("education", {"school": "HEC Lausanne", "degree": "MBA"})], profile
        )
        assert len(result) == 1


# ── _filter_redundant_suggestions: hobby ──────────────────────────────────────

class TestFilterHobbySuggestions:

    def test_duplicate_hobby_is_filtered(self):
        from services import CVGenerationService
        profile = _profile(hobbies=[{"name": "Football"}])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("hobby", {"name": "football"})], profile
        )
        assert result == []

    def test_novel_hobby_passes_through(self):
        from services import CVGenerationService
        profile = _profile(hobbies=[{"name": "Football"}])
        result = CVGenerationService._filter_redundant_suggestions(
            [_sc("hobby", {"name": "Photography"})], profile
        )
        assert len(result) == 1


# ── _filter_redundant_suggestions: mixed batch ────────────────────────────────

class TestFilterMixedBatch:

    def test_mixed_batch_only_duplicates_removed(self):
        from services import CVGenerationService
        profile = _profile(
            languages=[{"language": "French", "level": "Native"}],
            skills=[{"category": "Backend", "items": ["Python"]}],
            target_locations=["Vaud"],
        )
        suggestions = [
            _sc("language", {"language": "French", "level": "Native"}),  # dup
            _sc("language", {"language": "English", "level": "C1"}),      # novel
            _sc("skill", {"name": "python"}),                              # dup
            _sc("skill", {"name": "Kubernetes"}),                          # novel
            _sc("canton", {"name": "Vaud"}),                               # dup
            _sc("canton", {"name": "Berne"}),                              # novel
        ]
        result = CVGenerationService._filter_redundant_suggestions(suggestions, profile)
        assert len(result) == 3
        types_data = [(r["type"], r["data"]) for r in result]
        assert ("language", {"language": "English", "level": "C1"}) in types_data
        assert ("skill", {"name": "Kubernetes"}) in types_data
        assert ("canton", {"name": "Berne"}) in types_data

    def test_empty_suggestions_returns_empty(self):
        from services import CVGenerationService
        profile = _profile(target_locations=["Vaud"])
        result = CVGenerationService._filter_redundant_suggestions([], profile)
        assert result == []

    def test_empty_profile_passes_all_through(self):
        from services import CVGenerationService
        profile = _profile()
        suggestions = [
            _sc("language", {"language": "Italian", "level": "B1"}),
            _sc("skill", {"name": "Terraform"}),
            _sc("canton", {"name": "Zürich"}),
        ]
        result = CVGenerationService._filter_redundant_suggestions(suggestions, profile)
        assert len(result) == 3


# ── Service initialization guard ──────────────────────────────────────────────

class TestServiceInitializationGuard:

    @pytest.mark.asyncio
    async def test_generate_cv_raises_when_not_initialized(self):
        """generate_cv() must raise ValueError before agents are set up."""
        from services import CVGenerationService
        service = CVGenerationService()
        assert service.agents is None
        with pytest.raises(ValueError, match="not initialized"):
            await service.generate_cv(job_posting="Senior DevOps Engineer")

    @pytest.mark.asyncio
    async def test_resume_cv_raises_on_unknown_session(self):
        """resume_cv_generation() raises ValueError for sessions not in cache."""
        from services import CVGenerationService
        from models import UserAnswer
        service = CVGenerationService()
        service.agents = MagicMock()  # bypass the initialization check
        with pytest.raises(ValueError, match="not found or expired"):
            await service.resume_cv_generation(
                session_id="nonexistent-session-uuid",
                answers=[],
            )


# ── UserProfile.preferences round-trip ────────────────────────────────────────

class TestUserProfilePreferencesRoundTrip:
    """Verify that target_locations survives a full profile model_validate/model_dump cycle."""

    def test_target_locations_round_trips_correctly(self):
        from models import UserProfile
        original = {"preferences": {"target_locations": ["Vaud", "Genève", "Berne"]}}
        profile = UserProfile.model_validate(original)
        assert profile.preferences.target_locations == ["Vaud", "Genève", "Berne"]
        dumped = profile.model_dump()
        assert dumped["preferences"]["target_locations"] == ["Vaud", "Genève", "Berne"]

    def test_target_cantons_ignored_in_profile_validation(self):
        """A profile JSON that still contains target_cantons must not crash."""
        from models import UserProfile
        stale_json = {"preferences": {"target_cantons": ["Vaud"], "target_locations": []}}
        profile = UserProfile.model_validate(stale_json)
        assert profile.preferences.target_locations == []

    def test_missing_info_to_questions_skill_section(self):
        """_missing_info_to_questions maps 'Compétence' category to 'skills'."""
        from services import CVGenerationService
        from models import MissingInformation
        item = MissingInformation(
            category="Compétence Technique",
            description="Missing skill",
            suggested_questions=["Do you have Docker experience?"],
            priority=4,
        )
        questions = CVGenerationService._missing_info_to_questions([item])
        assert len(questions) == 1
        assert questions[0].target_section == "skills"

    def test_missing_info_low_priority_filtered(self):
        """Items with priority < 3 are excluded from the questions list."""
        from services import CVGenerationService
        from models import MissingInformation
        item = MissingInformation(
            category="Nice to have",
            description="Minor gap",
            suggested_questions=["Do you like Python?"],
            priority=2,
        )
        questions = CVGenerationService._missing_info_to_questions([item], min_priority=3)
        assert questions == []


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
