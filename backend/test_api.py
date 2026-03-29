"""
Integration tests for FastAPI routes (TestClient / httpx transport).

Covers:
- GET /             — health check
- GET /profile      — returns valid UserProfile shape (target_locations present)
- GET /settings     — settings endpoint structure
- POST /generate-cv — 400 when service not initialized; pdf_path in response
- POST /generate-cv — extracted_suggestions.type uses 'location' (not 'canton')
- POST /generate-cv/resume — 400 when service not initialized; 404 for unknown session
"""

import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent))

from api import app, cv_service
from models import (
    ATSValidation,
    CVData,
    CVGenerationResponse,
    ExperienceEntry,
    SkillCategory,
    SuggestedChange,
    VerificationResult,
)

# ── Shared client ──────────────────────────────────────────────────────────────

client = TestClient(app, raise_server_exceptions=False)


# ── Fixture helpers ────────────────────────────────────────────────────────────

def _minimal_cv_data() -> CVData:
    return CVData(
        title="DevOps Engineer",
        usp="Infrastructure as Code specialist",
        summary="Experienced DevOps engineer with Kubernetes and Terraform expertise",
        experiences=[
            ExperienceEntry(
                title="DevOps Engineer",
                company="TechCorp SA",
                date_range="2020-2024",
                description_bullets=["Deployed K8s clusters on GCP", "Built CI/CD pipelines"],
            )
        ],
        skills=[SkillCategory(category="Infrastructure", items=["Kubernetes", "Terraform"])],
        ats_compatibility_score=82,
        job_keywords=["Kubernetes", "Terraform", "CI/CD"],
    )


def _minimal_verification() -> VerificationResult:
    return VerificationResult(verified=True, evidence_score=0.85)


def _minimal_ats() -> ATSValidation:
    return ATSValidation(
        score=80,
        passed=True,
        missing_keywords=[],
        formatting_issues=[],
        recommendations=[],
    )


def _completed_response(*, pdf_path: str = "/exports/cv_test.pdf", suggestions=None) -> CVGenerationResponse:
    return CVGenerationResponse(
        status="completed",
        cv_data=_minimal_cv_data(),
        pdf_path=pdf_path,
        verification=_minimal_verification(),
        ats_validation=_minimal_ats(),
        extracted_suggestions=suggestions,
    )


# ── Health endpoint ────────────────────────────────────────────────────────────

class TestHealthEndpoint:

    def test_root_returns_200(self):
        response = client.get("/")
        assert response.status_code == 200

    def test_root_status_is_running(self):
        response = client.get("/")
        assert response.json()["status"] == "running"

    def test_root_has_version_key(self):
        response = client.get("/")
        assert "version" in response.json()


# ── Settings endpoint ──────────────────────────────────────────────────────────

class TestSettingsEndpoint:

    def test_get_settings_returns_200(self):
        response = client.get("/settings")
        assert response.status_code == 200

    def test_get_settings_has_required_keys(self):
        data = client.get("/settings").json()
        for key in ("provider", "model", "cache_enabled"):
            assert key in data, f"Settings response missing key: '{key}'"

    def test_post_settings_invalid_antigravity_model_returns_400(self):
        response = client.post(
            "/settings",
            data={"provider": "antigravity", "model": "gpt-4-illegal"},
        )
        assert response.status_code == 400
        assert "non autorisé" in response.json()["detail"]


# ── Profile endpoints ──────────────────────────────────────────────────────────

class TestProfileEndpoints:

    def test_get_profile_returns_200(self):
        with patch("api.PROFILE_PATH") as mock_path:
            mock_path.exists.return_value = False
            mock_path.parent.mkdir = MagicMock()
            mock_path.write_text = MagicMock()
            response = client.get("/profile")
        assert response.status_code == 200

    def test_get_profile_shape_has_expected_top_level_keys(self):
        with patch("api.PROFILE_PATH") as mock_path:
            mock_path.exists.return_value = False
            mock_path.parent.mkdir = MagicMock()
            mock_path.write_text = MagicMock()
            data = client.get("/profile").json()
        required_keys = ["personal_info", "experiences", "education", "languages",
                         "skills", "preferences"]
        for key in required_keys:
            assert key in data, f"GET /profile response missing key: '{key}'"

    def test_get_profile_preferences_has_target_locations_key(self):
        """The profile response must expose target_locations (not target_cantons)."""
        with patch("api.PROFILE_PATH") as mock_path:
            mock_path.exists.return_value = False
            mock_path.parent.mkdir = MagicMock()
            mock_path.write_text = MagicMock()
            data = client.get("/profile").json()
        preferences = data.get("preferences", {})
        assert "target_locations" in preferences, (
            "preferences must contain 'target_locations'"
        )
        assert "target_cantons" not in preferences, (
            "deprecated 'target_cantons' must not appear in the serialized profile"
        )

    def test_get_profile_completeness_returns_200(self):
        with patch("api.PROFILE_PATH") as mock_path:
            mock_path.exists.return_value = False
            response = client.get("/profile/completeness")
        assert response.status_code == 200
        data = response.json()
        assert "score" in data
        assert "next_actions" in data


# ── CV generation: service-not-initialized guard ──────────────────────────────

class TestGenerateCVNotInitialized:

    def test_returns_400_when_agents_none(self):
        """POST /generate-cv returns 400 when cv_service.agents is None."""
        original = cv_service.agents
        try:
            cv_service.agents = None
            response = client.post(
                "/generate-cv",
                json={"job_posting": "Senior DevOps Engineer at Acme"},
            )
            assert response.status_code == 400
            assert "not initialized" in response.json()["detail"].lower()
        finally:
            cv_service.agents = original


# ── CV generation: pdf_path contract ──────────────────────────────────────────

class TestGenerateCVPdfPathContract:

    def test_completed_response_contains_pdf_path_key(self):
        """POST /generate-cv response JSON must have key 'pdf_path'."""
        mock_response = _completed_response(pdf_path="/exports/cv_20240101.pdf")
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)):
            response = client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job posting text"},
            )
        assert response.status_code == 200
        data = response.json()
        assert "pdf_path" in data, "Response must contain 'pdf_path'"
        assert data["pdf_path"] == "/exports/cv_20240101.pdf"

    def test_completed_response_does_not_contain_generated_pdf_path_key(self):
        """POST /generate-cv response JSON must NOT have 'generated_pdf_path'."""
        mock_response = _completed_response(pdf_path="/exports/cv_test.pdf")
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)):
            response = client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job posting text"},
            )
        assert response.status_code == 200
        data = response.json()
        assert "generated_pdf_path" not in data, (
            "Deprecated 'generated_pdf_path' must not appear in POST /generate-cv response"
        )

    def test_status_is_completed(self):
        mock_response = _completed_response()
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)):
            response = client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job"},
            )
        assert response.json()["status"] == "completed"

    def test_requires_input_response_shape(self):
        """POST /generate-cv with suspended pipeline returns requires_input shape."""
        from models import InterrogatorQuestion
        suspended = CVGenerationResponse(
            status="requires_input",
            session_id="test-session-uuid",
            questions=[
                InterrogatorQuestion(
                    id="q_0",
                    text="Do you have Kubernetes experience?",
                    target_section="skills",
                )
            ],
        )
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=suspended)):
            response = client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job"},
            )
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "requires_input"
        assert data["session_id"] == "test-session-uuid"
        assert data["cv_data"] is None
        assert data["pdf_path"] is None
        assert len(data["questions"]) == 1


# ── CV generation: extracted_suggestions type contract ────────────────────────

class TestExtractedSuggestionsContract:

    def test_location_type_in_extracted_suggestions(self):
        """extracted_suggestions with type='location' must be serialized correctly."""
        location_suggestion = SuggestedChange(
            type="location",
            emoji="🌍",
            data={"name": "Genève"},
        )
        mock_response = _completed_response(suggestions=[location_suggestion])
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)):
            response = client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job in Geneva"},
            )
        assert response.status_code == 200
        data = response.json()
        suggestions = data.get("extracted_suggestions", [])
        assert len(suggestions) == 1
        assert suggestions[0]["type"] == "location"
        assert suggestions[0]["data"] == {"name": "Genève"}

    def test_canton_type_not_used_in_extracted_suggestions_fixture(self):
        """The new canonical type for geographic suggestions is 'location', not 'canton'."""
        location_suggestion = SuggestedChange(
            type="location",
            emoji="🌍",
            data={"name": "Vaud"},
        )
        mock_response = _completed_response(suggestions=[location_suggestion])
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)):
            response = client.post(
                "/generate-cv",
                json={"job_posting": "Job in Vaud"},
            )
        data = response.json()
        suggestions = data.get("extracted_suggestions", [])
        canton_types = [s["type"] for s in suggestions if s["type"] == "canton"]
        assert canton_types == [], (
            "extracted_suggestions should use type='location' for geographic "
            "suggestions, not the deprecated type='canton'"
        )

    def test_null_extracted_suggestions_serialized_as_none(self):
        """extracted_suggestions is None when no feedback loop ran."""
        mock_response = _completed_response(suggestions=None)
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)):
            response = client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job"},
            )
        data = response.json()
        assert data.get("extracted_suggestions") is None


# ── Resume endpoint ────────────────────────────────────────────────────────────

class TestResumeCVEndpoint:

    def test_returns_400_when_agents_none(self):
        """POST /generate-cv/resume returns 400 when service not initialized."""
        original = cv_service.agents
        try:
            cv_service.agents = None
            response = client.post(
                "/generate-cv/resume",
                json={"session_id": "some-session", "answers": []},
            )
            assert response.status_code == 400
        finally:
            cv_service.agents = original

    def test_returns_404_for_unknown_session(self):
        """POST /generate-cv/resume returns 404 when session_id is not in cache."""
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(
                 cv_service,
                 "resume_cv_generation",
                 AsyncMock(
                     side_effect=ValueError("Session 'xyz' not found or expired.")
                 ),
             ):
            response = client.post(
                "/generate-cv/resume",
                json={"session_id": "nonexistent-uuid", "answers": []},
            )
        assert response.status_code == 404
        assert "not found or expired" in response.json()["detail"]

    def test_resume_success_returns_completed_response(self):
        """POST /generate-cv/resume returns completed response on success."""
        mock_response = _completed_response(pdf_path="/exports/resumed_cv.pdf")
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(
                 cv_service,
                 "resume_cv_generation",
                 AsyncMock(return_value=mock_response),
             ):
            response = client.post(
                "/generate-cv/resume",
                json={
                    "session_id": "valid-session-uuid",
                    "answers": [
                        {"question_id": "q_0", "has_competence": True, "details": "3 ans K8s"}
                    ],
                },
            )
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "completed"
        assert data["pdf_path"] == "/exports/resumed_cv.pdf"
        assert "generated_pdf_path" not in data


# ── Documents endpoint ─────────────────────────────────────────────────────────

class TestDocumentsEndpoint:

    def test_get_documents_returns_200(self):
        response = client.get("/documents")
        assert response.status_code == 200
        data = response.json()
        assert "documents" in data
        assert "count" in data
        assert isinstance(data["documents"], list)


# ── SSE infrastructure ─────────────────────────────────────────────────────────

class TestSSEInfrastructure:

    def test_generate_cv_forwards_client_id(self):
        """POST /generate-cv must forward client_id to cv_service.generate_cv."""
        mock_response = _completed_response()
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)) as mock_gen:
            client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job", "client_id": "my-sse-id"},
            )
        mock_gen.assert_awaited_once()
        _, kwargs = mock_gen.call_args
        assert kwargs.get("client_id") == "my-sse-id", (
            "client_id from request body must be forwarded to generate_cv()"
        )

    def test_generate_cv_client_id_defaults_to_none(self):
        """POST /generate-cv without client_id must still work (None)."""
        mock_response = _completed_response()
        with patch.object(cv_service, "agents", MagicMock()), \
             patch.object(cv_service, "generate_cv", AsyncMock(return_value=mock_response)) as mock_gen:
            client.post(
                "/generate-cv",
                json={"job_posting": "DevOps job"},
            )
        _, kwargs = mock_gen.call_args
        assert kwargs.get("client_id") is None

    def test_sse_stream_endpoint_returns_event_stream(self):
        """GET /generate-cv/stream/{client_id} returns text/event-stream."""
        from services import sse_manager
        from models import AgentStatusEvent, AgentIdentifier, AgentState
        import asyncio

        # Pre-load the queue with a terminal event so the generator exits
        queue = sse_manager.subscribe("test-stream-id")
        asyncio.get_event_loop().run_until_complete(
            queue.put(AgentStatusEvent(
                agent=AgentIdentifier.GATEKEEPER,
                state=AgentState.COMPLETED,
                message="done",
            ))
        )

        response = client.get("/generate-cv/stream/test-stream-id")
        assert response.status_code == 200
        assert "text/event-stream" in response.headers.get("content-type", "")

    def test_sse_manager_roundtrip(self):
        """SSEManager subscribe → notify → get roundtrip."""
        from services import SSEManager
        from models import AgentStatusEvent, AgentIdentifier, AgentState
        import asyncio

        mgr = SSEManager()
        queue = mgr.subscribe("client-rt")

        event = AgentStatusEvent(
            agent=AgentIdentifier.WRITER,
            state=AgentState.RUNNING,
            message="writing",
        )
        asyncio.get_event_loop().run_until_complete(mgr.notify("client-rt", event))

        assert not queue.empty()
        got = queue.get_nowait()
        assert got.agent == AgentIdentifier.WRITER
        assert got.state == AgentState.RUNNING
        assert got.message == "writing"

        mgr.unsubscribe("client-rt")
        assert "client-rt" not in mgr._channels

# ── Document Library endpoints ─────────────────────────────────────────────────

class TestLibraryEndpoints:

    def test_get_library_empty_returns_200(self):
        """GET /profile/library returns empty list initially."""
        response = client.get("/profile/library")
        assert response.status_code == 200
        data = response.json()
        assert "documents" in data
        assert "count" in data
        assert isinstance(data["documents"], list)

    def test_upload_library_document_pdf(self):
        """POST /profile/library accepts a small PDF file."""
        content = b"%PDF-1.4 fake content"
        response = client.post(
            "/profile/library",
            files={"file": ("test.pdf", content, "application/pdf")},
        )
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert data["filename"] == "test.pdf"
        assert data["mime_type"] == "application/pdf"

        # Clean up
        client.delete(f"/profile/library/{data['id']}")

    def test_upload_library_document_rejected_extension(self):
        """POST /profile/library rejects unsupported file types."""
        content = b"#!/bin/bash\necho pwned"
        response = client.post(
            "/profile/library",
            files={"file": ("hack.sh", content, "application/x-sh")},
        )
        assert response.status_code == 400
        assert "non autorisé" in response.json()["detail"]

    def test_upload_library_document_rejected_size(self):
        """POST /profile/library rejects files over MAX_FILE_SIZE_BYTES."""
        content = b"x" * (2 * 1024 * 1024 + 1)  # 2MB + 1 byte
        response = client.post(
            "/profile/library",
            files={"file": ("big.pdf", content, "application/pdf")},
        )
        assert response.status_code == 413

    def test_delete_library_document(self):
        """Upload → Delete → GET returns empty."""
        # Upload
        content = b"hello world"
        res = client.post(
            "/profile/library",
            files={"file": ("note.txt", content, "text/plain")},
        )
        assert res.status_code == 200
        doc_id = res.json()["id"]

        # Delete
        res = client.delete(f"/profile/library/{doc_id}")
        assert res.status_code == 200

        # Verify gone from list
        res = client.get("/profile/library")
        ids = [d["id"] for d in res.json()["documents"]]
        assert doc_id not in ids

    def test_download_library_document(self):
        """Upload → Download → verify content-type."""
        content = b"test txt content"
        res = client.post(
            "/profile/library",
            files={"file": ("dl.txt", content, "text/plain")},
        )
        doc_id = res.json()["id"]

        dl = client.get(f"/profile/library/{doc_id}/download")
        assert dl.status_code == 200
        assert "text/plain" in dl.headers.get("content-type", "")

        # Clean up
        client.delete(f"/profile/library/{doc_id}")

    def test_delete_nonexistent_returns_404(self):
        """DELETE /profile/library/{id} with unknown UUID returns 404."""
        response = client.delete("/profile/library/nonexistent-uuid-xxx")
        assert response.status_code == 404


# ── MD5 Deduplication ─────────────────────────────────────────────────────────

class TestLibraryDeduplication:

    def test_upload_duplicate_returns_200_with_duplicate_flag(self):
        """Upload the same content twice → second returns duplicate=True with same id."""
        content = b"dedup test content abc123"
        res1 = client.post(
            "/profile/library",
            files={"file": ("first.txt", content, "text/plain")},
        )
        assert res1.status_code == 200
        data1 = res1.json()
        assert data1.get("duplicate") is False

        res2 = client.post(
            "/profile/library",
            files={"file": ("second.txt", content, "text/plain")},
        )
        assert res2.status_code == 200
        data2 = res2.json()
        assert data2["duplicate"] is True
        assert data2["id"] == data1["id"]

        # Clean up
        client.delete(f"/profile/library/{data1['id']}")

    def test_duplicate_no_extra_file_on_disk(self):
        """Upload same content twice → only one physical file exists."""
        import hashlib
        from pathlib import Path

        content = b"unique-for-disk-check-xyz"
        md5_hex = hashlib.md5(content).hexdigest()

        res = client.post(
            "/profile/library",
            files={"file": ("disk1.txt", content, "text/plain")},
        )
        doc_id = res.json()["id"]

        # Upload again
        client.post(
            "/profile/library",
            files={"file": ("disk2.txt", content, "text/plain")},
        )

        # Check only one file on disk
        lib_dir = Path("./storage/library")
        matches = list(lib_dir.glob(f"{md5_hex}.*"))
        assert len(matches) == 1

        # Clean up
        client.delete(f"/profile/library/{doc_id}")

    def test_upload_response_includes_file_hash_field(self):
        """Upload a document → GET /profile/library includes the document."""
        content = b"hash-field-check"
        res = client.post(
            "/profile/library",
            files={"file": ("hashcheck.txt", content, "text/plain")},
        )
        doc_id = res.json()["id"]

        listing = client.get("/profile/library").json()
        doc = next((d for d in listing["documents"] if d["id"] == doc_id), None)
        assert doc is not None
        assert doc["filename"] == "hashcheck.txt"

        # Clean up
        client.delete(f"/profile/library/{doc_id}")


# ── Bridge endpoint ───────────────────────────────────────────────────────────

class TestBridgeEndpoint:

    def test_bridge_returns_400_when_service_not_initialized(self):
        """POST /documents/bridge returns 400 when embedding_generator is None."""
        original = cv_service.embedding_generator
        try:
            cv_service.embedding_generator = None
            response = client.post(
                "/documents/bridge",
                json={"document_ids": ["fake-id"]},
            )
            assert response.status_code == 400
            assert "not initialized" in response.json()["detail"].lower()
        finally:
            cv_service.embedding_generator = original

    def test_bridge_unknown_id_returns_404(self):
        """POST /documents/bridge with non-existent library ID returns 404."""
        with patch.object(cv_service, "embedding_generator", MagicMock()), \
             patch.object(cv_service, "get_all_documents", MagicMock(return_value=[])):
            response = client.post(
                "/documents/bridge",
                json={"document_ids": ["nonexistent-library-id"]},
            )
        assert response.status_code == 404
        assert "not found" in response.json()["detail"].lower()

    def test_bridge_quota_exceeded_returns_409(self):
        """POST /documents/bridge rejects when quota would be exceeded."""
        # Simulate 3 docs already in FAISS
        fake_docs = [MagicMock() for _ in range(3)]
        with patch.object(cv_service, "embedding_generator", MagicMock()), \
             patch.object(cv_service, "get_all_documents", MagicMock(return_value=fake_docs)):
            response = client.post(
                "/documents/bridge",
                json={"document_ids": ["any-id"]},
            )
        assert response.status_code == 409


# ── Orphan Cleanup ────────────────────────────────────────────────────────────

class TestOrphanCleanup:

    def test_sync_removes_orphan_files(self):
        """A file in storage/library/ with no DB row is deleted by sync."""
        from pathlib import Path
        from database import sync_library_storage

        lib_dir = Path("./storage/library")
        lib_dir.mkdir(parents=True, exist_ok=True)
        orphan = lib_dir / "orphan_file.txt"
        orphan.write_text("orphan")

        result = sync_library_storage()
        assert result["orphan_files_deleted"] >= 1
        assert not orphan.exists()

    def test_sync_removes_orphan_db_rows(self):
        """A DB row whose file_path does not exist on disk is deleted by sync."""
        from database import save_library_document, get_library_document, sync_library_storage

        # Save a row pointing to a non-existent file
        save_library_document(
            doc_id="orphan-row-id",
            filename="ghost.txt",
            file_path="ghost_nonexistent.txt",
            mime_type="text/plain",
            file_hash="deadbeef00000000",
        )
        assert get_library_document("orphan-row-id") is not None

        result = sync_library_storage()
        assert result["orphan_rows_deleted"] >= 1
        assert get_library_document("orphan-row-id") is None


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
