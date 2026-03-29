import asyncio
import os
from openai import AsyncOpenAI
import sys

# Add backend directory to sys.path to import config
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from config import settings

async def verify_connection():
    print("="*60)
    print("Antigravity Connection Verification")
    print("="*60)
    
    print(f"Provider: {settings.provider}")
    print(f"Base URL: {settings.antigravity_base_url}")
    print(f"Model: {settings.antigravity_model}")
    print("-" * 60)
    
    if settings.provider != "antigravity":
        print("⚠️  Provider is not set to 'antigravity'. Please update .env or config.py.")
        print("Running test anyway with manual override...")
        base_url = "http://127.0.0.1:8045/v1"
        api_key = "sk-antigravity"
        model = "gemini-3-flash" # Updated to match user preference
    else:
        base_url = settings.antigravity_base_url
        api_key = settings.antigravity_api_key
        model = settings.antigravity_model

    client = AsyncOpenAI(
        api_key=api_key,
        base_url=base_url
    )
    
    try:
        print(f"Attempting to connect to {base_url} with model {model}...")
        response = await client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": "Hello, are you working?"}],
            max_tokens=50
        )
        print("✅ Connection Successful!")
        print(f"Response: {response.choices[0].message.content}")
        return True
    except Exception as e:
        print("❌ Connection Failed")
        print(f"Error: {e}")
        print("\nTroubleshooting:")
        print("1. Ensure Antigravity is running (check port 8045)")
        print("2. Check if the model name is correct (using: gemini-3-flash)")
        print("3. Verify firewall/network settings")
        return False

if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    asyncio.run(verify_connection())
