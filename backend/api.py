# FastAPI Endpoints
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Query, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, StreamingResponse, HTMLResponse, FileResponse
from typing import List, Optional
import json
from pathlib import Path
from datetime import datetime
import asyncio
import sys
import os
import time
import uuid

# Windows Proactor Event Loop Policy Fix for Playwright subprocesses
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

from models import (
    CVGenerationRequest, CVGenerationResponse, UserSettings,
    CVData, UploadDocument, UserProfile, ProfileCompleteness,
    CoreProfileData, CareerGoalsAndPreferences,
    ChatRequest, ChatResponse, SuggestedChange,
    JobDescriptionParseResponse, DocumentListResponse, DocumentUploadError,
    InterrogatorQuestion, UserAnswer, ResumeGenerationRequest,
    CVHistoryListItem, CVHistoryDetail,
    AgentStatusEvent, APIErrorDetail,
    LibraryDocumentMetadata, LibraryListResponse,
    BridgeRequest,
    DossierCheckRequest, DossierCheckResponse,
    ApplicationCreate, ApplicationUpdate, ApplicationResponse,
    EmailRecord,
)
from pdf_generator import TypstPDFGenerator
from services import CVGenerationService, sse_manager
from database_setup import init_database
from config import settings
import logging

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifecycle: initialise resources before accepting requests."""
    # ── Startup ──────────────────────────────────────────────────────────
    init_database()
    # Initialize the jobs database (storage/jobs.db — separate from cv_generator.db)
    from jobs_database import init_jobs_db
    init_jobs_db()
    # Ensure the library upload directory exists
    Path(settings.storage_path, "library").mkdir(parents=True, exist_ok=True)
    # Garbage-collect orphan library files / DB rows
    from database import sync_library_storage
    sync_library_storage()
    logger.info("Database schema initialised (lifespan startup)")

    # ── APScheduler: daily scraper job ────────────────────────────────────
    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.cron import CronTrigger

    scheduler = AsyncIOScheduler()

    def _scheduled_scraper_run():
        """Run the JobRoom scraper (blocking I/O — APScheduler runs this in a thread)."""
        try:
            from scrapers.jobroom_scraper import run as scraper_run
            scraper_run(query="", max_scrolls=50)
        except Exception:
            logger.exception("Scheduled scraper run failed")

    scheduler.add_job(
        _scheduled_scraper_run,
        trigger=CronTrigger(hour=12, minute=0),
        id="daily_scraper",
        name="Daily JobRoom Scraper",
        replace_existing=True,
    )
    scheduler.start()
    logger.info("APScheduler started — daily scraper job scheduled at 12:00")

    yield

    # ── Shutdown ──────────────────────────────────────────────────────────
    scheduler.shutdown(wait=False)
    logger.info("APScheduler shut down")


# Initialize FastAPI app
app = FastAPI(
    title="AI-Native CV Generator",
    description="Penta-Agents CV Generation System",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For development only
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global services
cv_service = CVGenerationService()

# Initialize service if settings are available
try:
    # Check for either OpenRouter key OR Antigravity provider
    has_openrouter = hasattr(settings, 'openrouter_api_key') and settings.openrouter_api_key
    is_antigravity = hasattr(settings, 'provider') and settings.provider == "antigravity"
    
    if has_openrouter or is_antigravity:
        # Pass the configured model (or None to let agents.py decide based on provider)
        cv_service.initialize(
            api_key=settings.antigravity_api_key if is_antigravity else settings.openrouter_api_key, 
            model=settings.model
        )
        logger.info("Service initialized from settings (Provider: %s)", getattr(settings, 'provider', 'openrouter'))
    else:
        logger.warning("Service not initialized: No valid API key or provider configuration found.")
except Exception as e:
    logger.exception("Failed to initialize service from settings: %s", e)

# Mount static files for uploads (photos, etc.)
os.makedirs("storage/uploads/photos", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="storage/uploads"), name="uploads")

@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "status": "running",
        "version": "1.0.0",
        "description": "AI-Native CV Generator API"
    }


# ===== User Profile Endpoints =====

PROFILE_PATH = Path(settings.storage_path) / "profile.json"


def _calculate_completeness(profile: UserProfile) -> ProfileCompleteness:
    """Calculate profile completeness score and next actions"""
    filled = 0
    total = 0
    next_actions = []
    
    # Check personal info fields
    personal_fields = [
        ("first_name", "Ajoutez votre prénom"),
        ("last_name", "Ajoutez votre nom"),
        ("email", "Ajoutez votre email"),
        ("phone", "Ajoutez votre numéro de téléphone"),
        ("address", "Ajoutez votre adresse"),
        ("linkedin_url", "Ajoutez votre profil LinkedIn"),
    ]
    
    for field, action in personal_fields:
        total += 1
        if getattr(profile.personal_info, field):
            filled += 1
        else:
            next_actions.append(action)
    
    # Check education
    total += 1
    if profile.education:
        filled += 1
    else:
        next_actions.append("Ajoutez au moins une formation pour enrichir votre profil")
    
    # Check experiences
    total += 1
    if profile.experiences:
        filled += 1
        # Bonus for multiple experiences
        if len(profile.experiences) >= 2:
            filled += 1
        total += 1
    else:
        next_actions.append("Ajoutez une expérience professionnelle pour augmenter la précision du CV")
    
    # Check languages
    total += 1
    if profile.languages:
        filled += 1
    else:
        next_actions.append("Ajoutez vos compétences linguistiques")
    
    # Check skills
    total += 1
    if profile.skills:
        filled += 1
        if len(profile.skills) >= 5:
            filled += 1
        total += 1
    else:
        next_actions.append("Ajoutez des compétences techniques (tags)")
    
    # Check projects (optional but valuable)
    total += 1
    if profile.projects:
        filled += 1
    
    # Check career goals (Career Compass)
    total += 1
    if profile.career_goals and profile.career_goals.target_roles:
        filled += 1
    else:
        next_actions.append("Définissez vos postes cibles dans Career Compass")
    
    # Calculate score
    score = int((filled / total) * 100) if total > 0 else 0
    
    return ProfileCompleteness(
        score=score,
        filled_fields=filled,
        total_fields=total,
        next_actions=next_actions[:5]  # Limit to top 5 suggestions
    )


def _migrate_profile_data(data: dict) -> dict:
    """One-shot migration: fix legacy field names before Pydantic validation.

    Currently handles:
    - ``personal_info.photo_url`` → ``personal_info.photo_path``
      (photo_url was written by old versions of /profile/photo before we
       standardised on photo_path; with extra='forbid' it now causes a 422).

    Add future migrations here as new breaking field renames occur.
    Returns a (possibly modified) copy of data.
    """
    data = dict(data)  # shallow copy to avoid mutating the caller's dict
    pi = data.get("personal_info")
    if isinstance(pi, dict):
        pi = dict(pi)  # copy
        if "photo_url" in pi:
            # Migrate: use photo_url only if photo_path is empty/missing
            if not pi.get("photo_path"):
                pi["photo_path"] = pi.pop("photo_url")
                logger.info("[migrate] personal_info.photo_url → photo_path")
            else:
                pi.pop("photo_url")
                logger.info("[migrate] personal_info.photo_url removed (photo_path already set)")
        data["personal_info"] = pi
    return data


@app.get("/profile", response_model=UserProfile)
async def get_profile():
    """Load user profile from storage, create empty if not exists"""
    if not PROFILE_PATH.exists():
        # Create empty profile
        empty_profile = UserProfile()
        PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PROFILE_PATH.write_text(
            empty_profile.model_dump_json(indent=2, ensure_ascii=False),
            encoding='utf-8'
        )
        return empty_profile
    
    try:
        profile_data = json.loads(PROFILE_PATH.read_text(encoding='utf-8'))
        profile_data = _migrate_profile_data(profile_data)
        profile = UserProfile(**profile_data)
        # Persist migrated data so the legacy field is cleaned up on disk
        PROFILE_PATH.write_text(
            profile.model_dump_json(indent=2, ensure_ascii=False),
            encoding='utf-8'
        )
        return profile
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error loading profile: {str(e)}")



@app.put("/profile", response_model=UserProfile)
async def update_profile(profile: UserProfile):
    """Validate and save user profile (full replace).

    Expects a complete UserProfile payload composed of both domain slices:
    - CoreProfileData  (personal_info, education, experiences, languages, skills, projects, hobbies)
    - CareerGoalsAndPreferences  (career_goals, preferences)

    Any unknown field or type mismatch is rejected with **422 Unprocessable Entity**
    by FastAPI / Pydantic before this handler executes.
    """
    try:
        logger.debug("PUT /profile - PersonalInfo received: %s", profile.personal_info.model_dump())
        PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PROFILE_PATH.write_text(
            profile.model_dump_json(indent=2, ensure_ascii=False),
            encoding='utf-8'
        )
        logger.info("Profile saved to %s", PROFILE_PATH)
        return profile
    except Exception as e:
        logger.exception("Error saving profile: %s", e)
        raise HTTPException(status_code=500, detail=f"Error saving profile: {str(e)}")


def _deep_merge(base: dict, patch: dict) -> dict:
    """Recursively merge patch into base. Lists and scalars are replaced, dicts are merged."""
    merged = base.copy()
    for key, value in patch.items():
        if key in merged and isinstance(merged[key], dict) and isinstance(value, dict):
            merged[key] = _deep_merge(merged[key], value)
        else:
            merged[key] = value
    return merged


@app.patch("/profile", response_model=UserProfile)
async def patch_profile(updates: dict):
    """Partial update: deep-merge incoming fields into existing profile.
    
    Example: PATCH /profile with {"preferences": {"salary": {"target": 120000}}}
    will update ONLY salary.target without touching other profile fields.
    """
    try:
        # Load existing profile (with migration pass)
        existing = {}
        if PROFILE_PATH.exists():
            existing = _migrate_profile_data(
                json.loads(PROFILE_PATH.read_text(encoding='utf-8'))
            )
        
        logger.debug("PATCH /profile - Updates received: %s", json.dumps(updates, ensure_ascii=False)[:500])
        
        # Deep merge
        merged = _deep_merge(existing, updates)
        
        # Validate through Pydantic
        profile = UserProfile(**merged)
        
        logger.debug("Merged PersonalInfo: %s", profile.personal_info.model_dump())
        
        # Save
        PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PROFILE_PATH.write_text(
            profile.model_dump_json(indent=2, ensure_ascii=False),
            encoding='utf-8'
        )
        logger.info("Profile patched and saved to %s", PROFILE_PATH)
        return profile
    except Exception as e:
        logger.exception("Error patching profile: %s", e)
        raise HTTPException(status_code=500, detail=f"Error patching profile: {str(e)}")


@app.patch("/profile/compass", response_model=UserProfile)
async def patch_profile_compass(compass: CareerGoalsAndPreferences):
    """Atomic update of the Career Compass slice (career_goals + preferences).

    The frontend CompassSlice sends only its own domain data.  This route
    validates the payload against the ``CareerGoalsAndPreferences`` contract
    and deep-merges it into the persisted profile, leaving all CoreProfileData
    fields (experiences, education, skills, …) completely untouched.

    Rejected with **422** if:
    - ``career_goals`` or ``preferences`` is missing or malformed.
    - ``preferences`` contains ``target_cantons`` (use ``target_locations`` instead).
    """
    try:
        # Load existing profile
        existing: dict = {}
        if PROFILE_PATH.exists():
            existing = json.loads(PROFILE_PATH.read_text(encoding='utf-8'))

        compass_patch = compass.model_dump()
        logger.debug("PATCH /profile/compass - Compass payload: %s", json.dumps(compass_patch, ensure_ascii=False)[:500])

        # Merge only the compass keys into the saved profile
        merged = _deep_merge(existing, compass_patch)

        # Re-validate the full profile through Pydantic
        profile = UserProfile(**merged)

        PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PROFILE_PATH.write_text(
            profile.model_dump_json(indent=2, ensure_ascii=False),
            encoding='utf-8'
        )
        logger.info("[compass] Profile compass slice saved to %s", PROFILE_PATH)
        return profile
    except Exception as e:
        logger.exception("Error patching compass slice: %s", e)
        raise HTTPException(status_code=500, detail=f"Error patching compass: {str(e)}")


@app.post("/profile/factory-reset")
async def factory_reset():
    """Wipe all user data (Factory Reset)."""
    from database import wipe_user_data
    
    try:
        wipe_user_data()
        
        # Purge FAISS index if initialized
        if cv_service:
            try:
                cv_service.purge_vector_store()
            except Exception as e:
                logger.warning("Could not purge vector store in service: %s", e)
                
        return {"status": "success", "message": "Toutes les données utilisateur ont été effacées."}
    except Exception as e:
        logger.exception("Error during factory reset: %s", e)
        raise HTTPException(status_code=500, detail=f"Erreur lors de la réinitialisation: {str(e)}")


PHOTO_UPLOAD_DIR = Path("storage/uploads/photos")


@app.post("/profile/photo")
async def upload_profile_photo(file: UploadFile = File(...)):
    """Upload a profile photo. Saves to storage/uploads/photos/ and returns the path."""
    # Validate file type
    allowed_extensions = {'.jpg', '.jpeg', '.png', '.webp'}
    file_ext = Path(file.filename).suffix.lower() if file.filename else ''
    
    if file_ext not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image format: {file_ext}. Allowed: {', '.join(allowed_extensions)}"
        )
    
    try:
        PHOTO_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        
        # Save with a timestamp for cache busting
        timestamp = int(time.time())
        photo_filename = f"profile_photo_{timestamp}{file_ext}"
        photo_path = PHOTO_UPLOAD_DIR / photo_filename
        
        # Delete old profile photos
        for old_file in PHOTO_UPLOAD_DIR.glob("profile_photo_*"):
            old_file.unlink(missing_ok=True)
        
        content = await file.read()
        photo_path.write_bytes(content)
        
        # Return URL-relative path (without storage/uploads prefix)
        # The frontend accesses it via http://localhost:8000/uploads/photos/profile_photo_xxx.png
        url_path = f"photos/{photo_filename}"
        
        if PROFILE_PATH.exists():
            profile_data = json.loads(PROFILE_PATH.read_text(encoding='utf-8'))
            if "personal_info" not in profile_data:
                profile_data["personal_info"] = {}
            profile_data["personal_info"]["photo_path"] = url_path
            
            profile = UserProfile(**profile_data)
            PROFILE_PATH.write_text(
                profile.model_dump_json(indent=2, ensure_ascii=False),
                encoding='utf-8'
            )
        
        return {"photo_path": url_path, "filename": photo_filename}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error uploading photo: {str(e)}")


# ===== Document Library Endpoints =====

LIBRARY_UPLOAD_DIR = Path(settings.storage_path) / "library"

LIBRARY_ALLOWED_EXTENSIONS: dict[str, str] = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".txt": "text/plain",
}


@app.post("/profile/library")
async def upload_library_document(file: UploadFile = File(...)):
    """Upload a document to the persistent Document Library.

    Validates file extension (PDF, PNG, JPEG, TXT only) and size (MAX_FILE_SIZE_BYTES).
    Computes an MD5 hash in-memory for deduplication:
    - If the hash already exists in the DB, returns the existing document (HTTP 200, idempotent).
    - Otherwise stores the physical file as ``<md5>.<ext>`` in ``storage/library/``.
    """
    import hashlib
    from database import save_library_document, find_library_document_by_hash

    # Validate extension
    file_ext = Path(file.filename or "").suffix.lower()
    if file_ext not in LIBRARY_ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Type de fichier non autorisé : '{file_ext}'. "
                f"Formats acceptés : {', '.join(LIBRARY_ALLOWED_EXTENSIONS.keys())}"
            ),
        )

    # Read and validate size
    content = await file.read()
    if len(content) > settings.MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Le fichier '{file.filename}' dépasse la limite de "
                f"{settings.MAX_FILE_SIZE_MB} Mo "
                f"({len(content) / 1024 / 1024:.2f} Mo reçus)."
            ),
        )

    # ── MD5 deduplication ────────────────────────────────────────────────
    md5_hex = hashlib.md5(content).hexdigest()
    existing = find_library_document_by_hash(md5_hex)
    if existing:
        # Idempotent: return the already-stored document
        return {
            "id": existing["id"],
            "filename": existing["filename"],
            "mime_type": existing["mime_type"],
            "uploaded_at": existing["uploaded_at"] or "",
            "duplicate": True,
        }

    # ── Write file with MD5-based name ───────────────────────────────────
    doc_id = str(uuid.uuid4())
    safe_filename = f"{md5_hex}{file_ext}"
    file_path = LIBRARY_UPLOAD_DIR / safe_filename
    LIBRARY_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    file_path.write_bytes(content)

    mime_type = LIBRARY_ALLOWED_EXTENSIONS[file_ext]

    # Persist metadata
    save_library_document(
        doc_id=doc_id,
        filename=file.filename or safe_filename,
        file_path=safe_filename,  # relative to LIBRARY_UPLOAD_DIR
        mime_type=mime_type,
        file_hash=md5_hex,
    )

    return {
        "id": doc_id,
        "filename": file.filename,
        "mime_type": mime_type,
        "uploaded_at": datetime.now().isoformat(),
        "duplicate": False,
    }


@app.get("/profile/library", response_model=LibraryListResponse)
async def list_library_documents_endpoint():
    """List all documents in the persistent Document Library."""
    from database import list_library_documents

    rows = list_library_documents()
    docs = [
        LibraryDocumentMetadata(
            id=r["id"],
            filename=r["filename"],
            mime_type=r["mime_type"],
            uploaded_at=r["uploaded_at"] or "",
        )
        for r in rows
    ]
    return LibraryListResponse(documents=docs, count=len(docs))


@app.delete("/profile/library/{doc_id}")
async def delete_library_document_endpoint(doc_id: str):
    """Delete a document from the Library (file + SQLite row)."""
    from database import get_library_document, delete_library_document

    doc = get_library_document(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Delete physical file
    physical = LIBRARY_UPLOAD_DIR / doc["file_path"]
    if physical.exists():
        physical.unlink()

    delete_library_document(doc_id)
    return {"status": "deleted", "id": doc_id}


@app.get("/profile/library/{doc_id}/download")
async def download_library_document(doc_id: str):
    """Download a document from the Library."""
    from database import get_library_document

    doc = get_library_document(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    physical = LIBRARY_UPLOAD_DIR / doc["file_path"]
    if not physical.exists():
        raise HTTPException(status_code=404, detail="Physical file not found")

    return FileResponse(
        path=str(physical),
        media_type=doc["mime_type"],
        filename=doc["filename"],
    )


# ===== Library → RAG Bridge =====


@app.post("/documents/bridge")
async def bridge_library_to_rag(payload: BridgeRequest):
    """Bridge documents from the persistent Library into the ephemeral FAISS index.

    Accepts a list of library document IDs.  For each ID the physical file is
    resolved from ``storage/library/`` and ingested into the vector store
    directly — no copy to ``imports/`` is made.

    Enforces the ``MAX_DOCUMENTS_PER_SESSION`` quota: if the current FAISS
    document count plus the number of requested IDs exceeds the limit, the
    request is rejected with HTTP 409.
    """
    from database import get_library_document

    if not cv_service.embedding_generator:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first.",
        )

    if not payload.document_ids:
        raise HTTPException(status_code=400, detail="No document IDs provided.")

    # ── Quota guard ──────────────────────────────────────────────────────
    current_count = len(cv_service.get_all_documents())
    requested = len(payload.document_ids)
    if current_count + requested > settings.MAX_DOCUMENTS_PER_SESSION:
        error = DocumentUploadError(
            code="DOCUMENT_LIMIT_EXCEEDED",
            message=(
                f"Quota dépassé : {current_count} document(s) déjà indexé(s), "
                f"{requested} demandé(s), limite = {settings.MAX_DOCUMENTS_PER_SESSION}."
            ),
            limit=settings.MAX_DOCUMENTS_PER_SESSION,
            current=current_count,
        )
        raise HTTPException(status_code=409, detail=error.model_dump())

    # ── Resolve & ingest ─────────────────────────────────────────────────
    ingested = []
    for doc_id in payload.document_ids:
        doc = get_library_document(doc_id)
        if not doc:
            raise HTTPException(
                status_code=404,
                detail=f"Library document '{doc_id}' not found.",
            )
        abs_path = LIBRARY_UPLOAD_DIR / doc["file_path"]
        if not abs_path.exists():
            raise HTTPException(
                status_code=404,
                detail=f"Physical file for '{doc['filename']}' not found on disk.",
            )
        document = cv_service.ingest_document(abs_path)
        ingested.append({
            "id": document.id,
            "library_id": doc_id,
            "filename": document.filename,
        })

    return {
        "status": "success",
        "ingested": ingested,
        "total_documents": len(cv_service.get_all_documents()),
    }


@app.get("/profile/completeness", response_model=ProfileCompleteness)
async def get_profile_completeness():
    """Calculate profile completeness score and suggest next actions"""
    if not PROFILE_PATH.exists():
        empty_profile = UserProfile()
        return _calculate_completeness(empty_profile)
    
    try:
        profile_data = json.loads(PROFILE_PATH.read_text(encoding='utf-8'))
        profile = UserProfile(**profile_data)
        return _calculate_completeness(profile)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error calculating completeness: {str(e)}")


@app.post("/profile/parse-cv", response_model=UserProfile)
async def parse_cv_to_profile(file: UploadFile = File(...)):
    """
    Parse an uploaded CV file and auto-fill the user profile.
    Accepts PDF, TXT, MD files. Overwrites existing profile data.
    """
    # Validate file type
    allowed_extensions = {'.pdf', '.txt', '.md'}
    file_ext = Path(file.filename).suffix.lower()
    
    if file_ext not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: {file_ext}. Allowed: {', '.join(allowed_extensions)}"
        )
    
    # Check if service is initialized
    if not cv_service.agents:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first."
        )
    
    try:
        # Save uploaded file temporarily
        imports_path = Path(settings.imports_path)
        imports_path.mkdir(parents=True, exist_ok=True)
        temp_path = imports_path / f"_temp_cv_parse{file_ext}"
        
        content = await file.read()
        temp_path.write_bytes(content)
        
        # Extract text based on file type
        cv_text = ""
        if file_ext == '.pdf':
            import pypdf
            try:
                reader = pypdf.PdfReader(str(temp_path))
                for page in reader.pages:
                    extracted = page.extract_text()
                    if extracted:
                        cv_text += extracted + "\n"
            except Exception as e:
                raise HTTPException(status_code=400, detail=f"Error reading PDF: {str(e)}")
        else:
            # TXT or MD
            cv_text = temp_path.read_text(encoding='utf-8')
        
        # Clean up temp file
        temp_path.unlink(missing_ok=True)
        
        if not cv_text.strip():
            raise HTTPException(status_code=400, detail="Could not extract text from file")
        
        # Parse CV using CVParserAgent
        from agents import CVParserAgent
        
        # Read settings from .env file
        env_path = Path("g:/fun/ProjectPostulationAuto/backend/.env")
        env_settings = {}
        if env_path.exists():
            for line in env_path.read_text().split('\n'):
                if '=' in line and not line.startswith('#'):
                    key, value = line.split('=', 1)
                    env_settings[key.strip()] = value.strip()
        
        api_key = env_settings.get("OPENROUTER_API_KEY", "")
        model = env_settings.get("MODEL", "anthropic/claude-3.5-sonnet")
        
        if not api_key:
            raise HTTPException(status_code=400, detail="OpenRouter API key not configured")
        
        parser = CVParserAgent(api_key=api_key, model=model)
        
        parsed_profile = await parser.parse_cv_to_profile(cv_text)
        
        # Convert to UserProfile and save (overwrite)
        profile = UserProfile(**parsed_profile)
        PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PROFILE_PATH.write_text(
            profile.model_dump_json(indent=2, ensure_ascii=False),
            encoding='utf-8'
        )
        
        return profile
        
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error parsing CV: %s", e)
        raise HTTPException(status_code=500, detail=f"Error parsing CV: {str(e)}")


@app.post("/profile/interview/chat", response_model=ChatResponse)
async def chat_interview(request: ChatRequest):
    """
    Chat with the Profile Architect Agent to discover and classify profile data.
    Returns suggested changes for frontend validation — no auto-save.
    """
    if not cv_service.agents:
         raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first."
        )
    
    try:
        response = await cv_service.chat_with_interviewer(
            message=request.message,
            history=request.history,
            current_profile=request.current_profile
        )
        
        return ChatResponse(
            response=response.response,
            suggested_changes=[
                SuggestedChange(type=sc["type"], data=sc["data"], emoji=sc.get("emoji"), action=sc.get("action", "upsert"))
                for sc in response.suggested_changes
            ]
        )
    except Exception as e:
        logger.exception("Error in chat endpoint: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/settings")
async def get_settings():
    """Get user settings"""
    return UserSettings(
        provider=settings.provider,
        openrouter_api_key=settings.openrouter_api_key,
        antigravity_api_key=settings.antigravity_api_key,
        model=settings.model,
        cache_enabled=settings.cache_enabled
    )

from dotenv import set_key

@app.post("/settings")
async def update_settings(
    provider: Optional[str] = Form(None),
    openrouter_api_key: Optional[str] = Form(None),
    antigravity_api_key: Optional[str] = Form(None),
    model: Optional[str] = Form(None)
):
    """Update user settings"""
    new_provider = provider if provider is not None else settings.provider
    new_model = model if model is not None else settings.model
    if new_provider == "antigravity":
        if new_model not in ["g-3-flash", "g-3-pro-high"]:
            raise HTTPException(status_code=400, detail="Model non autorisé pour antigravity")
            
    env_path = ".env"
    
    if provider is not None:
        set_key(env_path, "PROVIDER", provider)
        settings.provider = provider
    if openrouter_api_key is not None:
        set_key(env_path, "OPENROUTER_API_KEY", openrouter_api_key)
        settings.openrouter_api_key = openrouter_api_key
    if antigravity_api_key is not None:
        set_key(env_path, "ANTIGRAVITY_API_KEY", antigravity_api_key)
        settings.antigravity_api_key = antigravity_api_key
    if model is not None:
        set_key(env_path, "MODEL", model)
        settings.model = model
        
    is_antigravity = settings.provider == "antigravity"
    has_openrouter = bool(settings.openrouter_api_key)
    
    if has_openrouter or is_antigravity:
        api_key = settings.antigravity_api_key if is_antigravity else settings.openrouter_api_key
        cv_service.initialize(api_key, settings.model)
        
    return {"status": "updated", "settings": UserSettings(
        provider=settings.provider,
        openrouter_api_key=settings.openrouter_api_key,
        antigravity_api_key=settings.antigravity_api_key,
        model=settings.model,
        cache_enabled=settings.cache_enabled
    )}

@app.post("/documents")
async def upload_documents(files: List[UploadFile] = File(...)):
    """Upload and index documents into the ephemeral FAISS index.

    Security guards (Context Window Overflow prevention):
    - **413 Request Entity Too Large** — if any individual file exceeds
      ``MAX_FILE_SIZE_BYTES`` (currently {MAX_FILE_SIZE_MB} MB). The file
      content is checked *before* it is written to disk.
    - **409 Conflict** — if the current number of indexed documents already
      equals ``MAX_DOCUMENTS_PER_SESSION`` before processing the batch.
      This prevents unbounded context injection into the LLM.
    """
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")

    if not cv_service.embedding_generator:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first."
        )

    # ── Guard 1 : per-file size limit ────────────────────────────────────────
    # We read each file's bytes *before* touching the disk or the index so that
    # an oversized file is rejected early without side-effects.
    file_contents: list[tuple[UploadFile, bytes]] = []
    for file in files:
        content = await file.read()
        if len(content) > settings.MAX_FILE_SIZE_BYTES:
            error = DocumentUploadError(
                code="FILE_TOO_LARGE",
                message=(
                    f"Le fichier '{file.filename}' dépasse la limite autorisée de "
                    f"{settings.MAX_FILE_SIZE_MB} MB "
                    f"({len(content) / 1024 / 1024:.2f} MB reçus). "
                    "Réduisez la taille du document et réessayez."
                ),
                filename=file.filename,
                limit=settings.MAX_FILE_SIZE_BYTES,
                current=len(content),
            )
            raise HTTPException(status_code=413, detail=error.model_dump())
        file_contents.append((file, content))

    # ── Guard 2 : session document-count quota ────────────────────────────────
    # Check the quota *after* validating sizes so that all files in the batch
    # have already been validated.  We count what is already indexed.
    current_count = len(cv_service.get_all_documents())
    if current_count >= settings.MAX_DOCUMENTS_PER_SESSION:
        error = DocumentUploadError(
            code="DOCUMENT_LIMIT_EXCEEDED",
            message=(
                f"Vous avez atteint la limite de {settings.MAX_DOCUMENTS_PER_SESSION} "
                "documents simultanés dans l'index. "
                "Supprimez un ou plusieurs documents existants avant d'en ajouter de nouveaux."
            ),
            limit=settings.MAX_DOCUMENTS_PER_SESSION,
            current=current_count,
        )
        raise HTTPException(status_code=409, detail=error.model_dump())

    # ── Ingest ────────────────────────────────────────────────────────────────
    uploaded_docs = []
    imports_path = Path(settings.imports_path)
    imports_path.mkdir(parents=True, exist_ok=True)

    for file, content in file_contents:
        try:
            file_path = imports_path / file.filename
            file_path.write_bytes(content)

            document = cv_service.ingest_document(file_path)
            uploaded_docs.append({
                "id": document.id,
                "filename": document.filename,
                "size": len(content),
            })
        except Exception as e:
            logger.error("Error uploading %s: %s", file.filename, e)
            raise HTTPException(
                status_code=500,
                detail=f"Error processing {file.filename}: {str(e)}"
            )

    return {
        "status": "success",
        "uploaded": uploaded_docs,
        "total_documents": len(cv_service.get_all_documents()),
    }

@app.get("/documents", response_model=DocumentListResponse)
async def get_documents():
    """List all documents currently indexed in the vector store.

    Returns only filenames (not content) — the vector store is ephemeral and
    will be purged at the start of the next CV generation run.
    """
    docs = cv_service.get_all_documents()
    filenames = [d.filename for d in docs]
    return DocumentListResponse(documents=filenames, count=len(filenames))


@app.delete("/documents/{document_id}")
async def delete_document(document_id: str):
    """Delete a specific document by ID"""
    success = cv_service.delete_document(document_id)
    
    if not success:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return {"status": "deleted", "document_id": document_id}


@app.delete("/documents")
async def delete_all_documents():
    """Delete all documents"""
    cv_service.clear_documents()
    return {"status": "cleared", "documents_count": 0}

@app.get("/generate-cv/stream/{client_id}")
async def stream_agent_status(client_id: str):
    """Open a Server-Sent Events connection.

    Yields AgentStatusEvent payloads as ``data: {json}\\n\\n`` frames.
    The connection stays open until the generation run completes
    (gatekeeper reaches a terminal state) or the client disconnects.
    """
    queue = sse_manager.subscribe(client_id)

    async def event_generator():
        try:
            while True:
                event: AgentStatusEvent = await asyncio.wait_for(
                    queue.get(), timeout=300.0,  # 5-min max idle
                )
                yield f"data: {event.model_dump_json()}\n\n"
                # Terminal states on the last agent end the stream
                if event.state in ("completed", "error") and event.agent == "gatekeeper":
                    break
        except asyncio.TimeoutError:
            yield 'data: {"agent":"gatekeeper","state":"error","message":"SSE timeout"}\n\n'
        finally:
            sse_manager.unsubscribe(client_id)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )

@app.post("/generate-cv", response_model=CVGenerationResponse)
async def generate_cv(request: CVGenerationRequest):
    """Generate CV using Penta-Agents (two-step if InterrogatorAgent fires).

    **Normal flow** (no missing info): returns ``{status: 'completed', cv_data, pdf_path, ...}``.

    **Suspended flow** (high-priority questions): returns
    ``{status: 'requires_input', session_id, questions}`` without generating the PDF.
    Client must call ``POST /generate-cv/resume`` with the session_id and answers to
    complete the pipeline.
    """
    if not cv_service.agents:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first."
        )

    try:
        response = await cv_service.generate_cv(
            job_posting=request.job_posting,
            user_context=request.user_context,
            client_id=request.client_id,
            library_document_ids=request.library_document_ids,
        )
        return response
    except Exception as e:
        logger.error("Error generating CV: %s", e, exc_info=True)
        error_msg = str(e)
        if "Connection error" in error_msg or "échoué après" in error_msg:
            raise HTTPException(
                status_code=503,
                detail=APIErrorDetail(
                    code="PROVIDER_CONNECTION_ERROR",
                    message="Le fournisseur d'IA est injoignable.",
                ).model_dump(),
            )
        raise HTTPException(
            status_code=500,
            detail=APIErrorDetail(
                code="INTERNAL_ERROR",
                message=f"Erreur interne lors de la génération du CV : {error_msg}",
            ).model_dump(),
        )


@app.post("/generate-cv/resume", response_model=CVGenerationResponse)
async def resume_cv(request: ResumeGenerationRequest):
    """Resume a suspended CV generation session.

    Call this endpoint after ``POST /generate-cv`` has returned
    ``{status: 'requires_input'}`` to provide user answers and complete
    the pipeline (Writer re-run + Gatekeeper + PDF generation).

    Body:
    ```json
    {
      "session_id": "<uuid from /generate-cv response>",
      "answers": [
        {"question_id": "q_0", "has_competence": true, "details": "3 years Kubernetes"},
        {"question_id": "q_1", "has_competence": false}
      ]
    }
    ```
    Returns the same ``{status: 'completed', cv_data, pdf_path, ...}`` shape as a
    direct completed ``/generate-cv`` response.
    """
    if not cv_service.agents:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first."
        )

    try:
        response = await cv_service.resume_cv_generation(
            session_id=request.session_id,
            answers=request.answers,
            client_id=request.client_id,
        )
        return response
    except ValueError as e:
        # Session not found / expired
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.exception("Error resuming CV generation: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/cv/{cv_id}")
async def get_cv(cv_id: str):
    """Get CV data by ID"""
    exports_path = Path(settings.exports_path)
    cv_files = list(exports_path.glob("*.json"))
    
    for cv_file in cv_files:
        if cv_id in cv_file.name:
            with open(cv_file, 'r', encoding='utf-8') as f:
                cv_data = json.load(f)
            return cv_data
    
    raise HTTPException(status_code=404, detail="CV not found")

@app.get("/cv/{cv_id}/pdf")
async def get_cv_pdf(cv_id: str):
    """Get PDF for CV"""
    exports_path = Path(settings.exports_path)
    pdf_files = list(exports_path.glob(f"*{cv_id}*.pdf"))
    
    if not pdf_files:
        raise HTTPException(status_code=404, detail="PDF not found")
    
    pdf_path = pdf_files[0]
    
    def iterfile():
        with open(pdf_path, "rb") as f:
            yield from f
    
    return StreamingResponse(
        iterfile(),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={pdf_path.name}"}
    )

@app.get("/cv/{cv_id}/text")
async def get_cv_text(cv_id: str):
    """Get text content of CV"""
    exports_path = Path(settings.exports_path)
    text_files = list(exports_path.glob(f"*{cv_id}*.txt"))
    
    if not text_files:
        raise HTTPException(status_code=404, detail="Text file not found")
    
    text_path = text_files[0]
    content = text_path.read_text(encoding='utf-8')
    
    return {
        "cv_id": cv_id,
        "content": content
    }

@app.get("/cv/{cv_id}/html", response_class=HTMLResponse)
async def get_cv_html(cv_id: str):
    """Get rendered HTML preview of CV using the template"""
    exports_path = Path(settings.exports_path)
    
    # Find the JSON file for this CV
    json_files = list(exports_path.glob(f"*{cv_id}*.json"))
    
    if not json_files:
        raise HTTPException(status_code=404, detail="CV data not found")
    
    json_path = json_files[0]
    
    try:
        with open(json_path, 'r', encoding='utf-8') as f:
            cv_json = json.load(f)
        
        # Convert JSON to CVData object
        cv_data = CVData(**cv_json)
        
        # Use the PDF generator to create HTML content from template
        pdf_generator = TypstPDFGenerator(str(settings.exports_path))
        html_content = pdf_generator._create_html_content_from_template(cv_data)
        
        return HTMLResponse(content=html_content, status_code=200)
        
    except Exception as e:
        logger.exception("Error rendering HTML: %s", e)
        raise HTTPException(status_code=500, detail=f"Error rendering HTML: {str(e)}")

@app.get("/logs")
async def get_logs():
    """Get agent execution logs"""
    return {
        "logs": cv_service.get_logs(),
        "total": len(cv_service.get_logs())
    }

@app.get("/stats")
async def get_stats():
    """Get system statistics"""
    docs = cv_service.get_all_documents()
    
    return {
        "documents_count": len(docs),
        "total_characters": sum(len(d.content) for d in docs),
        "service_initialized": cv_service.agents is not None,
        "storage_path": str(settings.storage_path)
    }

@app.post("/clear-documents")
async def clear_documents():
    """Clear all documents (for testing)"""
    cv_service.clear_documents()
    return {"status": "cleared", "documents_count": 0}

@app.get("/health")
async def health():
    """Detailed health check"""
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "storage": {
            "exists": Path(settings.storage_path).exists(),
            "size": sum(f.stat().st_size for f in Path(settings.storage_path).rglob('*') if f.is_file()) if Path(settings.storage_path).exists() else 0
        },
        "service": {
            "initialized": cv_service.agents is not None,
            "documents": len(cv_service.get_all_documents())
        }
    }

@app.get("/search-jobs")
async def search_jobs(
    keywords: str = Query(...),
    location: str = Query(...),
    recency_days: int = Query(...)
):
    """Search for jobs across multiple sources"""
    # Mock implementation - replace with real integration later
    import json
    results = [
        {
            "title": "Développeur Backend",
            "company": "TechCorp",
            "location": "Paris, France",
            "link": "#"
        },
        {
            "title": "Data Scientist",
            "company": "AI Labs",
            "location": "Remote",
            "link": "#"
        },
        {
            "title": "Chef de projet IT",
            "company": "Innovatech",
            "location": "Lyon, France",
            "link": "#"
        }
    ]
    return {"results": results, "count": len(results)}

@app.post("/analyze-pdf")
async def analyze_pdf(file: UploadFile = File(...)):
    """Analyze PDF for ATS compatibility"""
    # Read file content
    content = await file.read()
    # Simple mock analysis - replace with real implementation later
    score = 50 + hash(content) % 50  # Mock score between 50-99
    feedback_samples = [
        "Ce CV a un bon format mais ajoutez plus de résultats quantifiables.",
        "Vos compétences techniques sont bien présentées.",
        "Le manque d'expérience en leadership est notable.",
        "Cette expérience est très pertinente pour le poste visé.",
        "Les sections sont bien organisées mais l'objectif pourrait être plus clair."
    ]
    feedback = feedback_samples[score % len(feedback_samples)]
    return {"score": score, "feedback": feedback}


# ===== Utility Endpoints =====

@app.post("/utils/extract-pdf-text", response_model=JobDescriptionParseResponse)
async def extract_pdf_text(file: UploadFile = File(...)):
    """
    Utility: extract raw text from a job-offer PDF.

    This endpoint does NOT index or store the document — it simply reads
    the PDF pages with pypdf and returns the concatenated text content.
    The frontend can then display the text and pass it directly to the
    CV generation pipeline (POST /generate-cv).

    Accepted formats: .pdf only (plain-text files should be sent as-is).
    """
    # --- Validate extension ---
    file_ext = Path(file.filename or "").suffix.lower()
    if file_ext != ".pdf":
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{file_ext}'. Only .pdf is accepted by this utility."
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    warnings: list[str] = []

    try:
        import pypdf
        import io

        reader = pypdf.PdfReader(io.BytesIO(content))

        if reader.is_encrypted:
            raise HTTPException(
                status_code=422,
                detail="The PDF is password-protected and cannot be read."
            )

        extracted_pages: list[str] = []
        for i, page in enumerate(reader.pages):
            try:
                page_text = page.extract_text() or ""
                extracted_pages.append(page_text)
            except Exception as page_err:
                warnings.append(f"Page {i + 1} could not be read: {page_err}")

        text_content = "\n".join(extracted_pages).strip()

        if not text_content:
            raise HTTPException(
                status_code=422,
                detail="No text could be extracted from the PDF. It may be a scanned image-only document."
            )

        return JobDescriptionParseResponse(
            text_content=text_content,
            warnings=warnings if warnings else None
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error reading PDF: %s", e)
        raise HTTPException(status_code=500, detail=f"Error reading PDF: {str(e)}")


# ===== CV History Endpoints =====

import sqlite3 as _sqlite3


def _get_db_path() -> Path:
    return Path(settings.storage_path) / "cv_generator.db"


@app.get("/cv-history", response_model=List[CVHistoryListItem])
async def list_cv_history(limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)):
    """List all CV generation history entries, newest first.

    Returns lightweight metadata (id, job_title, company, generated_at, ats_score).
    Use GET /cv-history/{id} for the full snapshot.
    """
    db_path = _get_db_path()
    if not db_path.exists():
        return []

    try:
        conn = _sqlite3.connect(str(db_path))
        conn.row_factory = _sqlite3.Row
        rows = conn.execute(
            """
            SELECT id, job_title, company,
                   generated_at,
                   ats_score
            FROM cv_history
            ORDER BY generated_at DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        ).fetchall()
        conn.close()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

    items = []
    for row in rows:
        try:
            items.append(CVHistoryListItem(
                id=row["id"],
                job_title=row["job_title"] or "Poste inconnu",
                company=row["company"] or "Société inconnue",
                generated_at=row["generated_at"],
                ats_score=row["ats_score"],
            ))
        except Exception as e:
            logger.warning("[History] Skipping malformed row %s: %s", row['id'], e)
    return items


@app.get("/cv-history/{history_id}", response_model=CVHistoryDetail)
async def get_cv_history_detail(history_id: str):
    """Get the full snapshot for a single CV history entry.

    Returns all stored data: cv_data JSON, pdf_path, ATS score, gatekeeper_validation,
    and the original job description text.
    """
    db_path = _get_db_path()
    if not db_path.exists():
        raise HTTPException(status_code=404, detail="History not found")

    try:
        conn = _sqlite3.connect(str(db_path))
        conn.row_factory = _sqlite3.Row
        row = conn.execute(
            """
            SELECT id, job_title, company,
                   generated_at,
                   ats_score, job_description_text, cv_data, pdf_path, gatekeeper_validation
            FROM cv_history
            WHERE id = ?
            """,
            (history_id,),
        ).fetchone()
        conn.close()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

    if not row:
        raise HTTPException(status_code=404, detail=f"CV history entry '{history_id}' not found")

    try:
        cv_data_dict = json.loads(row["cv_data"]) if row["cv_data"] else {}
        gatekeeper_dict = json.loads(row["gatekeeper_validation"]) if row["gatekeeper_validation"] else {}
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Corrupted snapshot data: {e}")

    return CVHistoryDetail(
        id=row["id"],
        job_title=row["job_title"] or "Poste inconnu",
        company=row["company"] or "Société inconnue",
        generated_at=row["generated_at"],
        ats_score=row["ats_score"],
        job_description_text=row["job_description_text"] or "",
        cv_data=cv_data_dict,
        pdf_path=row["pdf_path"] or "",
        gatekeeper_validation=gatekeeper_dict,
    )


@app.delete("/cv-history/{history_id}")
async def delete_cv_history(history_id: str):
    """Delete a CV history entry AND its associated physical PDF/TXT/JSON files.

    Cascade deletion order:
    1. Fetch ``pdf_path`` from the database to locate associated files.
    2. Delete the database record.
    3. Delete physical files (PDF + sibling .txt and .json with the same stem).
    Any file that cannot be found is silently skipped (idempotent).
    """
    db_path = _get_db_path()
    if not db_path.exists():
        raise HTTPException(status_code=404, detail="History not found")

    try:
        conn = _sqlite3.connect(str(db_path))
        conn.row_factory = _sqlite3.Row
        row = conn.execute(
            "SELECT id, pdf_path FROM cv_history WHERE id = ?", (history_id,)
        ).fetchone()

        if not row:
            conn.close()
            raise HTTPException(status_code=404, detail=f"CV history entry '{history_id}' not found")

        pdf_path_str = row["pdf_path"] or ""

        conn.execute("DELETE FROM cv_history WHERE id = ?", (history_id,))
        conn.commit()
        conn.close()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

    # ── Cascade: delete physical files ──────────────────────────────────────
    deleted_files: list[str] = []
    if pdf_path_str:
        pdf_path = Path(pdf_path_str)
        # Delete PDF and any sibling exports with the same stem
        siblings = [pdf_path]
        for ext in [".txt", ".json"]:
            siblings.append(pdf_path.with_suffix(ext))

        for fpath in siblings:
            if fpath.exists():
                try:
                    fpath.unlink()
                    deleted_files.append(str(fpath))
                    logger.info("[History] Deleted physical file: %s", fpath)
                except Exception as e:
                    logger.warning("[History] Could not delete %s: %s", fpath, e)

    return {
        "status": "deleted",
        "id": history_id,
        "deleted_files": deleted_files,
    }


# ===== Dossier Checker Endpoint =====


@app.post("/dossier-check", response_model=DossierCheckResponse, tags=["Dossier Checker"])
async def dossier_check(request: DossierCheckRequest):
    """Analyse a complete application dossier (CV + cover letter + supporting docs) against a job posting.

    Steps:
    1. Receive CV text, optional cover letter text, and library document IDs.
    2. Resolve library document IDs to physical files and extract their text.
    3. Assemble an XML-tagged dossier string.
    4. Call ``DossierCheckerAgent.analyze()`` and return the structured result.
    """
    from agents import DossierCheckerAgent
    from database import get_library_document
    import pypdf

    # ── Guard: service must be initialised ──────────────────────────────
    if not cv_service.agents:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first.",
        )

    # ── Build dossier content with XML tags ─────────────────────────────
    parts: list[str] = []

    parts.append(f"<cv>\n{request.cv_text}\n</cv>")

    if request.cover_letter_text:
        parts.append(f"<lettre_motivation>\n{request.cover_letter_text}\n</lettre_motivation>")

    # ── Resolve library documents ───────────────────────────────────────
    for doc_id in request.library_document_ids:
        doc = get_library_document(doc_id)
        if not doc:
            logger.warning("[dossier-check] Library document '%s' not found, skipping.", doc_id)
            continue

        physical = LIBRARY_UPLOAD_DIR / doc["file_path"]
        if not physical.exists():
            logger.warning("[dossier-check] Physical file for '%s' missing, skipping.", doc["filename"])
            continue

        # Extract text based on mime type
        doc_text = ""
        try:
            if doc["mime_type"] == "application/pdf":
                reader = pypdf.PdfReader(str(physical))
                for page in reader.pages:
                    extracted = page.extract_text()
                    if extracted:
                        doc_text += extracted + "\n"
            elif doc["mime_type"] == "text/plain":
                doc_text = physical.read_text(encoding="utf-8")
            else:
                logger.info("[dossier-check] Unsupported mime type '%s' for '%s', skipping text extraction.", doc["mime_type"], doc["filename"])
                continue
        except Exception as e:
            logger.error("[dossier-check] Error extracting text from '%s': %s", doc["filename"], e)
            continue

        if doc_text.strip():
            safe_name = doc["filename"].replace('"', "&quot;")
            parts.append(
                f'<document_annexe nom="{safe_name}">\n{doc_text.strip()}\n</document_annexe>'
            )

    dossier_content = "\n\n".join(parts)

    # ── Call the DossierCheckerAgent ────────────────────────────────────
    try:
        is_antigravity = settings.provider == "antigravity"
        api_key = settings.antigravity_api_key if is_antigravity else settings.openrouter_api_key
        agent = DossierCheckerAgent(api_key=api_key, model=settings.model)

        result = await agent.analyze(
            job_posting=request.job_posting,
            dossier_content=dossier_content,
        )
        return result
    except Exception as e:
        logger.exception("[dossier-check] Agent error: %s", e)
        raise HTTPException(status_code=500, detail=f"Dossier check failed: {e}")


# ===== Application Tracker Endpoints =====

@app.post("/applications", response_model=ApplicationResponse, status_code=201, tags=["Application Tracker"])
async def create_new_application(app_data: ApplicationCreate):
    """Create a new application in the tracker."""
    from database import create_application as db_create

    app_id = str(uuid.uuid4())
    now = datetime.now()

    try:
        db_create(
            app_id=app_id,
            job_title=app_data.job_title,
            company=app_data.company,
            status=app_data.status.value,
            application_date=app_data.application_date,
            interview_date=app_data.interview_date,
            contact_person=app_data.contact_person,
            documents_sent=app_data.documents_sent,
            job_posting=app_data.job_posting,
            notes=app_data.notes,
            cv_history_id=app_data.cv_history_id,
        )
        return ApplicationResponse(
            id=app_id,
            applied_at=now,
            updated_at=now,
            **app_data.model_dump(),
        )
    except Exception as e:
        logger.exception("Error creating application: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to create application: {e}")


@app.get("/applications", response_model=List[ApplicationResponse], tags=["Application Tracker"])
async def list_applications():
    """List all tracked applications, newest first."""
    from database import get_applications as db_list

    try:
        rows = db_list()
        return [ApplicationResponse(**row) for row in rows]
    except Exception as e:
        logger.exception("Error listing applications: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to list applications: {e}")


@app.get("/applications/{app_id}", response_model=ApplicationResponse, tags=["Application Tracker"])
async def get_application(app_id: str):
    """Get a single application by ID."""
    from database import get_application_by_id as db_get

    row = db_get(app_id)
    if not row:
        raise HTTPException(status_code=404, detail=f"Application '{app_id}' not found")
    return ApplicationResponse(**row)


@app.put("/applications/{app_id}", response_model=ApplicationResponse, tags=["Application Tracker"])
async def update_application_endpoint(app_id: str, updates: ApplicationUpdate):
    """Partial update of an application (only non-null fields are applied)."""
    from database import get_application_by_id as db_get, update_application as db_update

    existing = db_get(app_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Application '{app_id}' not found")

    # Build a dict of only the fields explicitly set by the client
    patch = {k: v for k, v in updates.model_dump().items() if v is not None}
    # Serialize enum value
    if "status" in patch:
        patch["status"] = patch["status"].value if hasattr(patch["status"], "value") else patch["status"]

    if patch:
        db_update(app_id, patch)

    # Re-read for fresh updated_at
    refreshed = db_get(app_id)
    return ApplicationResponse(**refreshed)


@app.delete("/applications/{app_id}", tags=["Application Tracker"])
async def delete_application_endpoint(app_id: str):
    """Delete an application from the tracker."""
    from database import delete_application as db_delete

    deleted = db_delete(app_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Application '{app_id}' not found")
    return {"status": "deleted", "id": app_id}


@app.post("/applications/analyze-tracker", tags=["Application Tracker"])
async def analyze_tracker(
):
    """AI career advice based on application tracker patterns.

    **Guardrail**: requires at least 3 applications with a terminal status
    (``entretien``, ``offre``, ``refuse``) to provide meaningful analysis.
    Returns HTTP 400 if there are not enough data points.
    """
    from database import get_applications as db_list
    from models import TrackerAnalysisResponse

    # ── Guard: service initialized ────────────────────────────────────────
    if not cv_service.agents:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first.",
        )

    # ── Load all applications ─────────────────────────────────────────────
    applications = db_list()

    # ── Guardrail: minimum terminal status count ──────────────────────────
    TERMINAL_STATUSES = {"entretien", "offre", "refuse"}
    terminal_apps = [a for a in applications if a.get("status") in TERMINAL_STATUSES]

    if len(terminal_apps) < 3:
        raise HTTPException(
            status_code=400,
            detail=(
                "Pas assez de données significatives. "
                "Obtenez au moins 3 retours de recruteurs (entretien, offre ou refus) "
                "pour une analyse pertinente."
            ),
        )

    # ── Build stats dict ──────────────────────────────────────────────────
    from collections import Counter
    status_counts = Counter(a.get("status") for a in applications)

    refused_jobs = [
        {"job_title": a.get("job_title", ""), "company": a.get("company", "")}
        for a in applications if a.get("status") == "refuse"
    ]
    interview_jobs = [
        {"job_title": a.get("job_title", ""), "company": a.get("company", "")}
        for a in applications if a.get("status") == "entretien"
    ]
    offer_jobs = [
        {"job_title": a.get("job_title", ""), "company": a.get("company", "")}
        for a in applications if a.get("status") == "offre"
    ]

    terminal_count = len(terminal_apps)
    positive_count = len(interview_jobs) + len(offer_jobs)
    success_rate = round(positive_count / terminal_count * 100, 1) if terminal_count > 0 else 0

    stats = {
        "total_applications": len(applications),
        "by_status": dict(status_counts),
        "terminal_count": terminal_count,
        "success_rate_percent": success_rate,
        "refused_jobs": refused_jobs,
        "interview_jobs": interview_jobs,
        "offer_jobs": offer_jobs,
    }

    # ── Load current profile ──────────────────────────────────────────────
    user_profile: dict = {}
    profile_path = Path(settings.storage_path) / "profile.json"
    if profile_path.exists():
        try:
            user_profile = json.loads(profile_path.read_text(encoding="utf-8"))
        except Exception as e:
            logger.warning("[analyze-tracker] Could not load profile: %s", e)

    # ── LLM call ──────────────────────────────────────────────────────────
    try:
        raw_result = await cv_service.agents.interviewer.analyze_tracker_data(
            stats=stats,
            current_profile=user_profile,
        )
    except Exception as e:
        logger.exception("[analyze-tracker] LLM error: %s", e)
        raise HTTPException(status_code=500, detail=f"AI analysis failed: {e}")

    # ── Dedup filter ──────────────────────────────────────────────────────
    raw_suggestions = raw_result.get("suggested_changes", [])
    if user_profile and raw_suggestions:
        raw_suggestions = CVGenerationService._filter_redundant_suggestions(
            raw_suggestions, user_profile
        )

    # ── Pack into typed SuggestedChange objects ───────────────────────────
    from models import SuggestedChange
    typed_suggestions = []
    for sc in raw_suggestions:
        try:
            if isinstance(sc, dict):
                typed_suggestions.append(SuggestedChange(**sc))
            else:
                typed_suggestions.append(sc)
        except Exception as e:
            logger.warning("[analyze-tracker] Skipping invalid suggestion: %s — %s", sc, e)

    return TrackerAnalysisResponse(
        summary=raw_result.get("summary", ""),
        suggestions=typed_suggestions,
    )

# ===== Application Emails Endpoints =====


@app.post(
    "/applications/{app_id}/emails",
    response_model=EmailRecord,
    status_code=201,
    tags=["Application Tracker"],
)
async def upload_application_email(app_id: str, file: UploadFile = File(...)):
    """Upload and parse a .eml file, attach it to an application.

    Robust parsing:
    - Handles multipart emails by iterating payloads.
    - Extracts only the ``text/plain`` part.
    - Decodes RFC 2047 headers (``From``, ``To``, ``Subject``).
    - Parses the ``Date`` header into ISO 8601 UTC.
    """
    import email as email_mod
    from email.header import decode_header as _decode_header
    from email.utils import parsedate_to_datetime
    from database import get_application_by_id, create_email_record

    # ── Validate parent application exists ────────────────────────────────
    if not get_application_by_id(app_id):
        raise HTTPException(status_code=404, detail=f"Application '{app_id}' not found")

    # ── Validate extension ────────────────────────────────────────────────
    filename = file.filename or ""
    if not filename.lower().endswith(".eml"):
        raise HTTPException(
            status_code=400,
            detail=f"Extension non autorisée : '{Path(filename).suffix}'. Seuls les fichiers .eml sont acceptés.",
        )

    # ── Read and save raw file ────────────────────────────────────────────
    raw_bytes = await file.read()
    emails_dir = Path(settings.storage_path) / "emails"
    os.makedirs(str(emails_dir), exist_ok=True)
    email_id = str(uuid.uuid4())
    safe_name = f"{email_id}.eml"
    file_path = emails_dir / safe_name
    file_path.write_bytes(raw_bytes)

    # ── Parse with email.message_from_bytes ───────────────────────────────
    msg = email_mod.message_from_bytes(raw_bytes)

    # Helper: decode RFC 2047 header value
    def _decode_header_value(raw: str | None) -> str:
        if not raw:
            return ""
        parts = []
        for fragment, charset in _decode_header(raw):
            if isinstance(fragment, bytes):
                parts.append(fragment.decode(charset or "utf-8", errors="replace"))
            else:
                parts.append(fragment)
        return " ".join(parts)

    sender = _decode_header_value(msg.get("From"))
    recipient = _decode_header_value(msg.get("To"))
    subject = _decode_header_value(msg.get("Subject"))

    # ── Parse Date → ISO 8601 UTC ─────────────────────────────────────────
    date_iso = ""
    raw_date = msg.get("Date")
    if raw_date:
        try:
            dt = parsedate_to_datetime(raw_date)
            # Convert to UTC if timezone-aware
            from datetime import timezone
            if dt.tzinfo is not None:
                dt = dt.astimezone(timezone.utc)
            date_iso = dt.isoformat()
        except Exception:
            date_iso = raw_date  # fallback: keep raw string

    # ── Extract text/plain body ───────────────────────────────────────────
    body_text = ""
    if msg.is_multipart():
        for part in msg.walk():
            ct = part.get_content_type()
            if ct == "text/plain":
                payload = part.get_payload(decode=True)
                if payload:
                    charset = part.get_content_charset() or "utf-8"
                    body_text = payload.decode(charset, errors="replace")
                break  # take the first text/plain
    else:
        ct = msg.get_content_type()
        if ct == "text/plain":
            payload = msg.get_payload(decode=True)
            if payload:
                charset = msg.get_content_charset() or "utf-8"
                body_text = payload.decode(charset, errors="replace")

    # ── Persist to DB ─────────────────────────────────────────────────────
    create_email_record(
        email_id=email_id,
        application_id=app_id,
        sender=sender,
        recipient=recipient,
        subject=subject,
        date=date_iso,
        body_text=body_text,
        file_path=safe_name,
    )

    return EmailRecord(
        id=email_id,
        application_id=app_id,
        sender=sender,
        recipient=recipient,
        subject=subject,
        date=date_iso,
        body_text=body_text,
        file_path=safe_name,
    )


@app.get(
    "/applications/{app_id}/emails",
    response_model=List[EmailRecord],
    tags=["Application Tracker"],
)
async def list_application_emails(app_id: str):
    """List all emails for an application, newest first."""
    from database import get_application_by_id, get_emails_for_application

    if not get_application_by_id(app_id):
        raise HTTPException(status_code=404, detail=f"Application '{app_id}' not found")

    rows = get_emails_for_application(app_id)
    return [EmailRecord(**row) for row in rows]


# ===== Job Hunter Endpoints =====


@app.get("/jobs", tags=["Job Hunter"])
async def search_job_listings(
    query: str = Query("", description="Keyword search (FTS5 on title)"),
    location: str = Query("", description="Location filter (FTS5)"),
    limit: int = Query(50, ge=1, le=200, description="Max results per page"),
    offset: int = Query(0, ge=0, description="Pagination offset"),
):
    """Search job listings using full-text search on storage/jobs.db.

    When both query and location are empty, returns the most recent listings.
    """
    from jobs_database import search_jobs

    return search_jobs(query=query, location=location, limit=limit, offset=offset)


@app.get("/jobs/{job_id}/details", tags=["Job Hunter"])
async def get_job_details(job_id: str):
    """Fetch full details for a job listing.

    Delegates HTML extraction to ``scrapers.extractor.extract_job_details``.
    If the scrape fails (403, captcha, timeout), returns a proxy_failed
    payload with the original URL so the frontend can offer a direct link.
    """
    from jobs_database import get_job_by_id
    from scrapers.extractor import extract_job_details

    job = get_job_by_id(job_id)
    if not job:
        raise HTTPException(status_code=404, detail=f"Job '{job_id}' not found")

    url = job.get("url", "")
    if not url:
        return {"error": "no_url", "url": "", "job": job}

    # Attempt on-demand scrape of the original posting
    result = await extract_job_details(url)

    if result["error"] is None:
        return {
            "title": job.get("title", ""),
            "company": job.get("company", ""),
            "url": url,
            "source": job.get("source", ""),
            "full_text": result["text"],
        }
    else:
        return {
            "error": "proxy_failed",
            "url": url,
            "title": job.get("title", ""),
            "company": job.get("company", ""),
            "source": job.get("source", ""),
        }


@app.get("/jobs/status", tags=["Job Hunter"])
async def get_scraper_status():
    """Return the latest scraper run status for the health indicator.

    Returns 204 if no scraper runs have been logged yet.
    """
    from jobs_database import get_latest_scraper_status

    status = get_latest_scraper_status()
    if status is None:
        return JSONResponse(status_code=204, content=None)
    return status


@app.get("/jobs/stats", tags=["Job Hunter"])
async def get_job_stats_endpoint():
    """Return aggregate job listing stats: total count and unique active sources."""
    from jobs_database import get_job_stats

    return get_job_stats()


@app.post("/jobs/scrape", tags=["Job Hunter"])
async def trigger_scrape(background_tasks: BackgroundTasks):
    """Launch the JobRoom scraper as a background task.

    Returns immediately with an accepted status.
    """
    from scrapers.jobroom_scraper import run as scraper_run

    background_tasks.add_task(scraper_run, query="Développeur", max_scrolls=3)
    return {"status": "accepted", "message": "Scraping démarré en tâche de fond"}


@app.delete("/jobs/cache", tags=["Job Hunter"])
async def clear_job_cache():
    """Clear all job listings from the database cache (Dev only)."""
    from jobs_database import clear_all_jobs

    deleted = clear_all_jobs()
    return {"status": "success", "message": "Cache vidé", "deleted": True}
