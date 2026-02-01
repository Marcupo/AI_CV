# Database Setup - Migrations and Initialization
import sqlite3
from pathlib import Path
from config import settings

def init_database():
    """Initialize SQLite database with required tables"""
    db_path = Path(settings.storage_path) / "cv_generator.db"
    db_path.parent.mkdir(parents=True, exist_ok=True)
    
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    
    # User settings table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_settings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            openrouter_api_key TEXT,
            model TEXT DEFAULT 'anthropic/claude-3.5-sonnet',
            cache_enabled INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Documents table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            filename TEXT NOT NULL,
            content TEXT NOT NULL,
            chunks INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # CV history table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS cv_history (
            id TEXT PRIMARY KEY,
            job_title TEXT,
            company TEXT,
            cv_data TEXT NOT NULL,
            pdf_path TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Cache table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS cache (
            key TEXT PRIMARY KEY,
            agent TEXT NOT NULL,
            response TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP
        )
    """)
    
    # Create indexes
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_cache_expires ON cache(expires_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_documents_created ON documents(created_at)")
    
    conn.commit()
    conn.close()
    
    print(f"✓ Database initialized: {db_path}")
    return db_path

def clear_cache():
    """Clear expired cache entries"""
    db_path = Path(settings.storage_path) / "cv_generator.db"
    
    if not db_path.exists():
        return
    
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    
    # Delete expired cache
    cursor.execute("DELETE FROM cache WHERE expires_at < datetime('now')")
    deleted = cursor.rowcount
    
    # Delete old logs (keep last 100)
    # cursor.execute("DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY created_at DESC LIMIT 100)")
    
    conn.commit()
    conn.close()
    
    if deleted > 0:
        print(f"✓ Cleared {deleted} expired cache entries")
    
    return deleted

if __name__ == "__main__":
    init_database()
    clear_cache()
