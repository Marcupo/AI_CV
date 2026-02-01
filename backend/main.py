# Main Application Entry Point
import uvicorn
from fastapi import FastAPI
from api import app
from config import settings
from pathlib import Path
import sys
import asyncio

if __name__ == "__main__":
    # Create storage directories
    storage_path = Path(settings.storage_path)
    storage_path.mkdir(parents=True, exist_ok=True)
    
    Path(settings.imports_path).mkdir(parents=True, exist_ok=True)
    Path(settings.exports_path).mkdir(parents=True, exist_ok=True)
    Path(settings.vector_db_path).mkdir(parents=True, exist_ok=True)
    
    # Print startup info
    print("=" * 60)
    print("AI-Native CV Generator - Penta-Agents System")
    print("=" * 60)
    print(f"Storage path: {storage_path}")
    print(f"Model: {settings.model}")
    print(f"Cache enabled: {settings.cache_enabled}")
    print("=" * 60)
    print("\nAPI starting at http://localhost:8000")
    print("Frontend running at http://localhost:3000")
    print("\nNote: Set OPENROUTER_API_KEY in .env file before starting")
    print("=" * 60 + "\n")
    
    # Run server
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

    uvicorn.run(
        "api:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
