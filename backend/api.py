# FastAPI Endpoints
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from typing import List, Optional
import json
from pathlib import Path
from datetime import datetime
import asyncio


from models import (
    CVGenerationRequest, CVGenerationResponse, UserSettings,
    CVData, UploadDocument, UserProfile, ProfileCompleteness
)
from services import CVGenerationService
from config import settings

# Initialize FastAPI app
app = FastAPI(
    title="AI-Native CV Generator",
    description="Penta-Agents CV Generation System",
    version="1.0.0"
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
    if hasattr(settings, 'openrouter_api_key') and settings.openrouter_api_key:
        cv_service.initialize(settings.openrouter_api_key, settings.model)
        print("Service initialized from settings")
except Exception as e:
    import traceback
    traceback.print_exc()
    print(f"Failed to initialize service from settings: {e}")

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
    
    # Calculate score
    score = int((filled / total) * 100) if total > 0 else 0
    
    return ProfileCompleteness(
        score=score,
        filled_fields=filled,
        total_fields=total,
        next_actions=next_actions[:5]  # Limit to top 5 suggestions
    )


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
        return UserProfile(**profile_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error loading profile: {str(e)}")


@app.put("/profile", response_model=UserProfile)
async def update_profile(profile: UserProfile):
    """Validate and save user profile"""
    try:
        PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PROFILE_PATH.write_text(
            profile.model_dump_json(indent=2, ensure_ascii=False),
            encoding='utf-8'
        )
        return profile
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error saving profile: {str(e)}")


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
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error parsing CV: {str(e)}")

@app.get("/settings")
async def get_settings():
    """Get user settings"""
    settings_path = Path(".env")
    if settings_path.exists():
        with open(settings_path, 'r') as f:
            content = f.read()
            # Parse .env file
            settings_dict = {}
            for line in content.split('\n'):
                if '=' in line:
                    key, value = line.split('=', 1)
                    settings_dict[key.strip()] = value.strip()
            return settings_dict
    return {}

@app.post("/settings")
async def update_settings(
    openrouter_api_key: Optional[str] = Form(None),
    model: Optional[str] = Form(None)
):
    """Update user settings"""
    settings_path = Path(".env")
    settings_dict = {}
    
    if settings_path.exists():
        with open(settings_path, 'r') as f:
            for line in f:
                if '=' in line:
                    key, value = line.split('=', 1)
                    settings_dict[key.strip()] = value.strip()
    
    if openrouter_api_key:
        settings_dict["OPENROUTER_API_KEY"] = openrouter_api_key
    if model:
        settings_dict["MODEL"] = model
    
    # Write back to .env
    with open(settings_path, 'w') as f:
        for key, value in settings_dict.items():
            f.write(f"{key}={value}\n")
    
    # Reinitialize service if API key changed
    if openrouter_api_key:
        cv_service.initialize(openrouter_api_key, model)
    
    return {"status": "updated", "settings": settings_dict}

@app.post("/upload-documents")
async def upload_documents(files: List[UploadFile] = File(...)):
    """Upload and index documents"""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    
    if not cv_service.embedding_generator:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first."
        )
    
    uploaded_docs = []
    for file in files:
        try:
            # Save uploaded file
            imports_path = Path(settings.imports_path)
            imports_path.mkdir(parents=True, exist_ok=True)
            
            file_path = imports_path / file.filename
            content = await file.read()
            file_path.write_bytes(content)
            
            # Ingest document
            document = cv_service.ingest_document(file_path)
            uploaded_docs.append({
                "id": document.id,
                "filename": document.filename,
                "size": len(content)
            })
            
        except Exception as e:
            print(f"Error uploading {file.filename}: {e}")
            raise HTTPException(
                status_code=500,
                detail=f"Error processing {file.filename}: {str(e)}"
            )
    
    return {
        "status": "success",
        "uploaded": uploaded_docs,
        "total_documents": len(cv_service.get_all_documents())
    }

@app.get("/documents")
async def get_documents():
    """Get all indexed documents"""
    docs = cv_service.get_all_documents()
    return {
        "documents": [
            {"id": d.id, "filename": d.filename, "content_preview": d.content[:200]}
            for d in docs
        ],
        "total": len(docs)
    }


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

@app.post("/generate-cv", response_model=CVGenerationResponse)
async def generate_cv(request: CVGenerationRequest):
    """Generate CV using Penta-Agents"""
    if not cv_service.agents:
        raise HTTPException(
            status_code=400,
            detail="Service not initialized. Please set API key in settings first."
        )
    
    try:
        response = await cv_service.generate_cv(
            job_posting=request.job_posting,
            user_context=request.user_context
        )
        return response
    except Exception as e:
        import traceback
        traceback.print_exc()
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

from fastapi.responses import HTMLResponse
from pdf_generator import TypstPDFGenerator
from models import CVData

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
        import traceback
        traceback.print_exc()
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
