# AI CV Generator

## À propos du projet

AI CV Generator est une solution d'ingénierie logicielle conçue pour automatiser la création de CV hautement optimisés pour les systèmes de suivi des candidatures (ATS). Contrairement aux solutions SaaS conventionnelles, cette application privilégie une approche "Local-First", garantissant une souveraineté totale des données utilisateur.

L'architecture repose sur un système multi-agents sophistiqué (Penta-Agents) où cinq entités spécialisées collaborent pour analyser, rédiger, auditer et valider le contenu produit. Cette approche permet de dépasser les limitations des modèles de langage génériques en segmentant la tâche complexe de rédaction de CV en sous-tâches spécialisées, augmentées par une base de connaissances personnelle (RAG).

## 📸 Aperçu

<div align="center">
  <img src="assets/HomePage.png" alt="Tableau de bord" width="100%"/>
  <p><i>Tableau de bord principal</i></p>
  <br/>
  
  <img src="assets/Profil.png" alt="Gestion du Profil" width="100%"/>
  <p><i>Interface de gestion du profil</i></p>
  <br/>

  <img src="assets/GenerationDeCV.png" alt="Génération de CV" width="100%"/>
  <p><i>Processus de génération de CV via l'IA</i></p>
</div>

## Architecture Technique

Le système est construit sur une stack technologique moderne, privilégiant la performance, la modularité et la maintenabilité.

### Backend (Python 3.12+)
Le cœur du système est une API RESTful développée avec **FastAPI**, choisie pour ses performances asynchrones et sa validation stricte des données via Pydantic.
- **Orchestration IA** : Utilisation de la librairie **Instructor** pour imposer des retours JSON structurés aux modèles de langage (via OpenRouter), garantissant une intégrité des données critique pour le traitement en aval.
- **Base de Connaissances (RAG)** : Implémentation de **FAISS** pour le stockage et la recherche vectorielle des documents utilisateur, permettant une récupération contextuelle précise des compétences et expériences.
- **Génération de Documents** : Moteur de génération hybride utilisant **Typst** pour un rendu typographique de précision, avec un mécanisme de bascule (fallback) vers WeasyPrint.

### Frontend (Next.js 14)
L'interface utilisateur est développée avec **Next.js 14** (App Router) et TypeScript, assurant une expérience utilisateur réactive et robuste.
- **Composants UI** : Utilisation de **Shadcn/ui** et **Tailwind CSS** pour une interface sobre, professionnelle et accessible.
- **Communication Temps Réel** : Système de feedback visuel permettant de suivre en direct le processus de réflexion et d'exécution des agents.

### Le Système Penta-Agents
L'unicité de ce projet réside dans son pipeline de traitement séquentiel et itératif :

1.  **L'Architecte (Ex-Analyst)** : Responsable de la stratégie. Il analyse l'offre d'emploi pour en extraire les compétences clés, la culture d'entreprise et définir l'angle d'attaque du CV.
2.  **Le Rédacteur (Writer)** : Exécute la stratégie en rédigeant le contenu. Il s'appuie sur le profil structuré de l'utilisateur et les documents ingérés pour produire un JSON Resume complet.
3.  **L'Auditeur (Auditor)** : Agent hostile chargé du contrôle qualité. Il vérifie la véracité des affirmations générées par rapport aux documents sources (RAG) et valide la conformité avec la stratégie de l'Architecte.
4.  **L'Interrogateur (Interrogator)** : Agent de résolution de conflits. En cas de manque de preuves ou d'incohérences relevées par l'Auditeur, il formule des questions précises à l'utilisateur pour combler les lacunes.
5.  **Le Gardien (Gatekeeper)** : Simulateur d'ATS. Il analyse le rendu final (PDF) pour s'assurer que le formatage et les mots-clés sont lisibles par les algorithmes de recrutement standards.

## Installation et Déploiement

Ce projet est conçu pour être exécuté dans un environnement local pour garantir la confidentialité des données.

### Pré-requis
- Python 3.12 ou version ultérieure
- Node.js 18 ou version ultérieure
- Une clé API OpenRouter valide

### Configuration du Backend

1.  Naviguez vers le répertoire `backend` :
    ```bash
    cd backend
    ```

2.  Initialisez l'environnement virtuel Python :
    ```bash
    python -m venv venv
    # Activation sous Windows
    venv\Scripts\activate
    # Activation sous Linux/macOS
    source venv/bin/activate
    ```

3.  Installez les dépendances nécessaires :
    ```bash
    pip install -r requirements.txt
    ```

4.  Configurez les variables d'environnement en créant un fichier `.env` à la racine du dossier backend :
    ```env
    OPENROUTER_API_KEY=votre_cle_api
    MODEL=anthropic/claude-3.5-sonnet
    ```

5.  Démarrez le serveur API :
    ```bash
    python main.py
    ```

### Configuration du Frontend

1.  Naviguez vers le répertoire `frontend` :
    ```bash
    cd frontend
    ```

2.  Installez les dépendances Node.js :
    ```bash
    npm install
    ```

3.  Lancez le serveur de développement :
    ```bash
    npm run dev
    ```

L'application sera accessible via votre navigateur à l'adresse `http://localhost:3000`.

## Manuel d'Utilisation

1.  **Initialisation du Profil** : Lors de la première utilisation, accédez aux paramètres pour valider votre configuration API et définir le modèle d'IA souhaité.
2.  **Ingestion de Données** : Déposez vos documents de référence (CVs précédents, lettres de recommandation, notes de projet) dans le dossier `imports` ou via l'interface dédiée. Le système procèdera à leur indexation vectorielle automatique.
3.  **Génération de Candidature** :
    - Saisissez le texte de l'offre d'emploi dans l'espace dédié.
    - (Optionnel) Ajoutez des directives contextuelles spécifiques.
    - Lancez le processus de génération.
4.  **Supervision** : Suivez l'exécution des agents via la console de logs intégrée.
5.  **Finalisation** : Une fois le processus terminé, examinez le rapport de l'Auditeur et téléchargez le document final au format PDF.

## Sécurité et Confidentialité

La confidentialité est un pilier fondamental de cette architecture. Aucune donnée personnelle n'est stockée sur un serveur distant. Les interactions avec les modèles de langage via OpenRouter sont les seules instances où des données transitent vers l'extérieur, et ce, sous votre contrôle exclusif via votre propre clé API. Le code source est entièrement ouvert et auditable.

## Contribution

Ce projet est ouvert aux contributions techniques. Veuillez soumettre vos propositions via des Pull Requests détaillées, en respectant les conventions de code établies (Typage strict, documentation, tests unitaires).

## Licence

Distribué sous la licence MIT.

---

**Marco Vlajkovic**