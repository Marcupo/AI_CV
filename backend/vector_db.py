# Vector Database with FAISS for RAG
import faiss
import numpy as np
import pickle
import os
from pathlib import Path
from typing import List, Dict, Optional, Tuple
from models import EvidenceSource, UploadDocument
import tiktoken
from datetime import datetime

class VectorStore:
    """FAISS-based vector store for document embeddings"""
    
    def __init__(self, storage_path: str = "./storage/vectors"):
        self.storage_path = Path(storage_path)
        self.storage_path.mkdir(parents=True, exist_ok=True)
        
        self.index = None
        self.documents: List[UploadDocument] = []
        self.embedding_dim = 1536  # OpenAI text-embedding-ada-002 dimension
        
        self._load_index()
    
    def _load_index(self):
        """Load FAISS index from disk"""
        index_path = self.storage_path / "faiss_index.bin"
        docs_path = self.storage_path / "documents.pkl"
        
        if index_path.exists() and docs_path.exists():
            try:
                self.index = faiss.read_index(str(index_path))
                with open(docs_path, 'rb') as f:
                    self.documents = pickle.load(f)
                print(f"Loaded {len(self.documents)} documents from disk")
            except Exception as e:
                print(f"Error loading index: {e}")
                self._create_new_index()
        else:
            self._create_new_index()
    
    def _create_new_index(self):
        """Create a new FAISS index"""
        self.index = faiss.IndexFlatIP(self.embedding_dim)
        self.documents = []
        print("Created new FAISS index")
    
    def save_index(self):
        """Save FAISS index to disk"""
        index_path = self.storage_path / "faiss_index.bin"
        docs_path = self.storage_path / "documents.pkl"
        
        faiss.write_index(self.index, str(index_path))
        with open(docs_path, 'wb') as f:
            pickle.dump(self.documents, f)
        print(f"Saved {len(self.documents)} documents to disk")
    
    def add_document(self, document: UploadDocument, embeddings: List[float]):
        """Add document with embeddings to index"""
        # Convert to numpy array
        embedding_array = np.array([embeddings], dtype=np.float32)
        
        # Normalize for cosine similarity
        faiss.normalize_L2(embedding_array)
        
        # Add to index
        self.index.add(embedding_array)
        
        # Store document metadata
        self.documents.append(document)
        
        print(f"Added document: {document.filename}")
    
    def search(self, query_embedding: List[float], k: int = 15) -> List[EvidenceSource]:
        """Search for similar documents"""
        if len(self.documents) == 0:
            return []
        
        query_array = np.array([query_embedding], dtype=np.float32)
        faiss.normalize_L2(query_array)
        
        distances, indices = self.index.search(query_array, min(k, len(self.documents)))
        
        results = []
        for dist, idx in zip(distances[0], indices[0]):
            if idx >= 0 and idx < len(self.documents):
                doc = self.documents[idx]
                results.append(EvidenceSource(
                    document_id=doc.id,
                    chunk_id="0",  # Simple single-chunk document
                    content=doc.content,
                    relevance_score=float(dist)
                ))
        
        return results
    
    def get_all_documents(self) -> List[UploadDocument]:
        """Get all stored documents"""
        return self.documents
    
    def delete_document(self, document_id: str) -> bool:
        """Delete a specific document by ID (removes all chunks)"""
        indices_to_remove = set()
        for i, doc in enumerate(self.documents):
            if doc.id == document_id:
                indices_to_remove.add(i)
        
        if not indices_to_remove:
            return False
            
        print(f"Removing {len(indices_to_remove)} chunks for document {document_id}")
        
        # Save surviving vectors and documents
        kept_vectors = []
        kept_documents = []
        
        try:
            # Assuming index is consistent with documents list
            for i in range(self.index.ntotal):
                if i in indices_to_remove:
                    continue
                
                # Reconstruct vector from FAISS (works for IndexFlatIP)
                vec = self.index.reconstruct(i)
                kept_vectors.append(vec)
                kept_documents.append(self.documents[i])
                
        except Exception as e:
            print(f"Error rebuilding index during deletion: {e}")
            # If reconstruction fails, we abort deletion to prevent data loss of other docs
            # But we might be in a bad state if loop partially completed? 
            # Actually variables are local, so we just return False and state is unchanged.
            return False
            
        # Reset index
        self._create_new_index()
        
        # Restore content
        if kept_vectors:
            self.index.add(np.array(kept_vectors))
            self.documents = kept_documents
            
        self.save_index()
        return True
    
    def clear(self):
        """Clear all documents and reset index"""
        self._create_new_index()
        self.save_index()

    def purge_all(self) -> None:
        """Pre-Purge: wipe the vector store completely (disk + memory).

        This is the "Fail-safe" / Pre-Purge pattern: before every generation
        run the FAISS index files are physically deleted so the store is truly
        ephemeral — it can only contain the context of the *current* generation.

        Raises:
            OSError: only if a file exists but cannot be removed (permission
                     error, locked file, …).  Missing files are silently ignored.
        """
        # Physical deletion of persisted files
        index_path = self.storage_path / "faiss_index.bin"
        docs_path = self.storage_path / "documents.pkl"

        for path in (index_path, docs_path):
            try:
                path.unlink(missing_ok=True)
                print(f"[Pre-Purge] Deleted {path.name}")
            except OSError as exc:
                print(f"[Pre-Purge] WARNING — could not delete {path.name}: {exc}")
                raise

        # Reset in-memory state
        self._create_new_index()
        print("[Pre-Purge] Vector store purged — index is now empty.")

class EmbeddingGenerator:
    """Generate embeddings using OpenAI embeddings API"""
    
    def __init__(self, api_key: str):
        self.api_key = api_key
        from openai import OpenAI
        self.client = OpenAI(api_key=api_key, base_url="https://openrouter.ai/api/v1")
        self.encoding = tiktoken.get_encoding("cl100k_base")
    
    def generate(self, text: str) -> List[float]:
        """Generate embeddings for text"""
        try:
            # Use OpenRouter's text-embedding-ada-002 or similar
            response = self.client.embeddings.create(
                model="text-embedding-ada-002",
                input=[text]
            )
            return response.data[0].embedding
        except Exception as e:
            error_msg = str(e).lower()
            if "403" in error_msg or "401" in error_msg or "limit" in error_msg or "quota" in error_msg:
                print(f"WARNING: API Limit/Auth Error (using fallback embeddings): {e}")
                # Don't raise, fall through to fallback
            else:
                print(f"Error generating embedding: {e}")
            
            # Fallback to simple embedding (for testing/offline)
            return self._simple_embedding(text)
    
        self.embedding_dim = 1536  # OpenAI text-embedding-ada-002 dimension

    def _simple_embedding(self, text: str) -> List[float]:
        """Simple fallback embedding (for testing)"""
        # Create a simple deterministic embedding
        tokens = self.encoding.encode(text)
        embedding = [0.0] * 1536
        for i, token in enumerate(tokens[:1536]):
            embedding[i] = hash(token) % 1000 / 1000.0
        return embedding
    
    def chunk_text(self, text: str, max_tokens: int = 512) -> List[str]:
        """Split text into chunks"""
        tokens = self.encoding.encode(text)
        chunks = []
        
        for i in range(0, len(tokens), max_tokens):
            chunk_tokens = tokens[i:i + max_tokens]
            chunk_text = self.encoding.decode(chunk_tokens)
            chunks.append(chunk_text)
        
        return chunks
