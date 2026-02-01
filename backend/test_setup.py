# Test de configuration
import sys
from pathlib import Path

def test_imports():
    """Teste que tous les imports fonctionnent"""
    try:
        import config
        print("✓ config import OK")
        import models
        print("✓ models import OK")
        import agents
        print("✓ agents import OK")
        import vector_db
        print("✓ vector_db import OK")
        import pdf_generator
        print("✓ pdf_generator import OK")
        import services
        print("✓ services import OK")
        import api
        print("✓ api import OK")
        return True
    except Exception as e:
        print(f"✗ Import failed: {e}")
        return False

def test_environment():
    """Teste la configuration environment"""
    try:
        from config import settings
        print(f"✓ Settings loaded: model={settings.model}")
        if settings.openrouter_api_key == "your_openrouter_api_key_here":
            print("⚠️  WARNING: API key not configured")
            return False
        return True
    except Exception as e:
        print(f"✗ Settings failed: {e}")
        return False

def test_storage():
    """Teste les dossiers de stockage"""
    from config import settings
    
    storage_path = Path(settings.storage_path)
    imports_path = Path(settings.imports_path)
    exports_path = Path(settings.exports_path)
    
    for path, name in [(storage_path, "storage"), (imports_path, "imports"), (exports_path, "exports")]:
        if not path.exists():
            print(f"✗ Dossier {name} manquant: {path}")
            return False
        print(f"✓ Dossier {name} OK")
    
    return True

def main():
    print("=" * 50)
    print("Test de Configuration - AI-Native CV Generator")
    print("=" * 50)
    print()
    
    tests = [
        ("Imports Python", test_imports),
        ("Configuration environnement", test_environment),
        ("Stockage", test_storage),
    ]
    
    results = []
    for name, test_func in tests:
        print(f"\n{name}:")
        try:
            result = test_func()
            results.append(result)
        except Exception as e:
            print(f"✗ Erreur: {e}")
            results.append(False)
    
    print("\n" + "=" * 50)
    if all(results):
        print("✓ Tous les tests passent !")
        print("Vous pouvez lancer le serveur: python main.py")
    else:
        print("✗ Certains tests ont échoué")
        print("Vérifiez la configuration")
    print("=" * 50)

if __name__ == "__main__":
    main()
