from fastapi.testclient import TestClient
from api import app
from config import settings
import os
from dotenv import dotenv_values

os.environ["PROVIDER"] = "openrouter"
settings.provider = "openrouter"

client = TestClient(app)

def test_get_settings():
    response = client.get("/settings")
    assert response.status_code == 200
    data = response.json()
    assert "provider" in data
    assert "openrouter_api_key" in data
    assert "antigravity_api_key" in data

def test_post_settings_valid_antigravity():
    response = client.post("/settings", data={"provider": "antigravity", "model": "g-3-flash"})
    assert response.status_code == 200
    
    # Check .env physical file
    env_vars = dotenv_values(".env")
    assert env_vars.get("PROVIDER") == "antigravity"
    assert env_vars.get("MODEL") == "g-3-flash"

def test_post_settings_invalid_antigravity():
    response = client.post("/settings", data={"provider": "antigravity", "model": "invalid-model"})
    assert response.status_code == 400
    assert "Model non autorisé pour antigravity" in response.json()["detail"]

if __name__ == "__main__":
    test_get_settings()
    test_post_settings_valid_antigravity()
    test_post_settings_invalid_antigravity()
    print("All tests passed!")
