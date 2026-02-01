#!/usr/bin/env python3
"""
Script d'importation d'exemples pour tester le système
"""

from pathlib import Path
import sys

# Add backend to path
sys.path.append(str(Path(__file__).parent / "backend"))

def create_example_documents():
    """Crée des documents d'exemple pour tester le système"""
    
    examples_path = Path("imports")
    examples_path.mkdir(exist_ok=True)
    
    # Exemple 1: CV actuel
    cv_actuel = """
# EXPÉRIENCE PROFESSIONNELLE

## Développeur Fullstack Senior
TechCorp Solutions | Jan 2022 - Présent
- Développement d'applications web avec React et Node.js
- Mise en place de microservices avec Docker
- Supervision d'une équipe de 5 développeurs
- Réduction de 30% du temps de chargement des pages

## Développeur Backend
Innovate Inc | Juin 2020 - Déc 2021
- Création d'API REST avec Python FastAPI
- Base de données PostgreSQL avec requêtes optimisées
- Mise en place de CI/CD avec GitHub Actions

# COMPÉTENCES
- Python (FastAPI, Django)
- JavaScript (React, Node.js)
- Docker, Kubernetes
- PostgreSQL, MongoDB
- CI/CD, Git
- Anglais courant
"""
    
    # Exemple 2: Lettre de motivation
    lettre_motivation = """
# LETTRE DE MOTIVATION

Je suis très intéressé par le poste de Lead Developer chez votre entreprise.

Au cours de mes 5 années d'expérience, j'ai développé des compétences solides en:
- Architecture logicielle et design patterns
- Gestion d'équipe et mentorat
- Optimisation de performance
- Qualité de code et tests

Mon expérience chez TechCorp m'a permis de:
- Réduire la dette technique de 40%
- Augmenter la couverture de test à 85%
- Former 3 juniors qui sont devenus développeurs intermédiaires

Je parle couramment français et anglais.

# PROJETS PERSONNELS
- Site e-commerce open-source (2000+ étoiles GitHub)
- Bibliothèque de composants React
- Blog technique sur l'architecture logicielle
"""
    
    # Exemple 3: Résumé de projets
    projets = """
# PROJETS RÉCENTS

## Plateforme E-commerce
Rôle: Architecte technique
Technos: Python, React, PostgreSQL, AWS
- 1000+ clients actifs
- 99.9% uptime
- Équipe de 8 personnes

## API de gestion
Rôle: Lead Developer
Technos: FastAPI, Celery, Redis
- 1M+ requêtes/jour
- Temps de réponse < 50ms
- Déploiement automatique

# CERTIFICATIONS
- AWS Certified Solutions Architect
- Certified Kubernetes Administrator
- Scrum Master Certification
"""
    
    files = [
        ("cv_actuel.txt", cv_actuel),
        ("lettre_motivation.txt", lettre_motivation),
        ("projets.txt", projets),
    ]
    
    for filename, content in files:
        filepath = examples_path / filename
        if not filepath.exists():
            filepath.write_text(content.strip())
            print(f"✓ Créé: {filepath}")
        else:
            print(f"✓ Existe déjà: {filepath}")
    
    print("\nLes documents d'exemple sont dans le dossier 'imports'.")
    print("Vous pouvez les modifier ou ajouter les vôtres.")

def create_import_script():
    """Crée un script pour importer un document"""
    script = """#!/usr/bin/env python3
# import_document.py - Importer un document dans le système

import sys
from pathlib import Path

# Add backend to path
sys.path.append(str(Path(__file__).parent / "backend"))

from vector_db import VectorStore, EmbeddingGenerator
from config import settings

def import_document(filepath: str):
    \"\"\"Importer un document dans la base vectorielle\"\"\"
    # Vérifier si l'API key est configurée
    import os
    from dotenv import load_dotenv
    load_dotenv()
    
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key or api_key == "your_openrouter_api_key_here":
        print("❌ ERREUR: OPENROUTER_API_KEY non configurée dans backend/.env")
        return
    
    # Lire le document
    path = Path(filepath)
    if not path.exists():
        print(f"❌ Fichier introuvable: {filepath}")
        return
    
    content = path.read_text(encoding='utf-8')
    
    # Initialiser les services
    vector_store = VectorStore(settings.storage_path)
    embedding_generator = EmbeddingGenerator(api_key)
    
    # Chunk le texte
    chunks = embedding_generator.chunk_text(content)
    print(f"📄 Document: {path.name}")
    print(f"📊 Chunks: {len(chunks)}")
    
    # Générer embeddings et stocker
    from models import UploadDocument
    import uuid
    
    document = UploadDocument(
        id=str(uuid.uuid4()),
        filename=path.name,
        content=content,
        chunks=chunks
    )
    
    for chunk in chunks:
        embedding = embedding_generator.generate(chunk)
        vector_store.add_document(document, embedding)
    
    # Sauvegarder
    vector_store.save_index()
    
    print(f"✅ Document importé avec succès!")
    print(f"📁 Dossier: {path.absolute()}")
    print(f"📊 Total documents dans le système: {len(vector_store.get_all_documents())}")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python import_document.py <fichier>")
        sys.exit(1)
    
    import_document(sys.argv[1])
"""
    
    import_script_path = Path("import_document.py")
    import_script_path.write_text(script)
    import_script_path.chmod(0o755)
    print(f"✓ Créé: {import_script_path}")

if __name__ == "__main__":
    print("=" * 60)
    print("Configuration des exemples - AI-Native CV Generator")
    print("=" * 60)
    print()
    
    create_example_documents()
    print()
    create_import_script()
    
    print("\n" + "=" * 60)
    print("PROCHAINES ÉTAPES:")
    print("1. Modifier backend/.env avec votre clé API OpenRouter")
    print("2. Lancer le backend: cd backend && python main.py")
    print("3. Lancer le frontend: cd frontend && npm run dev")
    print("4. Ouvrir http://localhost:3000")
    print("=" * 60)
