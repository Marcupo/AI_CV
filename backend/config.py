# Configuration Settings
from pydantic_settings import BaseSettings
from typing import Optional
from pydantic import Field

class Settings(BaseSettings):
    # OpenRouter API Configuration
    openrouter_api_key: str = Field(..., description="OpenRouter API Key")
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    
    # Model Configuration
    model: str = Field(
        default="anthropic/claude-3.5-sonnet",
        description="Model to use for AI operations"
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
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

# Global settings instance
settings = Settings()
