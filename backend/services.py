# CV Generation Service - Workflow Orchestration
import os
import json
import time
from datetime import datetime
from pathlib import Path
import pypdf
from typing import List, Dict, Optional
from models import (
    CVData, ExperienceEntry, EvidenceSource, AgentRole, AgentLog,
    VerificationResult, MissingInformation, ATSValidation, JobPosting,
    CVGenerationRequest, CVGenerationResponse, UploadDocument
)
from agents import PentaAgentsSystem
from vector_db import VectorStore, EmbeddingGenerator
from pdf_generator import TypstPDFGenerator
from config import settings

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
    
    def ingest_document(self, filepath: Path, save_immediately: bool = True) -> UploadDocument:
        """Ingest and index a document"""
        # Check for duplicates first
        all_docs = self.vector_store.get_all_documents()
        for doc in all_docs:
            if doc.filename == filepath.name:
                print(f"Skipping duplicate ingestion: {filepath.name}")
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
                print(f"Error reading PDF {filepath}: {e}")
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
        
        print(f"Ingested document: {filepath.name}")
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
                    print(f"Error processing {filepath}: {e}")
        
        # Save index once after all documents are processed
        if files_processed:
            self.vector_store.save_index()
        
        return documents
    
    async def generate_cv(
        self,
        job_posting: str,
        user_context: Optional[str] = None
    ) -> CVGenerationResponse:
        """Generate complete CV"""
        if not self.agents:
            raise ValueError("Service not initialized. Call initialize() first.")
        
        # Scan imports folder
        self.scan_imports_folder()
        
        # Get all documents from vector store
        all_documents = self.get_all_documents()
        user_documents = [doc.content for doc in all_documents]
        
        # Create evidence map (similarity search for each existing document/chunk)
        # Note: In a real RAG system, we'd search for specific CV claims, 
        # but here we provide a global context to the LLM.
        evidence_map: Dict[str, List[EvidenceSource]] = {}
        for doc in all_documents:
            # We use a dummy embedding or the first chunk's embedding for the whole doc context
            # In our current vector_db, we search by embedding.
            # For simplicity, we'll just pass the documents directly to the agents.
            pass
        
        # Load user profile from storage (NEW)
        user_profile = {}
        profile_path = Path(settings.storage_path) / "profile.json"
        if profile_path.exists():
            try:
                user_profile = json.loads(profile_path.read_text(encoding='utf-8'))
                print(f"Loaded user profile for CV generation")
            except Exception as e:
                print(f"Warning: Could not load profile: {e}")
        
        # Run agent workflow
        workflow_result = await self.agents.generate(
            job_posting=job_posting,
            user_documents=user_documents,
            evidence_map=evidence_map,
            user_profile=user_profile  # PASS PROFILE TO AGENTS
        )
        
        # Convert WriterCVOutput to CVData
        blueprint = workflow_result["blueprint"]
        cv_content = workflow_result["cv_content"]
        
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
                    evidence_sources=[]  # Populated later if needed
                )
                for exp in cv_content.experiences
            ],
            education=cv_content.education,
            skills=cv_content.skills,
            languages=cv_content.languages,
            projects=cv_content.projects,
            hobbies=cv_content.hobbies,
            ats_compatibility_score=cv_content.ats_compatibility_score,
            job_keywords=blueprint.key_competencies
        )
        
        # Generate PDF
        filename = f"cv_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        pdf_path = await self.pdf_generator.generate(cv_data, filename, blueprint.model_dump())
        
        # Extract PDF text for Gatekeeper
        pdf_text = ""
        if pdf_path and pdf_path.exists():
            if pdf_path.suffix.lower() == '.pdf':
                try:
                    reader = pypdf.PdfReader(str(pdf_path))
                    for page in reader.pages:
                        extract = page.extract_text()
                        if extract:
                            pdf_text += extract + "\n"
                except Exception as e:
                    print(f"Error reading generated PDF for Gatekeeper: {e}")
            else:
                pdf_text = pdf_path.read_text(encoding='utf-8')

        # Run Gatekeeper validation (Post-PDF)
        if pdf_text:
            ats_validation = await self.agents.gatekeeper.validate_pdf_content(
                pdf_text, cv_data.job_keywords, cv_data
            )
        else:
            self.agents.log(AgentRole.GATEKEEPER, "PDF text extraction failed or file missing", "error")
            ats_validation = ATSValidation(
                score=0,
                passed=False,
                missing_keywords=[],
                formatting_issues=["Impossible d'extraire le texte du PDF généré"],
                recommendations=["Vérifier le générateur de PDF (Typst)"]
            )
            self.agents.log(AgentRole.GATEKEEPER, "Validation skipped", "completed")
        
        # EXPLICITLY Save Text File for Download
        try:
            txt_content = self.pdf_generator._create_text_content(cv_data)
            txt_path = Path(settings.exports_path) / f"{filename}.txt"
            txt_path.write_text(txt_content, encoding='utf-8')
            print(f"Explicitly saved text CV to: {txt_path}")
        except Exception as e:
            print(f"Error saving explicit text file: {e}")

        # Save CV data
        self._save_cv_data(cv_data, filename)
        
        return CVGenerationResponse(
            cv_data=cv_data,
            verification=workflow_result["verification"],
            missing_info=workflow_result["missing_info"],
            ats_validation=ats_validation,
            logs=self.agents.logs,
            generated_pdf_path=str(pdf_path) if pdf_path else None
        )
    
    def _save_cv_data(self, cv_data: CVData, filename: str):
        """Save CV data as JSON"""
        exports_path = Path(settings.exports_path)
        exports_path.mkdir(parents=True, exist_ok=True)
        
        json_path = exports_path / f"{filename}.json"
        with open(json_path, 'w', encoding='utf-8') as f:
            json.dump(cv_data.model_dump(), f, indent=2, ensure_ascii=False)
        
        print(f"CV data saved to: {json_path}")
    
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
                        print(f"Deleted physical file: {file_path}")
                    except Exception as e:
                        print(f"Could not delete physical file {file_path}: {e}")
        
        return self.vector_store.delete_document(document_id)
    
    def clear_documents(self):
        """Clear all documents"""
        self.vector_store.clear()
        self.vector_store.save_index()
    
    def get_logs(self) -> List[AgentLog]:
        """Get agent logs"""
        if self.agents:
            return self.agents.logs
        return []
