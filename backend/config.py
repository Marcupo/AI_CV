# Configuration Settings
from pydantic_settings import BaseSettings
from typing import Optional
from pydantic import Field

class Settings(BaseSettings):
    # Antigravity Configuration
    provider: str = Field(default="antigravity", description="AI Provider: 'openrouter' or 'antigravity'")
    antigravity_api_key: str = Field(default="sk-antigravity", description="Antigravity API Key")
    antigravity_base_url: str = Field(default="http://127.0.0.1:8045/v1", description="Antigravity Base URL")
    antigravity_model: str = Field(default="g-3-flash", description="Default model for Antigravity (Gemini 3 Flash)")
    
    # OpenRouter API Configuration
    openrouter_api_key: Optional[str] = Field(default=None, description="OpenRouter API Key")
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    
    # Model Configuration (fallback for OpenRouter; Antigravity uses antigravity_model)
    model: str = Field(
        default="nvidia/nemotron-3-nano-30b-a3b:free",
        description="OpenRouter model fallback (ignored when provider=antigravity)"
    )
    
    # Vector Database Configuration
    vector_db_path: str = "./storage/vectors"
    
    # Storage Configuration
    storage_path: str = "./storage"
    imports_path: str = "./imports"
    exports_path: str = "./exports"
    
    # Cache Configuration
    cache_enabled: bool = True
    cache_ttl: int = 3600  # 1 hour
    
    # Application Configuration
    debug: bool = False

    # ===== RAG Security: Context Window Overflow Prevention =====
    # These limits prevent a user from injecting so much data that the LLM
    # context window explodes during CV generation.
    MAX_FILE_SIZE_MB: float = 2.0
    MAX_FILE_SIZE_BYTES: int = int(2.0 * 1024 * 1024)  # 2 097 152 bytes
    MAX_DOCUMENTS_PER_SESSION: int = 3
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

# Global settings instance
settings = Settings()
