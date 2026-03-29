# AI-Native CV Generator — Agent Guide

> **Purpose**: This file is the single source of truth for any AI Agent (or developer) working in this codebase. It maps the real structure, the actual agents, the real endpoints, and the data flow. Last verified against the codebase on 2026-03-24.

---



## 🚨 Rules for AI Agents

**Critical invariants and rules that MUST NOT be violated:**

1. **Profile is Immutable by AI:** The AI NEVER writes directly to `storage/profile.json`. Propose `SuggestedChange` objects; the frontend merges and calls `PUT /profile`.
2. **Ephemeral RAG:** The FAISS index (`storage/vectors/`) is ALWAYS wiped entirely at the start of each `POST /generate-cv` run. It does not persist across generations.
3. **History is Read-Only:** The `cv_history` SQLite table is an immutable snapshot of a generation. It is NEVER updated or synced with subsequent profile changes.
4. **Strict Schema Constraints:** `UserProfile` and `CareerPreferences` use `extra='forbid'`. Unknown fields (like the deprecated `target_cantons`) will trigger 422 errors. `target_locations` is the canonical field.
5. **No Model Registry Tinkering:** Do NOT add, remove, or rename models in `frontend/components/ui/SettingsModal.tsx` hardcoded arrays without updating this document.
6. **Raw PDF Text is Sacrosanct:** The `raw_pdf_text` extracted by `pypdf` bypasses the LLM processing completely and must remain intact.
7. **`PentaAgentsSystem` is a legacy name:** Do NOT rename this class or its attributes. It instantiates 6 pipeline agents + 2 standalone agents (8 total). The name is kept for backward compatibility.
8. **No Authentication:** This API is designed for local single-user use only. Do NOT add auth middleware without explicit instruction.
9. **`sessionStorage` Cross-Page Coupling:** The `superapp_pending_job_text` key in session storage bridges the Job Hunter scraper and CV Generator. Do NOT rename or alter this key without updating both modules.

## 🗣️ Language Convention

This project intentionally mixes **English** and **French**. This is NOT a bug.
- **English**: Code, variable names, documentation, API responses (keys), database schema.
- **French**: Enums values (e.g., `ApplicationStatus.SANS_REPONSE`, `ApplicationStatus.ENTRETIEN`, `ApplicationStatus.OFFRE`, `ApplicationStatus.REFUSE`, `ApplicationStatus.RELANCE`), UI labels, LLM prompts, and generated content for the user.

**Rule**: Do NOT attempt to "translate" or unify the codebase into a single language. Keep the split exactly as it is.

---

## 📑 Table of Contents

- [📁 Project Structure](#-project-structure)
- [🧠 Agent System](#-agent-system)
- [📊 API Endpoints](#-api-endpoints)
- [🔧 Configuration](#-configuration)
- [🚀 Essential Commands](#-essential-commands)
- [👤 Data Model: UserProfile](#-data-model-userprofile)
- [🏛️ Frontend State Management](#️-frontend-state-management)
- [🏗️ Tech Stack](#️-tech-stack)
- [💡 Troubleshooting](#-troubleshooting)
- [🔄 Key Workflows](#-key-workflows)
- [🗺️ Career Compass](#️-career-compass)
- [🛠️ Common Tasks](#️-common-tasks)
- [🚧 Known Gaps / Planned Work](#-known-gaps--planned-work)

## 📂 Project Structure

```
ProjectPostulationAuto/
├── backend/                    # Python 3 · FastAPI · async
│   ├── main.py                 # Entry point (uvicorn launcher)
│   ├── api.py                  # All FastAPI route handlers
│   ├── agents.py               # 8 Agent classes + PentaAgentsSystem orchestrator
│   ├── services.py             # CVGenerationService: workflow glue + dedup filter
│   ├── models.py               # Pydantic models: UserProfile, CVData, SuggestedChange, Blueprints...
│   ├── config.py               # Settings (pydantic-settings, reads .env)
│   ├── prompt_loader.py        # Loads .txt prompts from prompts/ dir
│   ├── vector_db.py            # FAISS vector store + EmbeddingGenerator (RAG)
│   ├── pdf_generator.py        # TypstPDFGenerator: HTML→PDF via Playwright, Typst fallback
│   ├── database.py             # SQLite helpers: suspended sessions + document library CRUD + orphan sync + application tracker CRUD
│   ├── database_setup.py       # DB schema init + migrations (cv_history, suspended_sessions, document_library, applications)
│   ├── cache_tool.py           # TTLCache wrapper — used for LLM response caching in agents.py ONLY
│   ├── jobs_database.py        # SQLite DAL for storage/jobs.db (Job Hunter — FTS5, WAL mode)
│   ├── alternative_pdf_generator.py  # Fallback if both Playwright and Typst fail
│   ├── scrapers/               # Autonomous data collectors (run independently from FastAPI)
│   │   ├── jobroom_scraper.py  # Swiss JobRoom public API scraper (CLI script)
│   │   ├── extractor.py        # Standalone HTML extraction (shared by API + CLI)
│   │   └── debug_extractor.py  # CLI debug harness for extractor (argparse)
│   ├── scripts/                # Maintenance & audit utilities
│   │   └── audit_job_hunter.py # Standalone audit: verifies DB schema + API health
│   ├── tests/                  # All test files (unit & integration)
│   │   └── test_job_hunter_e2e.py  # E2E tests: FTS5 search, extraction, scraper logging
│   ├── prompts/                # 8 prompt files (one per agent persona)
│   │   ├── architect_persona.txt     # Strategist (Blueprint)
│   │   ├── writer_persona.txt        # CV Writer
│   │   ├── auditor_persona.txt       # Fact-checker
│   │   ├── interrogator_persona.txt  # Missing-info detector
│   │   ├── gatekeeper_prompt.txt     # ATS validator (weighted scoring)
│   │   ├── interviewer_persona.txt   # Profile Architect (Chat Agent) ← most active
│   │   ├── cv_parser_persona.txt     # CV-to-JSON parser
│   │   └── dossier_checker_persona.txt  # Dossier Checker (application analysis)
│   ├── templates/              # Jinja2 HTML templates for PDF rendering
│   └── requirements.txt
│
├── frontend/                   # Next.js 15 · React 19 · Tailwind CSS 3 · TypeScript
│   ├── app/                    # Next.js app router root
│   ├── apps/                   # Feature pages (each has page.tsx)
│   │   ├── profile/            # Profile Architect (split-screen: Chat + Dashboard)
│   │   ├── cv-generator/       # CV generation from Job Posting
│   │   ├── job-hunter/         # Job search aggregator
│   │   │   └── tracker/        # Application Tracker page
│   │   └── dossier-checker/    # Dossier Checker (application dossier analysis)
│   ├── components/
│   │   ├── Sidebar.tsx         # Main navigation (contains AI Settings trigger)
│   │   ├── DocumentManager.tsx # Document upload/manage UI (Drawer/Dialog)
│   │   ├── AtsMatrixView.tsx   # ATS keyword matrix + weighted scoring UI
│   │   ├── AtsRawScanner.tsx   # Raw PDF text viewer (with data-source badge)
│   │   ├── FetchInterceptor.tsx# Global API interceptor (with Sonner Toasts)
│   │   ├── CVHistoryPanel.tsx  # History list + hydration panel
│   │   ├── CVSuggestionToast.tsx  # Feedback Loop suggestion toast
│   │   ├── TrackerProposalToast.tsx  # Post-generation toast: propose tracking the application
│   │   ├── HorizontalAgentStepper.tsx  # Real-time SSE progress steps
│   │   ├── InterrogatorModal.tsx  # Two-Step questions modal
│   │   ├── JobInput.tsx        # Job posting text input + PDF upload
│   │   ├── tracker/            # Application Tracker components
│   │   │   ├── ApplicationDetailSheet.tsx  # Side-panel detail/edit sheet (Radix Dialog)
│   │   │   ├── DocumentViewer.tsx          # PDF viewer for generated CVs (react-pdf)
│   │   │   ├── EmailTimeline.tsx           # Chronological email thread display
│   │   │   ├── EmailDropzone.tsx           # Drag-and-drop .eml file upload zone
│   │   │   ├── TrackerAIAdviceModal.tsx    # AI analysis modal (reuses ProposalCardUI)
│   │   │   ├── TrackerCreateModal.tsx      # Manual application creation modal (Radix Dialog)
│   │   │   └── TrackerEditModal.tsx        # Manual application edit modal (Radix Dialog)
│   │   ├── profile/            # Profile page components
│   │   │   ├── index.tsx              # Barrel export
│   │   │   ├── ProfileAIAssistant.tsx # Thin shell — layout only (imports useProfileChat + ProposalCardUI)
│   │   │   ├── useProfileChat.ts      # Custom hook: chat state, send/accept/reject logic, profile merge
│   │   │   ├── proposal/
│   │   │   │   ├── types.ts           # Shared types (ProposalType, ProposalCard, Message), TYPE_CONFIG, pure helpers
│   │   │   │   └── ProposalCardUI.tsx # Proposal card rendering (renderCardContent, accept/reject buttons)
│   │   │   ├── CareerWidgets.tsx      # Career Compass UI (salary, positions, locations, deal-breakers)
│   │   │   ├── SkillHunterChat.tsx    # Skill discovery chat
│   │   │   ├── AIReadinessWidget.tsx  # Profile completeness gauge
│   │   │   ├── DocScannerWidget.tsx   # Document scanner widget
│   │   │   ├── LastCVWidget.tsx       # Last CV dashboard widget
│   │   │   ├── ProfilePersonalInfo.tsx
│   │   │   ├── ProfileExperiences.tsx
│   │   │   ├── ProfileEducation.tsx
│   │   │   ├── ProfileSkillsLanguages.tsx
│   │   │   └── ProfileProjectsHobbies.tsx
│   │   └── ui/                 # Shared primitives (Radix-based)
│   │       └── SettingsModal.tsx      # AI Settings modal (provider + model selector)
│   ├── hooks/
│   │   ├── useAutoSave.ts      # Debounced auto-save for profile (with Pre-save Validation, beforeunload listener, and keepalive: true on unmount)
│   │   └── useAgentStream.ts   # SSE consumer for pipeline events
│   ├── stores/                 # Zustand — Slices architecture
│   │   ├── useAppStore.ts      # Combined store — merges 5 slices via persist middleware
│   │   ├── types.ts            # Slice interfaces: ProfileSlice, CompassSlice, ChatSlice, CvGenSlice, TrackerSlice
│   │   └── slices/
│   │       ├── createProfileSlice.ts   # Documents, skills, interviews
│   │       ├── createCompassSlice.ts   # CareerCompassData preferences
│   │       ├── createChatSlice.ts      # Pending suggestions, accept/reject/clear
│   │       ├── createCvGenSlice.ts     # CV generation session state
│   │       └── createTrackerSlice.ts   # Application Tracker state (NOT persisted to localStorage)
│   ├── types/
│   │   ├── cv-generator.ts     # Shared frontend types (SuggestedChange, etc.)
│   │   └── application-tracker.ts  # Application, ApplicationCreate, ApplicationUpdate, ApplicationStatus
│   └── lib/
│       └── utils.ts            # Utility functions (cn(), etc.)
│
├── storage/                    # Runtime data (gitignored)
│   ├── vectors/                # FAISS index + documents.pkl  ← EPHEMERAL (wiped each CV run)
│   ├── library/                # Persistent Document Library files (named <md5>.<ext>)
│   ├── jobs.db                 # Job Hunter listings database (WAL mode, FTS5) ← separate from cv_generator.db
│   └── profile.json            # User Profile — Source of Truth (NEVER mutated by AI directly)
├── imports/                    # Uploaded documents (PDF/TXT/MD)
├── exports/                    # Generated CV PDFs
│
├── install.bat / install.sh    # Setup scripts
├── demarrer.bat                # Quick-start (backend)
├── lancer_frontend.bat         # Quick-start (frontend)
└── AGENTS.md                   # ← You are here
```

---

## 🧠 Agent System (8 Agent Classes — 6 Active in CV Pipeline)

The codebase calls it "Penta-Agents" but actually instantiates **6 agents** in `PentaAgentsSystem.__init__` (the 7th, `CVParserAgent`, and 8th, `DossierCheckerAgent`, are standalone):

| # | Agent Class | Attribute | Prompt File | Role | Used In |
|---|-------------|-----------|-------------|------|---------:|
| 1 | `ArchitectAgent` | `self.analyst` | `architect_persona.txt` | **Strategist** — Analyzes job posting → outputs `CVBlueprint` (strategic angle, section directives, keyword clustering). Also checks Career Compass alignment (`alignment_warnings`). **Extracts `job_title` (exact post title) and `company` (hiring company name) directly from the job posting text — these fields are stored in the `CVBlueprint` and persisted in the `cv_history` SQLite table at the end of each generation run.** | CV Generation |
| 2 | `WriterAgent` | `self.writer` | `writer_persona.txt` | **Content Creator** — Takes Blueprint + Profile + Evidence → writes structured `WriterCVOutput` (JSON Resume). Applies tone from Career Compass (`tone_preference`). Re-run in Phase 2 if user answers Interrogator questions. | CV Generation |
| 3 | `AuditorAgent` | `self.auditor` | `auditor_persona.txt` | **Fact-Checker** — Compares CV content against source docs + Blueprint compliance → `VerificationResult` (includes `blueprint_compliance` score) | CV Generation |
| 4 | `InterrogatorAgent` | `self.interrogator` | `interrogator_persona.txt` | **Gap Detector** — Identifies missing info → `List[MissingInformation]`. If priority ≥ 3 items exist, pipeline **suspends** and returns questions to the user. | CV Generation |
| 5 | `GatekeeperAgent` | `self.gatekeeper` | `gatekeeper_prompt.txt` | **Weighted ATS Simulator** — Validates the final PDF in Phase 2. Receives 5 inputs: `pdf_text` (full pypdf extraction), `job_keywords` (from Blueprint), `cv_data` (JSON), `user_profile` (live profile JSON), `job_text` (full offer text). Produces a `GatekeeperValidation` (LLM) which is then transformed Python-side into a full `ATSValidation`. See **Weighted ATS Score** section below. | CV Generation (Phase 2 only) |
| 6 | `InterviewerAgent` | `self.interviewer` | `interviewer_persona.txt` | **Profile Architect** — (a) Chat agent for conversational profile building; (b) Single-shot batch extractor for `SuggestedChange` from Interrogator answers (Feedback Loop); (c) Analyses Application Tracker statistics to generate profile optimisation recommendations (secondary Feedback Loop via `POST /applications/analyze-tracker`). | Profile Chat + CV Resume + Tracker Analysis |
| 7 | `CVParserAgent` | *(standalone)* | `cv_parser_persona.txt` | **CV Parser** — Uploads PDF/TXT → AI extracts `UserProfile` JSON. Not part of `PentaAgentsSystem`. | `POST /profile/parse-cv` |
| 8 | `DossierCheckerAgent` | *(standalone)* | `dossier_checker_persona.txt` | **Dossier Checker** — Analyses a complete application dossier (CV + cover letter + supporting library documents) against a job posting. Extracts `job_title` and `company` from the posting. Interface allows invoking the `DocumentManager` (Dialog/Drawer) to upload missing documents on the fly. | `POST /dossier-check` |

> **Note**: `self.analyst` is of type `ArchitectAgent`. The attribute name is a legacy naming artifact; the `AnalystAgent` alias has been removed. There is no duplicate instantiation of `self.gatekeeper` — it is instantiated exactly once.

### Weighted ATS Score (GatekeeperAgent — Python-side computation)

The LLM returns a `GatekeeperValidation` with `keyword_matrix: List[KeywordMatch]`. Each `KeywordMatch` now includes:
- `importance`: `Literal["high", "medium", "low"]` — LLM-classified weight of the keyword
- `frequency`: `int` — case-insensitive occurrence count in PDF text (0 if not found)

The final `ATSValidation.score` is computed **deterministically in Python** (not by the LLM):

```python
WEIGHT_MAP = {"high": 3, "medium": 2, "low": 1}
total_weight = sum(WEIGHT_MAP.get(km.importance, 2) for km in keyword_matrix)
found_weight = sum(WEIGHT_MAP.get(km.importance, 2) for km in keyword_matrix if km.is_found)
weighted_score = int(found_weight / total_weight * 100) if total_weight > 0 else 0
passed = weighted_score >= 75
```

> This replaces the previous simple `floor(found/total × 100)` formula with a weighted version where high-importance keywords count 3× more than low-importance ones.

### CV Generation Pipeline — Two-Step Flow

```
Job Posting + Career Goals
    │
    ▼
┌──────────────────────────────────── PHASE 1 ─────────────────────────────────────┐
│                                                                                  │
│  ┌──────────────┐     ┌──────────────┐    ┌──────────────┐     ┌───────────────┐ │
│  │  Architect   │───▶│    Writer    │───▶│   Auditor    │───▶│ Interrogator  │ │
│  │  (Blueprint) │     │  (CV draft)  │    │  (Verify)    │     │  (Gap scan)   │ │
│  └──────────────┘     └──────────────┘    └──────────────┘     └──────┬────────┘ │
│                                                                       │          │
└───────────────────────────────────────────────────────────────────────┼──────────┘
                                                                        │
                                               High-priority gaps? ─────┤
                                               (priority ≥ 3)    YES    │    NO
                                                       ▼                 ▼
                                          ┌────────────────────┐    ┌──────────────────────┐
                                          │  SUSPEND + PERSIST │    │       PHASE 2        │
                                          │  (SQLite table:    │    │  (see below, direct) │
                                          │  suspended_sessions│    └──────────────────────┘
                                          │  30-min TTL at     │
                                          │  read time)        │
                                          │  session_id        │
                                          │  + questions[]     │
                                          └────────┬───────────┘
                                                   │
                                    Return HTTP 200 {status: "requires_input"}
                                                   │
                                    User answers via POST /generate-cv/resume
                                                   │
                                                   ▼
┌──────────────────────────────────── PHASE 2 ────────────────────────────────────────┐
│                                                                                     │
│  Inject positive answers into profile context                                       │
│       ▼                                                                             │
│  ┌──────────────┐    ┌──────────────┐    ┌─────────────────────────────────────────┐│
│  │  Writer      │───▶│   PDF Gen    │───▶│  GatekeeperAgent                       ││
│  │  (re-run)    │    │  (Typst)     │    │  inputs: pdf_text + job_keywords        ││
│  └──────────────┘    └──────────────┘    │         + cv_data + user_profile        ││
│                                          │         + job_text (offer)              ││
│                                          │  outputs: ATSValidation (weighted score)││
│                                          └─────────────────────────────────────────┘│
│       ▼                                                                             │
│  InterviewerAgent.extract_suggestions_from_answers()   ← Feedback Loop              │
│  → _filter_redundant_suggestions() against LIVE profile.json                        │
│      (Removes suggestions whose field+value already match to prevent re-proposing)  │
│  → extracted_suggestions[] in response                                              │
│       ▼                                                                             │
│  _save_history_snapshot() → cv_history_id (UUID)                                    │
│  → cv_history_id + job_title + company injected into CVGenerationResponse           │
│                                                                                     │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                   │
                    Return HTTP 200 {status: "completed",
                                     cv_history_id, job_title, company}
```

> **If no high-priority gaps (priority < 3):** Phase 1 continues directly into Phase 2 in a single HTTP call. The session cache is not used.

> **SSE Real-Time Tracking (parallel to pipeline):**
> Emits `AgentStatusEvent` payloads as each agent transitions (`pending → running → completed`). This is a fire-and-forget side-channel that requires the frontend to pass a `client_id`. **See "SSE Pub/Sub" in API Endpoints below for full details.**
>
> **Soft Cancel (Client-side)**: The user can interrupt the generation at any time. The frontend calls `handleCancel()`, which sets `isSseConnected: false` and clears the `sseClientId` in the store. This closes the SSE connection on the client side (via `useAgentStream` cleanup). The backend continues its current task silently, but the frontend state is reset immediately.

### Profile Chat Pipeline (Agent 6 — standalone)

```
User Message + History + Current Profile
    │
    ▼
┌─────────────────────┐
│  InterviewerAgent   │
│  interview_user()   │
└─────────┬───────────┘
          │
          ▼
{ response: "...", suggested_changes: [...] }
    │
    ▼ (services.py _filter_redundant_suggestions — against live profile)
      * Removes suggestions whose field+value already match the live profile.json
      * Prevents re-proposing what's already saved
    │
    ▼
Frontend: SuggestionCards in Dashboard
```

---

## 📊 API Endpoints (Complete — from `api.py`)

### Health & Core
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Root / quick health |
| `GET` | `/health` | Detailed health check (service status, agent availability) |
| `GET` | `/stats` | System statistics |
| `GET` | `/logs` | Agent execution logs |

### User Profile (Profile Architect)
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/profile` | Load full `UserProfile` from `storage/profile.json` |
| `PUT` | `/profile` | Save full `UserProfile` (merges domain slices) |
| `PATCH` | `/profile` | Partial update of `CoreProfileData` (ProfileSlice) |
| `PATCH` | `/profile/compass` | Partial update of `CareerGoalsAndPreferences` (CompassSlice) |
| `GET` | `/profile/completeness` | Get profile completeness score and next actions |
| `POST` | `/profile/factory-reset` | **Wipe all user data** (db + files + profile) |
| `POST` | `/profile/parse-cv` | Upload PDF/TXT → AI extracts `UserProfile` JSON |
| `POST` | `/profile/photo` | Upload profile picture |
| `POST` | `/profile/interview/chat` | Chat with Interviewer agent (conversational builder) |

### CV Operations
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/generate-cv` | Phase 1 of Two-Step pipeline. Returns `{status: "completed", ...}` OR `{status: "requires_input", session_id, questions[]}` |
| `POST` | `/generate-cv/resume` | Phase 2 — resume a suspended session. Input: `ResumeGenerationRequest`. Returns `{status: "completed", extracted_suggestions[]}` |
| `GET` | `/generate-cv/stream/{client_id}` | **SSE** — Open a Server-Sent Events connection. Yields `AgentStatusEvent` JSON frames (`data: {json}\n\n`). Connection stays open until gatekeeper reaches a terminal state (`completed` \| `error`) or 5-min idle timeout. |
| `GET` | `/cv/{id}` | Get CV data (JSON) |
| `GET` | `/cv/{id}/pdf` | Download generated PDF |
| `GET` | `/cv/{id}/text` | Get raw text content |
| `GET` | `/cv/{id}/html` | Get rendered HTML preview (Jinja2 template) |

#### `POST /generate-cv` — Pydantic models
```python
# Input
class CVGenerationRequest(BaseModel):
    job_posting: str
    user_context: Optional[str] = None
    model: Optional[str] = None
    client_id: Optional[str] = None    # Links this HTTP request to an SSE stream (optional, non-breaking)

class MissingInformation(BaseModel):
    category: str                   # e.g., 'Compétence Technique Critique'
    description: str                # Description of the missing info
    suggested_questions: List[str]  # Questions to ask the user
    priority: int                   # Scale 1-5 (3+ triggers suspension)

# Output (two possible shapes)
class CVGenerationResponse(BaseModel):
    status: Literal["completed", "requires_input", "error"]
    # requires_input fields:
    session_id: Optional[str]          # UUID for resume call
    questions: Optional[List[InterrogatorQuestion]]
    # completed fields:
    cv_data: Optional[CVData]
    pdf_path: Optional[str]
    verification: Optional[VerificationResult]
    missing_info: Optional[List[MissingInformation]]
    ats_validation: Optional[ATSValidation]
    logs: Optional[List[AgentLog]]
    extracted_suggestions: Optional[List[SuggestedChange]]  # Feedback Loop (resume only)
    # tracker integration fields (present when status=completed):
    cv_history_id: Optional[str]       # UUID of the cv_history row — used to link Application Tracker entry
    job_title: Optional[str]           # Extracted by ArchitectAgent from the posting
    company: Optional[str]             # Extracted by ArchitectAgent from the posting
```

> **Application Tracker integration**: When `status="completed"`, the response includes `cv_history_id`, `job_title`, and `company`. The frontend `TrackerProposalToast` component uses these to propose creating an Application Tracker entry with a single click (non-blocking toast). The toast calls `POST /applications` via the `TrackerSlice.addApplication()` action.

#### SSE Agent Status — Pydantic models (`models.py`)
```python
class AgentIdentifier(str, Enum):
    """Identifies each agent in the SSE stream (distinct from AgentRole used by logs)."""
    ARCHITECT    = "architect"
    WRITER       = "writer"
    AUDITOR      = "auditor"
    INTERROGATOR = "interrogator"
    GATEKEEPER   = "gatekeeper"
    INTERVIEWER  = "interviewer"

class AgentState(str, Enum):
    """Lifecycle state of an agent during a generation run."""
    PENDING   = "pending"
    RUNNING   = "running"
    COMPLETED = "completed"
    ERROR     = "error"
    SUSPENDED = "suspended"   # End of Phase 1 when inputs are required

class AgentStatusEvent(BaseModel):
    """Single SSE event payload pushed to the client."""
    agent: AgentIdentifier
    state: AgentState
    message: str | None = None
```

#### SSE Pub/Sub — `SSEManager` (in `services.py`)

```python
class SSEManager:
    """In-memory pub/sub for SSE agent status events, indexed by client_id."""
    _channels: Dict[str, asyncio.Queue]

    def subscribe(self, client_id: str) -> asyncio.Queue    # frontend opens SSE
    async def notify(self, client_id: str, event: AgentStatusEvent) -> None  # service pushes events
    def unsubscribe(self, client_id: str) -> None           # cleanup on disconnect

# Module-level singleton — imported by api.py
sse_manager = SSEManager()
```

> **Non-breaking**: `client_id` on `CVGenerationRequest` is `Optional`. If `None`, no SSE events are emitted and the pipeline behaves identically to before. The SSE endpoint (`GET /generate-cv/stream/{client_id}`) is independent — the frontend opens it **before** sending `POST /generate-cv`.

#### `POST /generate-cv/resume` — Pydantic models
```python
# Input
class ResumeGenerationRequest(BaseModel):
    session_id: str                    # UUID from /generate-cv response
    answers: List[UserAnswer]

class UserAnswer(BaseModel):
    question_id: str                   # e.g. "q_0"
    has_competence: bool               # True = user confirms having this skill/experience
    details: Optional[str] = None      # user's free-text answer

# Output: same CVGenerationResponse with status="completed"
# + extracted_suggestions populated if positive answers were given
```

> **Errors**: `404` if `session_id` not found or expired (30-min TTL). `400` if service not initialized.

#### `POST /utils/extract-pdf-text` — Job PDF Extractor
```python
# Input: multipart/form-data, field "file" (PDF only)
# Output
class JobDescriptionParseResponse(BaseModel):
    text_content: str
    warnings: Optional[List[str]] = None

# ⚠️ IMPORTANT: This endpoint does NOT write to the FAISS index.
# The PDF bytes are read into memory, parsed with pypdf, and discarded.
# Use this to extract job posting text before calling POST /generate-cv.
# Errors: 400 (not a PDF, empty file), 422 (encrypted PDF, no extractable text).
```

### Document Library (Persistent)

> **Persistent storage** for supporting documents (certificates, contracts, diplomas). Files are stored physically in `storage/library/` (named `<md5>.<ext>`) and metadata in the `document_library` SQLite table. This is entirely separate from the ephemeral FAISS index used for RAG during CV generation.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/profile/library` | Upload a document to the Library. Validates extension (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.txt`) and size (`MAX_FILE_SIZE_BYTES`). **MD5 deduplication**: if the file hash already exists, returns the existing document (HTTP 200, `duplicate: true`). |
| `GET` | `/profile/library` | List all library documents. Returns `LibraryListResponse { documents: LibraryDocumentMetadata[], count }`. |
| `DELETE` | `/profile/library/{doc_id}` | Delete a library document (physical file + SQLite row). |
| `GET` | `/profile/library/{doc_id}/download` | Download a library document (returns `FileResponse`). |

#### Library → RAG Bridge

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/documents/bridge` | Bridge library documents into the ephemeral FAISS index. Input: `BridgeRequest { document_ids: List[str] }`. Resolves physical files from `storage/library/` and ingests them into the vector store. **Enforces `MAX_DOCUMENTS_PER_SESSION` quota** — returns HTTP 409 if the current FAISS count + requested count exceeds the limit. |

> **Persistent vs. Ephemeral**: Library documents persist across sessions and survive server restarts. The FAISS index is wiped at the start of every `POST /generate-cv`. Use `POST /documents/bridge` to selectively import library documents into the current RAG session before generation.

#### Pydantic models
```python
class LibraryDocumentMetadata(BaseModel):
    id: str
    filename: str
    mime_type: str
    uploaded_at: str  # ISO timestamp string

class LibraryListResponse(BaseModel):
    documents: List[LibraryDocumentMetadata]
    count: int

class BridgeRequest(BaseModel):
    document_ids: List[str]  # Library document IDs to ingest into the RAG index
```

### Documents (RAG — Ephemeral)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/documents` | Upload + index documents into ephemeral FAISS index |
| `GET` | `/documents` | List all currently indexed documents (filenames only) |
| `DELETE` | `/documents/{id}` | Delete specific document |
| `DELETE` | `/documents` | Clear all documents |

#### `POST /documents` — Security Guards (Context Window Protection)
Two hard limits enforced **before** any file is written to disk:

| Guard | HTTP Status | Condition | Config key |
|-------|-------------|-----------|------------|
| Per-file size | `413` | File > `MAX_FILE_SIZE_MB` (currently **2.0 MB**) | `settings.MAX_FILE_SIZE_BYTES` |
| Session quota | `409` | Index already has ≥ `MAX_DOCUMENTS_PER_SESSION` docs (currently **3**) | `settings.MAX_DOCUMENTS_PER_SESSION` |

Error body (both cases) uses `DocumentUploadError`:
```python
class DocumentUploadError(BaseModel):
    code: str        # "FILE_TOO_LARGE" | "DOCUMENT_LIMIT_EXCEEDED"
    message: str     # Human-readable French error message
    filename: Optional[str]
    limit: int       # bytes or count
    current: int     # bytes or count
```

### Settings
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/settings` | Get current settings (provider, model, api keys) |
| `POST` | `/settings` | Update provider / API key / model |

### Dossier Checker

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/dossier-check` | Analyse a complete application dossier against a job posting. Resolves library document IDs from SQLite, extracts text (pypdf for PDF, UTF-8 for TXT), assembles XML-tagged dossier, calls `DossierCheckerAgent.analyze()`. Interface supports DocumentManager integration for missing documents. Returns `DossierCheckResponse`. |

#### `POST /dossier-check` — Pydantic models
```python
# Input
class DossierCheckRequest(BaseModel):
    job_posting: str                          # Full text of the job posting
    cv_text: str                              # Full text of the candidate's CV
    cover_letter_text: Optional[str] = None   # Cover letter (optional)
    library_document_ids: List[str] = []      # IDs from document_library table

# Output
class DossierCheckResponse(BaseModel):
    job_title: str = ""                       # Extracted from posting (for Application Tracker)
    company: str = "Non mentionné"            # Extracted from posting, or "Non mentionné"
    mandatory_checks: List[CheckItem] = []    # Criterion-by-criterion verification
    optional_suggestions: List[SuggestionItem] = []  # Improvement suggestions
    missing_documents: List[str] = []         # Documents that should be provided
    general_feedback: str = ""                # 3-5 sentence synthesis

class CheckItem(BaseModel):
    criterion: str        # e.g. "Diplôme Bac+5 en informatique"
    passed: bool          # True if criterion is met by the dossier
    details: str          # Explanation with references to dossier content

class SuggestionItem(BaseModel):
    category: Literal["certification", "experience", "document", "other"]
    description: str      # Actionable suggestion
    impact: Literal["high", "medium", "low"]
```

> **XML assembly**: The endpoint wraps CV text in `<cv>…</cv>`, cover letter in `<lettre_motivation>…</lettre_motivation>`, and each library document in `<document_annexe nom="filename">…</document_annexe>`. Missing or unreadable documents are silently skipped.
>
> **Errors**: `400` if service not initialized. `500` on LLM failure. Individual library documents that fail to resolve or extract are skipped with a warning log — they do not abort the analysis.

### Application Tracker

> **Persistent tracking** for job applications. Each application is stored as a row in the `applications` SQLite table. The frontend page lives at `/apps/job-hunter/tracker`.

#### CRUD

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/applications` | Create a new tracked application. Returns `ApplicationResponse` (HTTP 201). |
| `GET` | `/applications` | List all tracked applications, newest first. Returns `List[ApplicationResponse]`. |
| `GET` | `/applications/{app_id}` | Get a single application by UUID. Returns `ApplicationResponse`. |
| `PUT` | `/applications/{app_id}` | Partial update — only non-null fields are applied. Returns refreshed `ApplicationResponse`. |
| `DELETE` | `/applications/{app_id}` | Delete an application. Returns `{status, id}`. |

#### Email Import

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/applications/{id}/emails` | Upload a single `.eml` file (multipart). Parses the file (sender, recipient, subject, date, body) and stores in `application_emails` table. Returns a single `EmailRecord`. |
| `GET` | `/applications/{id}/emails` | Retrieve all emails linked to an application, ordered chronologically. Returns `List[EmailResponse]`. |

#### AI Advice (Tracker Analysis)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/applications/analyze-tracker` | **Guardrail**: requires ≥ 3 applications in a terminal status (`entretien`, `offre`, `refuse`). Aggregates business metrics (response rate, avg. time-to-response, top rejection reasons), calls `InterviewerAgent` to produce profile optimisation `SuggestedChange[]`. Returns `TrackerAnalysisResponse`. |

#### Pydantic models
```python
class ApplicationStatus(str, Enum):
    """Status of a job application — French-labelled pipeline stages."""
    RELANCE      = "relance"
    ENTRETIEN    = "entretien"
    OFFRE        = "offre"
    REFUSE       = "refuse"
    SANS_REPONSE = "sans_reponse"

class ApplicationCreate(BaseModel):
    job_title: str
    company: str
    status: ApplicationStatus = ApplicationStatus.SANS_REPONSE
    application_date: str          # ISO 8601 date, e.g. "2026-03-13"
    interview_date: Optional[str]  # ISO 8601
    contact_person: Optional[str]
    documents_sent: List[str] = [] # e.g. ["CV", "Lettre"]
    job_posting: Optional[str]     # Full job posting text
    notes: Optional[str]
    cv_history_id: Optional[str]   # FK to cv_history.id

class ApplicationUpdate(BaseModel):
    """Partial update — every field is optional."""
    job_title: Optional[str]
    company: Optional[str]
    status: Optional[ApplicationStatus]
    application_date: Optional[str]
    interview_date: Optional[str]
    contact_person: Optional[str]
    documents_sent: Optional[List[str]]
    job_posting: Optional[str]
    notes: Optional[str]
    cv_history_id: Optional[str]

class ApplicationResponse(ApplicationCreate):
    id: str                        # UUID
    applied_at: datetime           # Row creation timestamp
    updated_at: datetime           # Last modification timestamp

class EmailRecord(BaseModel):
    id: str                        # UUID
    application_id: str
    sender: str
    recipient: str
    subject: str
    date: str                      # ISO 8601 datetime
    body_text: str
    file_path: str                 # Relative path to saved .eml in storage/emails/

class TrackerAnalysisResponse(BaseModel):
    summary: str                   # Business-level textual synthesis (response rate, patterns, etc.)
    suggestions: List[SuggestedChange]  # Profile optimisation recommendations (reuse SuggestedChange model)
```

> **`documents_sent` serialization**: Stored as a JSON string in SQLite. `_deserialize_app()` in `database.py` parses it back into a Python list on read.
>
> **`PUT` semantics**: Only fields explicitly included in the request body (non-null) are applied. `updated_at` is set to `CURRENT_TIMESTAMP` on every update.
>
> **Errors**: `404` if `app_id` not found (GET single / PUT / DELETE). `500` on DB error.
>
> **AI Advice guardrail**: `POST /applications/analyze-tracker` returns `400` if fewer than 3 applications have reached a terminal status (`entretien`, `offre`, `refuse`). This prevents low-confidence analysis on insufficient data.

### Job Hunter (Local DB Search)

> Job listings are populated by the autonomous scraper (`backend/scrapers/jobroom_scraper.py`) into `storage/jobs.db`. The API endpoints below query this local database — no external API calls are made during search.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/jobs` | Search job listings (FTS5 on title/location). Query params: `query`, `location`, `limit`, `offset`. |
| `GET` | `/jobs/{id}/details` | On-demand details extraction from job URL. Resolves the job's URL, tries Fast Path (BeautifulSoup) → falls back to Stealth Path (Playwright). |
| `GET` | `/jobs/status` | Get latest scraper run status from `scraper_logs`. |
| `GET` | `/jobs/stats` | Get aggregate job listing counts and unique sources. |
| `POST` | `/jobs/scrape` | Trigger JobRoom scraper as a background task. |
| `DELETE` | `/jobs/cache` | Clear all job listings (Dev only). |

### History & Snapshots

> **Paradigm**: These routes query the `cv_history` SQLite table (`storage/cv_generator.db`). Every completed CV generation (end of `_run_phase2`) is automatically persisted as an **immutable snapshot**. The snapshot stores what was generated at a specific point in time — it is independent of any subsequent changes to the user's live profile.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/cv-history` | List all history entries, newest first. Query params: `limit` (1–200, default 50), `offset` (default 0). Returns `List[CVHistoryListItem]`. |
| `GET` | `/cv-history/{id}` | Full snapshot detail for one entry. Returns `CVHistoryDetail`. |
| `DELETE` | `/cv-history/{id}` | Delete DB entry **and** cascade-delete all physical files (PDF + .txt + .json siblings in `exports/`). Returns `{status, id, deleted_files[]}`. |

#### `GET /cv-history` — Pydantic response model
```python
class CVHistoryListItem(BaseModel):
    id: str                        # UUID
    job_title: str                 # Extracted by ArchitectAgent from the job posting
    company: str                   # Extracted by ArchitectAgent ("Non mentionné" if absent)
    generated_at: datetime         # Timestamp of snapshot creation
    ats_score: Optional[int]       # Gatekeeper weighted ATS score (0–100)
```

#### `GET /cv-history/{id}` — Pydantic response model
```python
class CVHistoryDetail(CVHistoryListItem):  # inherits all fields above
    job_description_text: str      # Full raw job posting text passed to POST /generate-cv
    cv_data: Dict[str, Any]        # Frozen CVData JSON at time of generation
    pdf_path: str                  # Absolute path to the generated PDF on disk
    gatekeeper_validation: Dict[str, Any]  # Full ATSValidation dict — see ATSValidation model below
```

#### `DELETE /cv-history/{id}` — Cascade deletion
```
Deletion order:
  1. Read pdf_path from cv_history row
  2. DELETE row from cv_history table
  3. Attempt to delete: <stem>.pdf, <stem>.txt, <stem>.json  (all in exports/)
     → Missing files are silently skipped (idempotent)
Errors: 404 if id not found.  500 on DB error.
```

> **`cv_history` SQLite schema** (table name used in code — NOT `GenerationHistory`):
> ```sql
> CREATE TABLE cv_history (
>     id                    TEXT PRIMARY KEY,  -- UUID
>     job_title             TEXT,
>     company               TEXT,
>     job_description_text  TEXT,
>     cv_data               TEXT NOT NULL,     -- JSON string
>     pdf_path              TEXT,
>     ats_score             INTEGER,
>     gatekeeper_validation TEXT,              -- JSON string
>     generated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
> );
> ```
> Migration-safe: `_migrate_cv_history()` in `database_setup.py` uses `ALTER TABLE ADD COLUMN` (errors silently swallowed) so existing DBs are upgraded without data loss.

> **`suspended_sessions` SQLite schema** (Two-Step CV Gen — stateless session persistence):
> ```sql
> CREATE TABLE suspended_sessions (
>     session_id   TEXT PRIMARY KEY,
>     created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
>     session_data TEXT NOT NULL  -- JSON blob (CVBlueprint, CV draft, job text, answers, etc.)
> );
> ```
> **TTL contract**: there is no native DB-level expiry. `get_suspended_session()` in `database.py` enforces the 30-min window via a `WHERE created_at >= datetime('now', '-1800 seconds')` clause and lazily deletes the expired row on access. `purge_expired_sessions()` in `database_setup.py` can be called for proactive GC.
> **Idempotence**: `delete_suspended_session()` is called **immediately** on successful resume (`POST /generate-cv/resume`). A second request with the same `session_id` will receive `404 / not found`.
> **No `cache_tool.py` involved**: session state for the Two-Step flow is stored here. `cache_tool.py` (TTLCache) is used **only** for LLM response caching inside `agents.py`.

> **`applications` SQLite schema** (Application Tracker):
> ```sql
> CREATE TABLE applications (
>     id                TEXT PRIMARY KEY,
>     job_title         TEXT NOT NULL,
>     company           TEXT NOT NULL,
>     status            TEXT NOT NULL DEFAULT 'sans_reponse',
>     application_date  TEXT NOT NULL,
>     interview_date    TEXT,
>     contact_person    TEXT,
>     documents_sent    TEXT DEFAULT '[]',   -- JSON array of strings
>     job_posting       TEXT,
>     notes             TEXT,
>     cv_history_id     TEXT,
>     applied_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
>     updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP
> );
> ```

> **`application_emails` SQLite schema** (Email Import — linked to applications):
> ```sql
> CREATE TABLE application_emails (
>     id              TEXT PRIMARY KEY,
>     application_id  TEXT NOT NULL,       -- FK to applications.id
>     sender          TEXT,
>     recipient       TEXT,
>     subject         TEXT,
>     date            TEXT,                -- ISO 8601 datetime from .eml headers
>     body_text       TEXT,
>     file_path       TEXT                 -- Path to the stored .eml file on disk
> );
> ```
> Emails are parsed from `.eml` files using Python's `email` module. The `file_path` stores the physical location of the uploaded `.eml` file for archival. Deleting an application should cascade-delete its associated emails.

> **`document_library` SQLite schema** (persistent Document Library metadata):
> ```sql
> CREATE TABLE document_library (
>     id          TEXT PRIMARY KEY,
>     filename    TEXT NOT NULL,
>     file_path   TEXT NOT NULL,       -- relative to storage/library/ (e.g. "a1b2c3d4.pdf")
>     mime_type   TEXT NOT NULL,
>     file_hash   TEXT UNIQUE,         -- MD5 hex digest for deduplication
>     uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
> );
> CREATE UNIQUE INDEX idx_library_hash ON document_library(file_hash);
> ```
> Migration-safe: `_migrate_document_library()` in `database_setup.py` creates the table and adds the `file_hash` column + unique index if missing.
>
> **MD5 deduplication**: `POST /profile/library` computes `hashlib.md5(content).hexdigest()` in-memory. `find_library_document_by_hash()` checks for an existing row before writing. If found, the existing document is returned with `duplicate: true` — no new file is stored.
>
> **Orphan cleanup on startup**: `sync_library_storage()` (in `database.py`) runs during `lifespan` startup and reconciles files and DB rows:
> 1. Deletes physical files in `storage/library/` that have no corresponding DB entry (**orphan files**).
> 2. Deletes DB entries whose physical file is missing on disk (**orphan rows**).
> Returns `{"orphan_files_deleted": int, "orphan_rows_deleted": int}`.

> **`job_listings` SQLite schema** (Job Hunter — `storage/jobs.db`, separate from `cv_generator.db`):
> ```sql
> -- WAL journal mode enabled for concurrent read/write (scraper writes while FastAPI reads)
> PRAGMA journal_mode=WAL;
>
> CREATE TABLE job_listings (
>     id            TEXT PRIMARY KEY,
>     title         TEXT NOT NULL,
>     company       TEXT,
>     location      TEXT NOT NULL DEFAULT '',
>     url           TEXT UNIQUE NOT NULL,
>     source        TEXT NOT NULL DEFAULT 'Unknown',
>     published_at  TIMESTAMP,
>     scraped_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
> );
>
> -- FTS5 virtual table for full-text search on title + location
> CREATE VIRTUAL TABLE job_listings_fts
>     USING fts5(title, location, content='job_listings', content_rowid='rowid');
>
> -- Triggers keep FTS5 in sync (INSERT / DELETE / UPDATE)
> CREATE TRIGGER job_listings_ai AFTER INSERT ON job_listings BEGIN ... END;
> CREATE TRIGGER job_listings_ad AFTER DELETE ON job_listings BEGIN ... END;
> CREATE TRIGGER job_listings_au AFTER UPDATE ON job_listings BEGIN ... END;
>
> CREATE INDEX idx_jobs_scraped ON job_listings(scraped_at DESC);
> CREATE INDEX idx_jobs_source  ON job_listings(source);
> ```
>
> **`scraper_logs` SQLite schema** (Scraper monitoring — same `storage/jobs.db`):
> ```sql
> CREATE TABLE scraper_logs (
>     id             TEXT PRIMARY KEY,       -- UUID
>     run_date       TIMESTAMP NOT NULL,
>     status         TEXT NOT NULL CHECK(status IN ('success', 'warning', 'error')),
>     jobs_added     INTEGER NOT NULL DEFAULT 0,
>     error_message  TEXT                     -- NULL unless status='error'
> );
> CREATE INDEX idx_scraper_logs_date ON scraper_logs(run_date DESC);
> ```
> **Status semantics**: `success` = at least one new job inserted; `warning` = scraper ran but inserted 0 new jobs (all duplicates or empty API responses); `error` = unhandled exception during the run.
>
> **TTL purge**: `purge_expired_jobs(days=30)` is called at the end of every scraper run. It deletes `job_listings` rows whose `scraped_at` is older than 30 days.

---

## 🔧 Configuration

### What is "Antigravity"?

`antigravity` is the default and preferred AI provider for this application. It is a local AI gateway (running on `http://127.0.0.1:8045/v1`) that proxies requests to high-performance models like Gemini 3 Flash. It is used as the default provider because it ensures consistent, fast, and cost-controlled task execution compared to external routing services.

### `.env` (in `backend/`)

#### ⚙️ Required Keys
| Variable | Description | Example |
|----------|-------------|---------|
| `PROVIDER` | Active AI provider (`antigravity` or `openrouter`) | `antigravity` |
| `ANTIGRAVITY_API_KEY` | Antigravity API key | `sk-antigravity` |
| `ANTIGRAVITY_BASE_URL` | Antigravity gateway endpoint | `http://127.0.0.1:8045/v1` |
| `OPENROUTER_API_KEY` | OpenRouter API Key (if fallback used) | `sk-or-v1-...` |
| `MAX_FILE_SIZE_MB` | Max document size limit (for indexing) | `2.0` |

```env
# Provider: "antigravity" (default) or "openrouter"
PROVIDER=antigravity
ANTIGRAVITY_API_KEY=sk-antigravity
ANTIGRAVITY_BASE_URL=http://127.0.0.1:8045/v1

# Antigravity model (used when PROVIDER=antigravity)
ANTIGRAVITY_MODEL=g-3-flash     # ← Gemini 3 Flash — DEFAULT

# OpenRouter fallback (only used if PROVIDER=openrouter)
OPENROUTER_API_KEY=sk-or-v1-xxxx
MODEL=nvidia/nemotron-3-nano-30b-a3b:free
```

### `config.py` — `Settings` class

| Field | Default | Description |
|-------|---------|-------------|
| `provider` | `"antigravity"` | AI provider: `"antigravity"` or `"openrouter"` |
| `antigravity_api_key` | `"sk-antigravity"` | Antigravity API key |
| `antigravity_base_url` | `"http://127.0.0.1:8045/v1"` | Local Antigravity endpoint |
| `antigravity_model` | `"g-3-flash"` | **Gemini 3 Flash** — active model when using Antigravity |
| `openrouter_api_key` | `None` | OpenRouter API key (optional) |
| `model` | `"nvidia/nemotron-3-nano-30b-a3b:free"` | OpenRouter fallback model (ignored if `provider=antigravity`) |
| `MAX_FILE_SIZE_BYTES` | `2097152` | Per-upload file size limit (2 MB) |
| `MAX_FILE_SIZE_MB` | `2.0` | Human-readable alias used in error messages |
| `MAX_DOCUMENTS_PER_SESSION` | `3` | Max documents in ephemeral FAISS index |

### `models.py` — `UserSettings` class (stored in SQLite)

| Field | Default | Description |
|-------|---------|-------------|
| `provider` | `"antigravity"` | AI Provider |
| `openrouter_api_key` | `None` | OpenRouter API key |
| `antigravity_api_key` | `None` | Antigravity API key |
| `model` | `"g-3-flash"` | **Gemini 3 Flash** (default) |
| `cache_enabled` | `true` | Enable response caching |

### AI Provider Logic (in `agents.py` — `OpenRouterClient.__init__`)

```python
if provider == "antigravity":
    base_url = settings.antigravity_base_url      # http://127.0.0.1:8045/v1
    api_key  = settings.antigravity_api_key
    model    = settings.antigravity_model          # "g-3-flash"
else:
    base_url = "https://openrouter.ai/api/v1"
    # model = whatever was passed (e.g. anthropic/claude-3.5-sonnet)
```

### `SettingsModal.tsx` — Frontend Model Catalogues

Two hardcoded model lists in `components/ui/SettingsModal.tsx`:

```typescript
// Antigravity models (local)
const ANTIGRAVITY_MODELS = [
  { id: "g-3-flash",    name: "Gemini 3 Flash" },     // ← default
  { id: "g-3-pro-high", name: "Gemini 3 Pro High" },
];

// OpenRouter free-tier models (subset — see SettingsModal.tsx for full list)
const OPENROUTER_MODELS = [
  { id: "google/gemma-3-27b-it:free", ... },
  { id: "meta-llama/llama-3.3-70b-instruct:free", ... },
  // ... 20+ models
];
```

---

## 🚀 Essential Commands

### Prerequisites (System Dependencies)

```bash
# Playwright (for stealth HTML extraction)
playwright install chromium

# Typst (for fast PDF generation)
# Windows: winget install typst
# Mac: brew install typst
# Linux: Follow typst.app instructions to put the binary in PATH
```

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Linux/Mac
pip install -r requirements.txt
python main.py               # Starts on port 8000
```

### Tests

```bash
cd backend
pytest tests/test_job_hunter_e2e.py -v
```

### Frontend

```bash
cd frontend
npm install
npm run dev                  # Starts on port 3001
npm run build                # Production build
npm run lint
```

### Quick-Start

```bash
install.bat                  # First-time setup (Windows)
# install.sh                 # Linux/Mac equivalent
demarrer.bat                 # Start backend
lancer_frontend.bat          # Start frontend
```

---

## 👤 Data Model: `UserProfile`

The `UserProfile` (stored in `storage/profile.json`) is the **live, mutable source of truth**.

### Domain Slices Architecture (Backend)

`UserProfile` is composed from two domain-specific base models via multiple inheritance:

```python
class UserProfile(CoreProfileData, CareerGoalsAndPreferences):
    """Recomposed from both domain slices. extra='forbid' on all models."""
    model_config = ConfigDict(extra='forbid')
```

| Base Model | Backend Slice | Frontend Slice | Content |
|------------|--------------|----------------|---------|
| `CoreProfileData` | Raw factual data | `profileSlice` | `personal_info`, `education`, `experiences`, `languages`, `skills`, `projects`, `hobbies` |
| `CareerGoalsAndPreferences` | Strategic criteria | `compassSlice` | `career_goals` (CareerGoals), `preferences` (CareerPreferences) |

> **Strict validation**: All three models (`UserProfile`, `UserProfilePersonalInfo`, `CareerPreferences`) use `ConfigDict(extra='forbid')`. Unknown fields cause an immediate `422 Validation Error`.

### Two-Tier Data Persistence: Profile vs. Snapshots

| | `storage/profile.json` | `storage/cv_generator.db` → `cv_history` |
|---|---|---|
| **Nature** | **Mutable** — updated by the user at any time | **Immutable** — frozen at generation time, never modified |
| **Content** | Current professional identity (experiences, skills, preferences…) | Point-in-time CV snapshots (cv_data JSON, ATS score, job posting text, PDF path) |
| **Written by** | `PUT /profile` only — always user-triggered | `_save_history_snapshot()` — automatically at end of every `_run_phase2` |
| **Read by** | All agents at generation time; Profile Architect chat | `GET /cv-history`, `GET /cv-history/{id}` |
| **Deleted by** | Full `PUT /profile` overwrite | `DELETE /cv-history/{id}` (also cascades to physical files) |

> The profile evolves; history snapshots never do. A snapshot captures **what the AI produced for a specific job offer on a specific day**, regardless of how the profile changes afterwards.

### Structure

```
UserProfile (= CoreProfileData + CareerGoalsAndPreferences)
├── personal_info: UserProfilePersonalInfo
│   ├── first_name, last_name, email, phone
│   ├── linkedin_url, portfolio_url
│   ├── address, nationality, availability
│   ├── gender, gender_other, birth_year
│   ├── driving_licenses[]     ← Swiss licenses (A, B, C, D, F, G, M variants)
│   └── photo_path
├── education: List[UserProfileEducation]
│   └── school, degree, start_date, end_date, description
├── experiences: List[UserProfileExperience]
│   └── company, position, start_date, end_date, description, tech_stack[]
├── languages: List[UserProfileLanguage]
│   └── language, level (CEFR: A1→C2 or "Native")
├── skills: List[SkillCategory]
│   └── category, items[]        ← Grouped by category
├── projects: List[UserProfileProject]
│   └── name, description, technologies[], url
├── hobbies: List[UserProfileHobby]
│   └── name, description
├── career_goals: CareerGoals
│   └── target_roles[], preferred_industries[], salary_expectations,
│       work_environment[], contract_type[], relocation, tone_preference
└── preferences: CareerPreferences       ← Career Compass (from InterviewerAgent)
    ├── roles: RolePreference
    │   └── target_roles[], accepted_roles[]
    ├── salary: SalaryPreference
    │   └── currency (CHF), min_acceptable, target, period
    ├── work: WorkFlexibility
    │   └── remote_policy, min_remote_days, relocation_accepted
    ├── contract_types: List[str]
    ├── deal_breakers: List[str]
    └── target_locations: List[str]    ← Cantons, cities, countries (generalized)
```

### `target_locations` field — Important Notes

- **Canonical field name**: `target_locations`. The old `target_cantons` alias has been **removed** — `CareerPreferences` uses `extra='forbid'`, so any request containing `target_cantons` will trigger a `422` error.
- Accepts **any** geographic location: Swiss cantons, cities, countries, regions.
- In `services.py` dedup filter: checks `prefs.get("target_locations", [])`.
- In `CareerWidgets.tsx` (frontend): field is `targetLocations` in `CareerCompassData`.

### `SuggestedChange` (Chat API Output + CV Resume Feedback Loop)

```python
class SuggestedChange(BaseModel):
    type: str  # e.g. "skill", "language", "experience", "education", "project", "hobby", "preference", "location", "canton"
    action: Literal["upsert", "delete"] = "upsert"
    emoji: Optional[str] = None
    data: Any
```

```json
{
  "type": "skill | language | experience | education | project | hobby | preference | location",
  "action": "upsert | delete",
  "emoji": "🐍",
  "data": {
    "name": "Python",
    "category": "Backend",
    "context": "Scripting & Automatisation"
  }
}
```

> **`action` field** (`Literal["upsert", "delete"]`, default `"upsert"`):
> - `"upsert"` — add or modify an item (original behaviour, backward-compatible default).
> - `"delete"` — propose removal of an existing profile item. Used by the `InterviewerAgent` to suggest targeted deletions (e.g. outdated skills, irrelevant experiences). The frontend renders deletion cards with a destructive/red style and, on acceptance, removes the matching item from the profile before calling `PUT /profile`.
>
> Old payloads without `action` deserialize to `"upsert"` — no migration needed.

> **`location` type**: Used by `InterviewerAgent` to suggest geographic locations (cantons, cities, countries). Backend dedup checks against `preferences.target_locations`.

### Data Quality Rules (Enforced in `interviewer_persona.txt`)

| Rule | Detail |
|------|--------|
| **Strict Naming** | `name` = atomic value ("React", not "Nouvelle Compétence"). Generic names are forbidden. |
| **Language Consistency** | All output matches user's language. French user → `"Sécurité"`, not `"Security"`. |
| **Emoji: Languages** | Always `🌍` (Earth) for all languages. No flags. |
| **Emoji: Skills** | Most specific possible (🐍 Python, ☕ Java, 🛡️ Security). |
| **Context Field** | Skills include `context` (max 4-5 words): where/how acquired or level. |
| **CEFR Levels** | Languages use strict enum: `A1, A2, B1, B2, C1, C2, Native`. No freetext. |
| **1 Skill = 1 Card** | Each skill is a separate `SuggestedChange`, not grouped in arrays. |

### ⚠️ Profile Immutability Rule

> **The AI NEVER writes directly to `storage/profile.json`.**
>
> All AI-generated suggestions (from Profile Chat or CV Resume Feedback Loop) are returned as `SuggestedChange` arrays in the API response. The **user** decides which suggestions to accept. Only then does the frontend call `PUT /profile` with the merged data, triggering the actual disk write.
>
> This applies to `extracted_suggestions` in `CVGenerationResponse` — they are proposals, not mutations.

### Frontend Dedup: "Smart Upsert"

1. Frontend generates a unique key: `Type + Name` (e.g., `"skill:Python"`).
2. If key exists in pending suggestions → update existing card (flash animation).
3. If new → add to top of stack.
4. **Result**: No flickering, no duplicates in the Dashboard.

### Backend Dedup: `_filter_redundant_suggestions()` (in `services.py`)

Safety net that removes `suggested_changes` duplicating data already in the user's profile. Handles:
- `skill` — new format (`name`+`category`) and legacy format (`category`+`items[]`)
- `language` — deduplicates only if level is unchanged
- `experience` — deduplicates by `(company, position)` pair
- `education` — deduplicates by `(school, degree)` pair
- `hobby` — deduplicates by `name`
- `canton` — deduplicates against `preferences.target_locations`

> **Critical for Feedback Loop**: When called from `_extract_profile_suggestions()`, the dedup filter always reads `profile.json` **fresh from disk** at the moment of the resume call — not from the session snapshot taken at Phase 1. This ensures suggestions are never incorrectly suppressed due to stale cache data.

### `ATSValidation` — Gatekeeper Output Model

The `ats_validation` field of `CVGenerationResponse` (and the `gatekeeper_validation` blob in `cv_history`) is serialised from `ATSValidation` (`models.py`):

```python
class KeywordMatch(BaseModel):
    keyword: str
    category: Literal["hard_skill", "soft_skill"]  # LLM-classified from offer
    is_found: bool     # strict case-insensitive substring search in PDF text
    context: str = ""  # section where found (e.g. "Section Compétences") or "Manquant"
    # Weighted ATS fields (defaults guarantee backward compat with old snapshots)
    importance: Literal["high", "medium", "low"] = "medium"
    frequency: int = 0  # 0 if not found, else strict case-insensitive occurrence count

class KnockOutCheck(BaseModel):
    criterion_type: Literal["location", "contract_type", "experience_years",
                            "language", "education_level", "work_permit"]
    requirement_text: str         # What the offer demands (e.g. "5 ans d'expérience min")
    user_profile_value: Optional[str] = None  # What the profile has; None if absent
    status: Literal["pass", "fail", "unknown"]
    # "unknown" = offer does not mention criterion OR profile has no value for it

class ATSValidation(BaseModel):
    # Legacy fields (always populated — backward-compat)
    score: int                    # = weighted_score (0–100) — see Weighted ATS Score section
    passed: bool                  # True if weighted_score >= 75
    missing_keywords: List[str]   # [km.keyword for km in keyword_matrix if not km.is_found]
    formatting_issues: List[str]  # Always [] (reserved for future use)
    recommendations: List[str]   # = [feedback_summary] if non-empty
    # ATS Matrix (all have defaults for backward-compat)
    keyword_matrix: List[KeywordMatch] = []
    ats_readability: Literal["high", "medium", "low"] = "medium"
    feedback_summary: str = ""    # 2-3 sentence LLM summary
    knock_out_checks: List[KnockOutCheck] = []
    raw_pdf_text: str = ""        # Full unaltered pypdf extraction — NEVER LLM-processed
```

> **Weighted score formula** (computed Python-side in `GatekeeperAgent.validate_pdf_content()`):
> ```
> WEIGHT_MAP = {"high": 3, "medium": 2, "low": 1}
> weighted_score = floor(found_weight / total_weight × 100)
> ```
> High-importance keywords count 3× more than low-importance ones.
>
> **KO Check semantics**: LLM applies semantic reasoning — e.g. city "Genève" satisfies `location = "basé en Suisse"`. `status = "unknown"` when the offer does not specify the criterion OR when the profile has no relevant value. Never `"fail"` due to missing data alone.
>
> **`raw_pdf_text` guarantee**: Set directly in `GatekeeperAgent.validate_pdf_content()` as `raw_pdf_text=pdf_text` — the full, non-truncated string received from `services.py`. The LLM only receives the first 3 000 characters; the full text bypasses the LLM entirely.

---

## 🏛️ Frontend State Management — Zustand Slices Architecture

The former monolithic `useProfileStore.ts` has been dismantled. State is now managed via **5 slices** merged into a single `useAppStore`:

### Store Entry Point: `stores/useAppStore.ts`

```typescript
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AppStore } from './types';
import { createProfileSlice } from './slices/createProfileSlice';
import { createCompassSlice } from './slices/createCompassSlice';
import { createChatSlice } from './slices/createChatSlice';
import { createCvGenSlice } from './slices/createCvGenSlice';
import { createTrackerSlice } from './slices/createTrackerSlice';

export const useAppStore = create<AppStore>()(
  persist(
    (...a) => ({
      ...createProfileSlice(...a),
      ...createCompassSlice(...a),
      ...createChatSlice(...a),
      ...createCvGenSlice(...a),
      ...createTrackerSlice(...a),
    }),
    {
      name: 'superapp-profile-store',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        skills: state.skills,
        interviews: state.interviews,
        pendingSuggestions: state.pendingSuggestions,
        preferences: state.preferences,
      }),
    }
  )
);
```

### Slice Overview

| Slice | File | Interface | State | Actions |
|-------|------|-----------|-------|---------|
| **Profile** | `slices/createProfileSlice.ts` | `ProfileSlice` | `activeRagDocuments: File[]`, `libraryDocuments: DocumentMetadata[]`, `skills: string[]`, `interviews[]`, `hasUnsavedChanges: boolean` (volatile) | `addRagDocument`, `setLibraryDocuments`, `addInterviewAnswer`, `updateSkills`, `setHasUnsavedChanges` |
| **Compass** | `slices/createCompassSlice.ts` | `CompassSlice` | `preferences: CareerCompassData` | `updatePreferences` |
| **Chat** | `slices/createChatSlice.ts` | `ChatSlice` | `pendingSuggestions: SuggestedChange[]`, `isTyping: boolean` | `addPendingSuggestions`, `acceptSuggestion`, `rejectSuggestion`, `clearSuggestions` |
| **CvGen** | `slices/createCvGenSlice.ts` | `CvGenSlice` | `cvGenSessionId: string \| null`, `sseClientId: string \| null`, `agentStatuses: Record<AgentIdentifier, AgentState>`, `isSseConnected: boolean` | `setSseClientId`, `updateAgentStatus`, `resetAgentStatuses` |
| **Tracker** | `slices/createTrackerSlice.ts` | `TrackerSlice` | `applications: Application[]`, `isLoadingTracker: boolean` | `fetchApplications`, `addApplication`, `updateApplication`, `removeApplication`, `uploadEmails`, `fetchEmails`, `analyzeTrackerData` |

> **TrackerSlice**: Consumed by a complete Kanban view in `/apps/job-hunter/tracker/page.tsx`. Data is always fetched from the backend on mount (`fetchApplications`). This slice is **NOT persisted** to `localStorage` (excluded from `partialize` in `useAppStore.ts`). All CRUD actions call the backend REST API and optimistically update local state.
>
> **Email & AI actions**: `uploadEmails(appId, files)` calls `POST /applications/{id}/emails`; `fetchEmails(appId)` calls `GET /applications/{id}/emails`; `analyzeTrackerData()` calls `POST /applications/analyze-tracker` and returns the `TrackerAnalysisResponse` (summary + suggestions). The `TrackerAIAdviceModal` component consumes the response and renders suggestions using shared `ProposalCardUI`. This demonstrates cross-slice actions, as accepted AI Advice from the tracker merges directly into the `ProfileSlice`.

> **SSE State**: `CvGenSlice` includes `sseClientId`, `agentStatuses`, and `isSseConnected` fields. The backend infrastructure (`SSEManager`, SSE endpoint, `AgentStatusEvent` models) is fully implemented, and the frontend consumes these via the `useAgentStream` hook and the `HorizontalAgentStepper` component.

### Type Utilities

```typescript
// stores/types.ts
export type AppStore = ProfileSlice & CompassSlice & ChatSlice & CvGenSlice & TrackerSlice;
export type AppStateCreator<T> = StateCreator<AppStore, [], [], T>;
```

> **Cross-slice access**: Each `createXxxSlice` function receives the full `AppStore` via `get()`, enabling cross-slice communication (e.g., `createChatSlice` can read `preferences` from `CompassSlice`).

### Persistence Policy

| Field | Persisted to localStorage? |
|-------|---------------------------|
| `skills` | ✅ Yes |
| `interviews` | ✅ Yes |
| `pendingSuggestions` | ✅ Yes |
| `preferences` | ✅ Yes |
| `activeRagDocuments` (File[]) | ❌ No — non-serializable |
| `libraryDocuments` (DocumentMetadata[]) | ❌ No — fetched from backend on mount |
| `isTyping` | ❌ No — volatile |
| `hasUnsavedChanges` | ❌ No — volatile (triggers useAutoSave which includes Pre-save validation, beforeunload blocks exit, keepalive: true ensures final save on unmount) |
| `cvGenSessionId` | ❌ No — volatile |
| `sseClientId` | ❌ No — volatile (generated per generation run) |
| `agentStatuses` | ❌ No — volatile (real-time SSE data, reset each run) |
| `isSseConnected` | ❌ No — volatile (connection state) |
| `applications` (TrackerSlice) | ❌ No — fetched from backend on mount |
| `isLoadingTracker` | ❌ No — volatile |

### Component → Slice Mapping

Components should import `useAppStore` with **shallow selectors** to minimize re-renders:

```typescript
// ✅ Good — selective, causes re-render only when `preferences` changes
const preferences = useAppStore((s) => s.preferences);

// ❌ Bad — grabs entire store, re-renders on any change
const store = useAppStore();
```

---

## 🏗️ Tech Stack

### Backend

| Package | Purpose |
|---------|---------|
| `fastapi` + `uvicorn` | Web framework + ASGI server |
| `pydantic` + `pydantic-settings` | Data validation + config |
| `openai` + `instructor` | LLM calls (OpenRouter or Antigravity) + structured output |
| `faiss-cpu` | Vector similarity search (RAG) |
| `pypdf` | PDF text extraction |
| `typst` | PDF generation (primary) |
| `playwright` | HTML→PDF rendering (alternative) |
| `jinja2` | HTML template rendering |
| `tiktoken` | Token counting for chunking |
| `cachetools` | LLM response caching in `agents.py` (`OpenRouterClient`) |
| `google-genai` | Google AI SDK (available) |
| `beautifulsoup4` + `lxml` | HTML parsing / cleaning (Job Hunter extractor fast path) |
| `requests` | HTTP client (Job Hunter extractor + scraper) |
| `apscheduler` | Async cron scheduler (daily scraper job in FastAPI lifespan) |
| `playwright-stealth` | Stealth patches for headless Chromium (Job Hunter extraction fallback) |

### Frontend

| Package | Purpose |
|---------|---------|
| `next` 15.1.6 | React framework (App Router) |
| `react` 19.0.0 | UI library |
| `tailwindcss` 3.4 | Utility-first CSS |
| `zustand` 5.0 | State management (Slices pattern) |
| `lucide-react` | Icons |
| `@radix-ui/*` | Accessible UI primitives (Dialog, Tooltip) |
| `@dnd-kit/*` | Drag and Drop primitives (core, sortable, utilities) |
| `axios` | HTTP client |
| `react-markdown` + `remark-gfm` | Markdown rendering in chat |
| `react-pdf` | PDF preview |
| `sonner` | Toast notifications (success/error alerts) |

---

## 💡 Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| "Invalid JSON / EOF" in Chat | Reasoning model (DeepSeek/Nemotron) puts JSON in `reasoning` field | `agents.py` has `_fallback_raw_call()` that extracts from `<think>` tags. Or switch to `claude-3.5-sonnet`. |
| Flags not showing | Windows doesn't support flag emojis | System uses 🌍 for all languages (cross-platform). |
| Input disappears on long chat | CSS overflow issue | Parent must be `h-screen` + `overflow-hidden`, only message list gets `overflow-y-auto`. |
| "Service not initialized" | Missing `.env` or invalid API key | Set API key via `POST /settings` or create `backend/.env`. |
| `POST /documents` returns 413 | File exceeds 2 MB limit | Compress or split the document before uploading. |
| `POST /documents` returns 409 | FAISS index already has 3 documents | Delete one via `DELETE /documents/{id}` before uploading more. |
| `requires_input` but session expired | More than 30 min elapsed between Phase 1 and resume | Call `POST /generate-cv` again to start a new session. |
| Typst / PDF Generation fails silently | Typst binary is missing from system PATH | Install Typst natively (`winget install typst` or `brew install typst`). |
| Playwright extraction fails | Chromium browser is missing | Run `playwright install chromium` inside the backend virtual environment. |

---

## 🔄 Key Workflows

### 1. Profile Architect (Chat → Suggestions → Save)

```
User types message
    → POST /profile/interview/chat (message + history + current_profile)
    → InterviewerAgent.interview_user() (multi-turn: system prompt + history + user message)
    → services.py _filter_redundant_suggestions() — against live profile.json
    → Response: { response, suggested_changes[] }
    → Frontend shows SuggestionCards
    → User clicks "Validate"
    → Frontend merges into profile state
    → PUT /profile (full UserProfile JSON)
    → Saved to storage/profile.json
```

### 2. CV Generation — Two-Step Flow

```
── SETUP ──────────────────────────────────────────────────────────────
User uploads context docs (PDF/TXT)
    → POST /documents (max 3 files, max 2 MB each)
    → Indexed into ephemeral FAISS (storage/vectors/)

User pastes or uploads Job Posting
    → POST /utils/extract-pdf-text  [optional, PDF only — NOT indexed]
    → Returns text → user copies to generation form

── PHASE 1  (POST /generate-cv) ───────────────────────────────────────
    → Pre-Purge: FAISS index + storage/vectors/ wiped (vector_store.purge_all())
    → Re-index documents from imports/ folder
    → Load storage/profile.json + career_goals
    → Architect → CVBlueprint
    → Writer → WriterCVOutput (draft)
    → Auditor → VerificationResult
    → Interrogator → List[MissingInformation]

    If any MissingInformation.priority ≥ 3:
        → Serialize pipeline state to `suspended_sessions` SQLite table (TTL=30 min, enforced at read)
        → Return { status: "requires_input", session_id, questions[] }

    If all priorities < 3:
        → Continue directly to Phase 2 (single HTTP response)

── PHASE 2  (POST /generate-cv/resume  OR  continuation of Phase 1) ──
    → Load session state from `suspended_sessions` SQLite table (TTL check at read)
    → Session row is DELETED immediately after successful load (idempotence / replay-attack guard)
    → Inject positive answers into profile context (_interrogator_answers[])
    → Writer re-run with enriched profile
    → PDF generation (TypstPDFGenerator)
    → Gatekeeper → ATSValidation (weighted score — see model section)
         inputs: pdf_text (full pypdf) + job_keywords + cv_data + user_profile + job_text
         outputs: weighted_score (Python-side), keyword_matrix[] (with importance + frequency),
                  knock_out_checks[], ats_readability, feedback_summary,
                  raw_pdf_text (never LLM-processed)
    → Save CV JSON + TXT to exports/
    → Feedback Loop:
        - InterviewerAgent.extract_suggestions_from_answers() [1 LLM call, batch]
        - _filter_redundant_suggestions() against LIVE profile.json (fresh read)
        - Build extracted_suggestions[]
    → _save_history_snapshot() → cv_history_id (UUID)
    → Return { status: "completed", cv_data, pdf_path,
               ats_validation, verification, missing_info, logs,
               extracted_suggestions[],
               cv_history_id, job_title, company }

── POST-GENERATION (Application Tracker integration) ───────────────────
Frontend receives response with cv_history_id, job_title, company
    → TrackerProposalToast appears (non-blocking, bottom-right)
    → User clicks "Ajouter au Tracker" or dismisses
    → If accepted: POST /applications (via TrackerSlice.addApplication)
       with { job_title, company, application_date: today,
              cv_history_id, documents_sent: [pdf_path] }
    → Application appears in /apps/job-hunter/tracker page

User reviews extracted_suggestions (if any)
    → User accepts/rejects via frontend SuggestionCards
    → PUT /profile to save accepted suggestions
    → storage/profile.json updated (user-initiated only)
```

> **Ephemeral RAG Rule**: The FAISS index is NOT persistent across generations. It is wiped at the start of every `POST /generate-cv` call (`purge_all()`) and rebuilt from the current contents of `imports/`. This prevents cross-contamination between generation runs.

> **Profile Immutability Rule**: The CV generation pipeline NEVER writes to `storage/profile.json`. Suggestions are returned as `extracted_suggestions` in the response. Only `PUT /profile` (user-triggered) causes a profile write.

### 3. CV Auto-Fill (Upload → Parse → Profile)

```
User uploads PDF/TXT CV
    → POST /profile/parse-cv
    → pypdf extracts text
    → cv_parser_persona.txt prompt
    → CVParserAgent outputs structured UserProfile JSON
    → Overwrites storage/profile.json
```

### 4. AI Settings (Frontend → Backend)

```
User opens Settings Modal (gear icon in Sidebar)
    → SettingsModal.tsx loads current settings via GET /settings
    → User selects Provider: Antigravity | OpenRouter
    → User selects Model from provider-specific list
    → User enters API Key (toggle eye icon to show/hide)
    → POST /settings (FormData: provider, model, api_key)
    → Backend updates SQLite (database.py)
    → Service re-initializes with new credentials on next call
```

### 5. History & Hydration (Read-Only Snapshot Mode)

```
── LIST ─────────────────────────────────────────────────────────────────
GET /cv-history[?limit=50&offset=0]
    → Queries cv_history table (storage/cv_generator.db)
    → Returns List[CVHistoryListItem] ordered by generated_at DESC
    → Each item: { id, job_title, company, generated_at, ats_score }

── DETAIL (load past CV) ─────────────────────────────────────────────────
GET /cv-history/{id}
    → Returns CVHistoryDetail ↓
    → Frozen fields:
        job_description_text  ← original job posting text passed to /generate-cv
        cv_data               ← CVData JSON at generation time (immutable snapshot)
        pdf_path              ← absolute path to PDF on disk (may no longer exist)
        gatekeeper_validation ← ATS report (score, missing_keywords, recommendations)

    Frontend usage (Read-Only mode):
        Display cv_data as a non-editable CV preview.
        Show gatekeeper_validation as the "Robot View" analysis panel.
        Do NOT mix snapshot cv_data with live storage/profile.json — they are
        independent data sources.

── DELETE (with cascade) ─────────────────────────────────────────────────
DELETE /cv-history/{id}
    → 1. Fetch pdf_path from DB row
    → 2. DELETE row from cv_history
    → 3. Attempt unlink: <stem>.pdf, <stem>.txt, <stem>.json in exports/
         Missing files are silently skipped.
    → Returns { status: "deleted", id, deleted_files: ["...pdf", "...txt", "...json"] }

── AUTO-SAVE (transparent to user) ──────────────────────────────────────
Every POST /generate-cv or POST /generate-cv/resume that reaches status="completed"
    → _run_phase2() calls _save_history_snapshot() before returning the response
    → Errors in snapshot saving are caught and logged — they NEVER abort the response
    → The cv_history entry is created even if /generate-cv is called with no phases
       suspended (direct path through Phase 1 → Phase 2)
```

> **History is append-only**: there is no `PUT /cv-history/{id}` endpoint. Snapshots cannot be edited. If a user re-generates a CV for the same job offer, a new snapshot is created with a new UUID.

### 6. Job Hunter Automation & Extraction

```
── DAILY SCRAPER (APScheduler — runs inside FastAPI lifespan) ────────────
FastAPI startup (lifespan)
    → init_jobs_db()  (creates tables + FTS5 index in storage/jobs.db)
    → AsyncIOScheduler.start()
    → CronTrigger(hour=12, minute=0)  → _scheduled_scraper_run()

_scheduled_scraper_run():
    → scrapers.jobroom_scraper.run(query="", max_pages=3)
        → Instantiates `JobRoomScraper` using Playwright with stealth network interception (`page.on("response")`). Uses an asyncio loop patch (`ProactorEventLoopPolicy`) for Windows compatibility.
        → Strategy: Navigates to frontend (`job-room.ch/jobs`) and intercepts API JSON responses to completely bypass the SECO 401 Unauthorized API error.
        → "Data Lake" functioning: Runs globally (agnostic `query=""`) to mass-collect all jobs into the local DB. The frontend then executes local FTS5 search on this lake.
        → Parse intercepted result → Clean HTML tags (titles/companies) with Regex → `upsert_job()` into `job_listings`
          (INSERT OR IGNORE — URL uniqueness prevents duplicates)
        → purge_expired_jobs(days=30) — TTL-based cleanup
        → log_scraper_run(status, jobs_added, error_message)
              → Inserts row into scraper_logs

FastAPI shutdown (lifespan)
    → scheduler.shutdown(wait=False)

── ON-DEMAND EXTRACTION (GET /jobs/{id}/details) ─────────────────────────
Frontend clicks a job card
    → GET /jobs/{job_id}/details
    → get_job_by_id(job_id) — resolve URL from SQLite
    → extract_job_details(url)  [scrapers/extractor.py]
        ┌─────────────────────────────────────────────────────┐
        │  1. Fast Path (_extract_fast)                       │
        │     • Pick random browser profile (4 profiles:      │
        │       Chrome/Win, Firefox/Mac, Safari/Mac, Chrome/  │
        │       Android) — full headers including Sec-* and   │
        │       Accept-Language                               │
        │     • requests.get(url, headers=profile, timeout=10)│
        │     • BeautifulSoup (lxml) → strip script/style/    │
        │       nav/footer/header → extract <main>|<article>| │
        │       <body> text                                   │
        │     • IF error OR len(text) < 250: → go to Step 2   │
        │     • ELSE: return {text, error: null}              │
        └────────────────────┬────────────────────────────────┘
                             │ fallback
        ┌────────────────────▼────────────────────────────────┐
        │  2. Stealth Path (_extract_stealth)                 │
        │     • playwright.chromium.launch(headless=True)     │
        │     • stealth_async(page)  [playwright-stealth]     │
        │     • page.goto(url, wait_until="domcontentloaded", │
        │       timeout=15000)                                │
        │     • wait_for_timeout(1000) — let JS frameworks    │
        │       hydrate                                       │
        │     • page.content() → BeautifulSoup → clean text   │
        │     • Return {text, error: null}                    │
        │       OR {text: null, error: "stealth_failed"}      │
        └─────────────────────────────────────────────────────┘
    → Return { full_text, title, company, source, url }
      OR { error: "proxy_failed", url } (frontend offers direct link)
```

> **Scraper is autonomous**: `jobroom_scraper.py` can also be run as a standalone CLI script (`python scrapers/jobroom_scraper.py --query "..." --location "..." --max-pages N`). When run via APScheduler inside FastAPI, it executes in a background thread (blocking I/O).
>
> **Frontend monitoring**: The Job Hunter page (`frontend/apps/job-hunter/page.tsx`) calls `GET /jobs/status` on mount and renders a colored health dot next to the title: 🟢 `success`, 🟡 `warning` (0 new jobs), 🔴 `error`, ⚪ no data. The dot shows a tooltip on hover with the last run date and result.
>
> **Career Compass integration**: The Job Hunter page reads `preferences.targetPositions[0]` and `preferences.targetLocations[0]` from the Zustand `CompassSlice` to auto-fill the search fields on mount.
>
> **Frontend Integration & UX Bridge**: The frontend (`page.tsx`) uses Zustand (`useAppStore` -> `CompassSlice`) to sync career preferences into search inputs, and provides devoted buttons to purge the cache or run the scraper manually. Crucially, clicking a job card opens the `JobDetailsSheet`. From there, clicking the "Générer un CV" button acts as a bridge.

### 7. Sourcing Bridge (Job Hunter -> CV Gen)

```
── SESSION STORAGE BRIDGE ──────────────────────────────────────────────
User browses jobs in Job Hunter (/apps/job-hunter)
    → User clicks on a job offer card to view details
    → Opens JobDetailsSheet
    → User clicks "Générer un CV"
    → Clic sur une offre -> Écriture dans sessionStorage
      (The app writes the job's full_text into `sessionStorage('superapp_pending_job_text')`)
    → Redirection to /apps/cv-generator
    → Lecture et Auto-Fill au montage du CV Generator
      (The CV Generator immediately reads the session storage on mount and pre-fills the text area)
    → Nettoyage du cache
      (The key `superapp_pending_job_text` is then deleted from sessionStorage to prevent accidental reuse)
```

---

## 🗺️ Career Compass (CareerWidgets.tsx)

The **Career Compass** is the strategic preferences section of the Profile page. It is a separate UI widget (`CareerWidgets.tsx`) mapped to `preferences: CareerPreferences` in the backend.

### `CareerCompassData` (frontend type)

| Field | Type | Backend mapping |
|-------|------|-----------------|
| `targetPositions` | `string[]` | `preferences.roles.target_roles` |
| `acceptedPositions` | `string[]` | `preferences.roles.accepted_roles` |
| `salaryMin` | `number` | `preferences.salary.min_acceptable` |
| `salaryMax` | `number` | `preferences.salary.target` |
| `salaryPeriod` | `"annual" \| "hourly"` | `preferences.salary.period` |
| `workMode` | `"remote" \| "hybrid" \| "onsite" \| ""` | `preferences.work.remote_policy` |
| `remoteDaysMin` | `number` | `preferences.work.min_remote_days` |
| `contractTypes` | `Record<"cdi"\|"cdd"\|"freelance", ""\|"wanted"\|"excluded">` | `preferences.contract_types` |
| `targetLocations` | `string[]` | `preferences.target_locations` (generalized: cantons, cities, countries) |
| `dealBreakers` | `string[]` | `preferences.deal_breakers` |

### Target Locations Widget

Section "Lieux & Cantons Ciblés" (FR) / "Target Locations & Cantons" (EN):
- Supports **Swiss canton autocomplete** (26 cantons in French).
- Also supports **free-text entry** for any city, country, or region.
- Stores all locations in `targetLocations` array (frontend) → `target_locations` (backend).
- The `InterviewerAgent` can also suggest locations via `SuggestedChange` with `type: "location"`.

---

## 🛠️ Common Tasks

Quick reference for mapping common development tasks to the relevant files:

| Task | Files / Folders to Modify |
|------|---------------------------|
| **Add or modify an Agent** | `backend/agents.py` (logic), `backend/prompts/` (persona txt) |
| **Add a new API Endpoint** | `backend/api.py`, `backend/models.py` (payloads) |
| **Modify CV Generation Flow** | `backend/services.py` (`CVGenerationService`), `backend/api.py` |
| **Add a DB column/table** | `backend/database.py` (CRUD), `backend/database_setup.py` (schema/migration), `backend/models.py` |
| **Update frontend state/store** | `frontend/stores/slices/*.ts`, `frontend/stores/useAppStore.ts` |
| **Add UI Component** | `frontend/components/` or appropriate app subfolder |

---

## 🚧 Known Gaps / Planned Work

This section lists intentionally unimplemented or pending features. Do NOT attempt to "complete" these unless explicitly instructed, as they may be pending design decisions.

- **Formatting Issues (ATS Validation):** The `formatting_issues` list in `ATSValidation` is always `[]` and is explicitly reserved for future use.
- **Email Cascade Deletion:** The SQL schema indicates that deleting an application should cascade-delete its associated emails (application_emails table) and .eml files on disk, but this is not yet implemented on the backend.

