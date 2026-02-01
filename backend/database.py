# Database Setup and Operations
import psycopg2
from pgvector.psycopg2 import register_vector
from typing import List, Dict
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

class DatabaseManager:
    def __init__(self, db_url: str):
        self.conn = psycopg2.connect(db_url)
        register_vector(self.conn)
        self.create_tables()
    
    def create_tables(self):
        """Create necessary tables for the application"""
        with self.conn.cursor() as cur:
            # Create documents table
            cur.execute("""
                CREATE TABLE IF NOT EXISTS documents (
                    id SERIAL PRIMARY KEY,
                    user_id VARCHAR(255) NOT NULL,
                    content TEXT NOT NULL,
                    embedding vector(768),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)
            
            # Create CVs table
            cur.execute("""
                CREATE TABLE IF NOT EXISTS cvs (
                    id SERIAL PRIMARY KEY,
                    user_id VARCHAR(255) NOT NULL,
                    job_posting TEXT NOT NULL,
                    cv_data JSONB NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)
            
            self.conn.commit()
    
    def store_document(self, user_id: str, content: str, embedding: List[float]) -> int:
        """Store a document with its embedding"""
        with self.conn.cursor() as cur:
            cur.execute(
                "INSERT INTO documents (user_id, content, embedding) VALUES (%s, %s, %s) RETURNING id",
                (user_id, content, embedding)
            )
            doc_id = cur.fetchone()[0]
            self.conn.commit()
            return doc_id
    
    def search_similar_documents(self, query_embedding: List[float], limit: int = 5) -> List[Dict]:
        """Search for similar documents using vector similarity"""
        with self.conn.cursor() as cur:
            cur.execute(
                "SELECT id, content FROM documents ORDER BY embedding <-> %s LIMIT %s",
                (query_embedding, limit)
            )
            return cur.fetchall()
    
    def store_cv(self, user_id: str, job_posting: str, cv_data: dict) -> int:
        """Store a generated CV"""
        with self.conn.cursor() as cur:
            cur.execute(
                "INSERT INTO cvs (user_id, job_posting, cv_data) VALUES (%s, %s, %s) RETURNING id",
                (user_id, job_posting, cv_data)
            )
            cv_id = cur.fetchone()[0]
            self.conn.commit()
            return cv_id
    
    def close(self):
        """Close the database connection"""
        self.conn.close()