<div align="center">

# AI-Native CV

**Plateforme de candidature augmentée par l'IA**

[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=flat-square&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![License: MIT](https://img.shields.io/badge/Licence-MIT-yellow?style=flat-square)](LICENSE)
[![Status](https://img.shields.io/badge/Statut-En%20développement%20actif-brightgreen?style=flat-square)]()

*Générez des CV optimisés ATS, chassez les offres d'emploi et gérez vos candidatures*

</div>

---

## Le Projet en une phrase
La recherche d'emploi moderne est devenue une bataille d'algorithmes (les ATS - Applicant Tracking Systems). Ce projet est né d'un besoin personnel : automatiser la fastidieuse tâche d'adaptation du CV à chaque offre, tout en gardant un contrôle strict sur la véracité des informations (grâce à l'IA et au RAG) pour passer les filtres de recrutement.

---

## Aperçu

<div align="center">
  <img src="assets/Home.png" alt="Tableau de bord principal" width="100%"/>
  <p><i>Tableau de bord avec 7 modules intégrés pour couvrir tout le cycle de candidature</i></p>
</div>

<br/>

<div align="center">
  <table>
    <tr>
      <td align="center" width="50%">
        <img src="assets/GénérateurDeCVVide.png" alt="Générateur de CV" width="100%"/>
        <p><i>Générateur de CV, interface principale</i></p>
      </td>
      <td align="center" width="50%">
        <img src="assets/GénérateurDeCVArchive.png" alt="CV généré avec score ATS" width="100%"/>
        <p><i>Résultat avec score de compatibilité ATS</i></p>
      </td>
    </tr>
    <tr>
      <td align="center" width="50%">
        <img src="assets/AssistantIA.png" alt="Assistant IA de profil" width="100%"/>
        <p><i>Assistant IA, construction de profil par conversation</i></p>
      </td>
      <td align="center" width="50%">
        <img src="assets/ChasseurEmploi.png" alt="Chasseur d'emploi" width="100%"/>
        <p><i>Chasseur d'Emploi, agrégateur d'offres locales</i></p>
      </td>
    </tr>
    <tr>
      <td align="center" width="50%">
        <img src="assets/DossierCheckerRempli.png" alt="Vérificateur de Dossier" width="100%"/>
        <p><i>Vérificateur de Dossier, analyse complète de candidature</i></p>
      </td>
      <td align="center" width="50%">
        <img src="assets/SuiviDesCandidature.png" alt="Suivi des Candidatures" width="100%"/>
        <p><i>Suivi des Candidatures, tableau de bord de pilotage</i></p>
      </td>
    </tr>
  </table>
</div>

---

## Modules

| Module | Description | Statut |
|--------|-------------|--------|
| **Architecte de Profil** | Gestionnaire de profil multi-onglets + Assistant IA conversationnel | Ok |
| **Générateur de CV** | Pipeline multi-agents ATS-optimisé avec aperçu PDF en temps réel | Ok |
| **Chasseur d'Emploi** | Agrégateur local d'offres (scraper JobRoom) + pont vers le générateur | Ok |
| **Suivi des Candidatures** | Tracker Kanban avec fiche détaillée, import .eml et conseil IA | Ok |
| **Vérificateur de Dossier** | Analyse croisée CV + lettre de motivation + doc vs offre d'emploi | Ok |
| **Studio de Modèles** | Sélection de templates CV prédéfinis | WIP |
| **Coach d'Entretien** | Simulation et entraînement aux entretiens | WIP |

---

### Pipeline de Génération & Feedback (Architecture Multi-Agents)

Plutôt que d'utiliser un seul prompt géant qui risque d'halluciner, l'application utilise une architecture multi-agents. Chaque agent IA a un rôle strict (Stratège, Rédacteur, Vérificateur) pour garantir que le CV final est précis, honnête par rapport au profil, et optimisé pour l'offre.

```
Offre d'emploi + Profil + RAG (FAISS éphémère)
        │
        ▼
┌─────────────────┐     ┌────────────────┐     ┌──────────────────┐
│  1. Architecte  │────▶│  2. Rédacteur  │────▶│   3. Auditeur    │
│  (Stratège)     │     │  (CV Writer)   │     │  (Fact-checker)  │
│  Produit un     │     │  Produit un    │     │  Vérifie chaque  │
│  Blueprint      │     │  JSON Resume   │     │  affirmation vs  │
└─────────────────┘     └────────────────┘     │  sources RAG     │
                                               └────────┬─────────┘
                                                        │
                                                        ▼
                                               ┌──────────────────┐
                                               │ 4. Interrogateur │
                                               │ (Gap detector)   │
                                               │ Pose questions   │
                                               │ si lacunes ≥ 3   │
                                               └────────┬─────────┘
                                                        │
┌───────────────────────────────────────────────────────┤
│ Si questions répondues, Phase 2 :                     │
│                                                       ▼
│                                              ┌──────────────────┐
│                                              │  2. Rédacteur    │
│                                              │  (Re-run)        │
│                                              └────────┬─────────┘
│                                                       │
│                                                       ▼
│                                              ┌──────────────────┐
│                                              │  5. Gardien ATS  │
│                                              │  (Gatekeeper)    │
│                                              │  Score pondéré   │
│                                              └────────┬─────────┘
│                                                       │
│                                                       ▼
│                                              ┌──────────────────┐
│                                              │  6. Interviewer  │
│                                              │  (Feedback loop) │
│                                              │  Suggère MàJ     │
│                                              │  du profil       │
│                                              └─────────┬────────┘
│                                                        │
└────────────────────────────────────────────────────────┘
                                                         ▼
                                                    PDF final
```

### Agents Standalone (2 agents indépendants)

| Agent | Rôle | Utilisé dans |
|-------|------|--------------|
| **CVParser** | Extrait le profil au format JSON depuis un PDF/TXT uploadé | `POST /profile/parse-cv` |
| **Dossier Checker** | Analyse croisée du dossier (CV + Lettre + Docs) vs offre | `POST /dossier-check` |

*(Note: L'agent **Interviewer** est également utilisé en mode standalone comme Chat Agent pour la construction de profil par conversation et l'analyse du suivi des candidatures).*

---

## Architecture Technique

### Backend — Python 3.12+ / FastAPI

| Composant | Technologie | Rôle |
|-----------|-------------|------|
| API REST | **FastAPI** + Pydantic | Routes, validation stricte (`extra='forbid'`) |
| Orchestration LLM | **Instructor** + OpenRouter | Retours JSON structurés garantis |
| Base de Connaissances | **FAISS** (RAG éphémère) | Recherche vectorielle sur documents (reset à chaque génération) |
| Génération PDF | **Typst** (fallback: Playwright → WeasyPrint) | Rendu typographique de précision |
| Base de Données | **SQLite avec FTS5** | Stockage local intégral et recherche ultra-rapide des offres (Full-Text Search). |
| Scraper | **Playwright** stealth + APScheduler | Collecte autonome des offres JobRoom via `scrapers/jobroom_scraper.py` |
| Cache | **TTLCache** | Mise en cache des réponses LLM (utilisé uniquement dans `agents.py`) |

### Frontend — Next.js 15 / React 19

| Composant | Technologie | Rôle |
|-----------|-------------|------|
| Framework | **Next.js 15** (App Router) + TypeScript | Routing, SSR |
| UI | **Shadcn/ui** + **Tailwind CSS 3** | Composants accessibles basés sur Radix |
| State | **Zustand** (slices par domaine) | État global via persist middleware (profil, chat, compass) |
| PDF | **react-pdf** | Viewer intégré pour les CV générés |

---

## Installation

### Prérequis

- Python **3.12+**
- Node.js **18+**
- Une clé API **[OpenRouter](https://openrouter.ai)** ou **[Antigravity](https://antigravity.ai)**

### Scripts d'Installation et de Démarrage

Pour simplifier l'installation et le lancement, des scripts sont fournis à la racine du projet :

- **Installation** : Lancez `install.bat` (Windows) ou `bash install.sh` (Linux/macOS) pour configurer automatiquement le backend, le frontend, et les dépendances (y compris Playwright).
  > **Note :** Après l'installation, n'oubliez pas de créer et configurer votre fichier `.env` dans le dossier `backend` (en vous basant sur `.env.example`) avec votre clé API (ex: `OPENROUTER_API_KEY=sk-...`).

- **Démarrage** : 
  - Lancez `demarrer.bat` pour démarrer le serveur Backend.
  - Lancez `lancer_frontend.bat` pour démarrer l'interface web (Frontend).

---

## Utilisation

### Construire son Profil

Accédez à l'**Architecte de Profil** et remplissez vos informations en utilisant l'une des deux approches :

- **Formulaire classique** — Remplissage des différents blocs (Perso, Expériences, Formation, etc.)
- **Assistant IA** — Racontez votre parcours en langage naturel à l'Agent `Interviewer`. Le profil (`storage/profile.json`) reste le point de vérité (Source of Truth) et n'est modifié que si vous acceptez l'ajout via la boucle de validation.

Déposez vos documents personnels (CV existants) dans la **Bibliothèque de Documents**. Ils seront indexés par le RAG pour nourrir l'IA.

Définissez également vos préférences dans le module carrière (Career Compass) : postes visés, salaires, conditions et éléments rédhibitoires.

### Générer un CV

Depuis le **Générateur de CV**, collez simplement le texte de l'offre d'emploi qui vous intéresse. L'Agent `Architecte` se charge de comprendre l'angle stratégique, le nom du poste et l'entreprise cible.

Une fois la génération lancée, vous pouvez suivre le travail des agents en temps réel. Si le système juge qu'il manque des informations déterminantes pour coller à l'offre, l'Agent `Interrogateur` suspendra la création pour vous poser directement des questions. Dès que vous répondez, la génération reprend, produisant un PDF final sur-mesure évalué par l'Agent `Gatekeeper` avec un **Score ATS Pondéré**.

### Vérifier son Dossier

Le **Vérificateur de Dossier** analyse de façon autonome votre CV et votre lettre de motivation face à une offre. Il vous retourne :
- Les critères validés ✅ / échoués ❌
- Les priorités de modification (HIGH/MEDIUM)
- L'audit des pièces manquantes

### Suivre ses Candidatures

Le **Suivi des Candidatures** conserve toutes vos postulations au sein d'un tableau thématique organisé selon leur statut d'avancement. Des fonctionnalités uniques incluent la possibilité de glisser-déposer des threads d'emails (`.eml`) pour chaque candidature, et d'obtenir des conseils par IA personnalisés pour vos relances et suivis.

---

<div align="center">

Fait par **Marco Vlajković** - Genève, Suisse  
[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=flat-square&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/marco-vlajkovic/)

</div>