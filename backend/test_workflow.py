#!/usr/bin/env python3
"""
Test complet du workflow Penta-Agents
"""

import sys
import os
from pathlib import Path

# Add backend to path
sys.path.append(str(Path(__file__).parent))

from services import CVGenerationService
from config import settings

def test_workflow():
    """Test the complete CV generation workflow"""
    
    print("=" * 60)
    print("Test du Workflow Penta-Agents")
    print("=" * 60)
    
    # Vérifier si l'API key est configurée
    if settings.openrouter_api_key == "your_openrouter_api_key_here":
        print("\n❌ ERREUR: API key non configurée")
        print("Modifiez backend/.env avec votre clé OpenRouter")
        return False
    
    # Initialiser le service
    service = CVGenerationService()
    try:
        service.initialize(settings.openrouter_api_key, settings.model)
        print("✓ Service initialisé")
    except Exception as e:
        print(f"❌ Erreur d'initialisation: {e}")
        return False
    
    # Vérifier les documents
    docs = service.get_all_documents()
    if len(docs) == 0:
        print("⚠️  Aucun document disponible")
        print("Ajoutez des documents dans le dossier 'imports' ou via l'API")
        return False
    
    print(f"✓ {len(docs)} documents disponibles")
    
    # Exemple d'offre d'emploi
    job_posting = """
    Recherche: Développeur Fullstack Senior Python/React
    Entreprise: Tech Startup innovante
    Missions:
    - Développement d'applications web avec React et Python
    - Architecture de microservices
    - Gestion d'équipe technique
    - Optimisation de performance
    
    Requis:
    - 5+ ans d'expérience en développement
    - Expertise Python (FastAPI, Django)
    - Expertise React/Next.js
    - Expérience avec Docker et CI/CD
    - Anglais technique
    - Leadership d'équipe
    """
    
    print("\n✓ Test de génération en cours...")
    print("-" * 60)
    
    try:
        response = service.generate_cv(job_posting)
        
        print("\n" + "=" * 60)
        print("RÉSULTATS")
        print("=" * 60)
        
        # CV Data
        print("\n📄 CV Généré:")
        print(f"Score ATS: {response.cv_data.ats_compatibility_score}/100")
        print(f"Résumé: {response.cv_data.summary[:100]}...")
        print(f"Compétences: {', '.join(response.cv_data.skills[:5])}...")
        print(f"Expériences: {len(response.cv_data.experiences)}")
        
        # Verification
        print("\n🔍 Vérification (Auditor):")
        print(f"Score d'évidence: {response.verification.evidence_score:.2f}")
        print(f"Vérifié: {'OUI' if response.verification.verified else 'NON'}")
        if response.verification.missing_evidence:
            print(f"Évidences manquantes: {len(response.verification.missing_evidence)}")
        if response.verification.suspicious_claims:
            print(f"Claims suspectes: {len(response.verification.suspicious_claims)}")
        
        # Missing Info
        print("\n❓ Informations Manquantes (Interrogator):")
        if response.missing_info:
            for info in response.missing_info:
                print(f"  - {info.category} (P{info.priority}): {info.description}")
        else:
            print("  Aucune information manquante détectée")
        
        # ATS Validation
        print("\n🤖 Validation Gatekeeper:")
        print(f"Score: {response.ats_validation.score}/100")
        print(f"Passé: {'OUI' if response.ats_validation.passed else 'NON'}")
        if response.ats_validation.missing_keywords:
            print(f"Mots-clés manquants: {response.ats_validation.missing_keywords[:3]}...")
        if response.ats_validation.recommendations:
            print(f"Recommandations: {len(response.ats_validation.recommendations)}")
        
        # Logs
        print("\n📊 Logs des Agents:")
        for log in response.logs[-5:]:  # Last 5 logs
            status_icon = "✓" if log.status == "completed" else "..." if log.status == "running" else "✗"
            print(f"  [{status_icon}] {log.role}: {log.message}")
        
        # PDF
        if response.generated_pdf_path:
            print(f"\n📄 PDF généré: {response.generated_pdf_path}")
        else:
            print("\n⚠️  PDF non généré (fallback activé)")
        
        print("\n" + "=" * 60)
        print("✅ TEST RÉUSSI")
        print("=" * 60)
        print("\nLe système fonctionne correctement!")
        print("Vous pouvez maintenant utiliser l'interface web.")
        return True
        
    except Exception as e:
        print(f"\n❌ ERREUR lors de la génération: {e}")
        print("\nDétails:")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    success = test_workflow()
    sys.exit(0 if success else 1)
