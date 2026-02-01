# AI-Native CV Generator - Agent Guide

This guide helps AI agents work effectively in the AI-Native CV Generator codebase.

## 📂 Project Structure

```
ProjectPostulationAuto/
├── backend/              # Python backend (FastAPI)
│   ├── agents.py         # Penta-Agents system
│   ├── api.py            # FastAPI endpoints
│   ├── services.py       # Main workflow orchestration
│   ├── models.py         # Pydantic data models
│   ├── config.py         # Configuration settings
│   └── requirements.txt  # Python dependencies
│
├── frontend/             # Next.js frontend
│   ├── app/              # Next.js pages
│   │   └── apps/         # Sub-applications (cv-generator, profile, etc.)
│   ├── components/       # React components
│   │   ├── profile/      # Profile editor components (6 modules)
│   │   ├── ui/           # Shared UI primitives
│   │   └── Sidebar.tsx   # Main navigation
│   └── package.json      # Node.js dependencies
│
├── storage/              # Persistent data
│   ├── vectors/          # FAISS vector store
│   ├── imports/          # Source documents
│   └── exports/          # Generated CVs
│
└── imports/              # Document uploads
```

## 🚀 Essential Commands

### Backend (Python)

```bash
# Install dependencies
cd backend
python -m venv venv
source venv/bin/activate  # Linux/Mac
venv\Scripts\activate     # Windows
pip install -r requirements.txt

# Run backend server
python main.py

# Run tests
python -m pytest test_*.py -v

# Run specific test
python test_agents.py
python test_database.py
```

### Frontend (Node.js)

```bash
# Install dependencies
cd frontend
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Run linter
npm run lint
```

## 🔧 Configuration

### Environment Variables

Create a `.env` file in the `backend/` directory:

```env
OPENROUTER_API_KEY=votre_clé_api
MODEL=anthropic/claude-3.5-sonnet
```

### Settings

- **API Key**: Required for OpenRouter AI operations
- **Model**: Default is `anthropic/claude-3.5-sonnet`
- **Storage Paths**: Configurable in `config.py`
- **Cache**: Enabled by default (1 hour TTL)

## 🏗️ Code Organization

### Backend

- **agents.py**: Contains the Penta-Agents system (Analyst, Writer, Auditor, Interrogator, Gatekeeper)
- **api.py**: FastAPI endpoints for the web API
- **services.py**: Main workflow orchestration and business logic
- **models.py**: Pydantic data models for validation
- **config.py**: Configuration settings using Pydantic

### Frontend

- **app/**: Next.js pages and routing
  - **apps/profile/**: Profile Architect page with tabs, autosave, AI readiness widget
  - **apps/cv-generator/**: CV generation interface
- **components/**: React components
  - **profile/**: Profile editor modules (see below)
  - **ui/**: Shared UI primitives (Button, Card, Input, Label, Textarea)
  - **Sidebar.tsx**: Main navigation with settings, language toggle
- **package.json**: Node.js dependencies and scripts

### Profile Components (`components/profile/`)

| Component | Description |
|-----------|-------------|
| `ProfilePersonalInfo.tsx` | Name, email, phone, location, LinkedIn, portfolio, availability dropdown |
| `ProfileExperiences.tsx` | Dynamic experience entries with dates, current position toggle |
| `ProfileEducation.tsx` | Dynamic education entries with degree, school, year |
| `ProfileSkillsLanguages.tsx` | Tag-based skills + visual A1-C2 language level selector |
| `ProfileProjectsHobbies.tsx` | Projects with technologies tags + hobbies section |
| `AIReadinessWidget.tsx` | Circular score display, section breakdown, contextual AI tips |
| `index.tsx` | Barrel exports for all components and types |

## 📝 Naming Conventions

### Python

- **Variables**: `snake_case` (e.g., `user_documents`, `job_posting`)
- **Functions**: `snake_case` (e.g., `generate_cv`, `ingest_document`)
- **Classes**: `PascalCase` (e.g., `CVGenerationService`, `PentaAgentsSystem`)
- **Constants**: `UPPER_CASE` (e.g., `MAX_RETRIES`, `DEFAULT_MODEL`)

### JavaScript/TypeScript

- **Variables**: `camelCase` (e.g., `userDocuments`, `jobPosting`)
- **Functions**: `camelCase` (e.g., `generateCv`, `ingestDocument`)
- **Components**: `PascalCase` (e.g., `DocumentManager`, `CVPreview`)
- **Constants**: `UPPER_CASE` (e.g., `MAX_RETRIES`, `DEFAULT_MODEL`)

## 🧪 Testing

### Backend Tests

Run all tests:
```bash
cd backend
python -m pytest test_*.py -v
```

Run specific tests:
```bash
python test_agents.py
python test_database.py
python test_pdf_generation.py
python test_system.py
```

### Frontend Tests

Linting:
```bash
cd frontend
npm run lint
```

## 🔄 Workflow

1. **Ingestion**: Documents in `./imports` are automatically scanned and indexed in FAISS
2. **Generation**: User provides job posting → system retrieves top 15 chunks from local DB
3. **Agent Loop**: Analyst → Writer → Auditor → Interrogator → Gatekeeper
4. **Export**: CV saved as JSON and PDF in `./exports`

## 🛠️ Key Components

### Penta-Agents System

1. **Analyst**: Extracts keywords and requirements from job posting
2. **Writer**: Generates CV content based on analysis
3. **Auditor**: Verifies claims against uploaded documents (RAG)
4. **Interrogator**: Identifies missing information
5. **Gatekeeper**: Validates PDF for ATS compatibility

### Vector Database

- **FAISS**: Local vector store for document embeddings
- **EmbeddingGenerator**: Creates embeddings for document chunks
- **VectorStore**: Manages document storage and retrieval

### PDF Generation

- **TypstPDFGenerator**: Generates PDFs using Typst (fallback to WeasyPrint); serves HTML preview via `/cv/{cv_id}/html`.; serves HTML preview via `/cv/{cv_id}/html`.; serves HTML preview via `/cv/{cv_id}/html`.; serves HTML preview via `/cv/{cv_id}/html`.
- **PDF Extraction**: Uses PyPDF2 to extract text from generated PDFs

## 📊 API Endpoints

- `GET /`: Health check
- `GET /settings`: Get user settings
- `POST /settings`: Update user settings
- `POST /upload-documents`: Upload and index documents
- `GET /documents`: List indexed documents
- `POST /generate-cv`: Generate CV
- `GET /cv/{id}`: Get CV data
- `GET /cv/{id}/pdf`: Download PDF
- `GET /cv/{id}/text`: Download text
- `GET /logs`: Get agent logs
- `GET /stats`: Get system statistics
- `GET /health`: Detailed health check

### User Profile Endpoints

- `GET /profile`: Load user profile from `storage/profile.json` (creates empty if not exists)
- `PUT /profile`: Validate and save user profile data
- `GET /profile/completeness`: Returns completeness score (0-100%) + suggested next actions
- `POST /profile/parse-cv`: **Auto-fill magic** - Upload a CV (PDF/TXT/MD) and AI extracts structured profile data

## 👤 User Profile System

The User Profile module provides **structured factual information** that serves as the primary source of truth for CV generation.

### Profile Structure (`models.py`)

```python
UserProfile:
  personal_info:     # first_name, last_name, email, phone, address, linkedin_url, etc.
  education: []      # school, degree, start_date, end_date, description
  experiences: []    # company, position, start_date, end_date, description, tech_stack
  languages: []      # language, level (CEFR: A1-C2, Native)
  projects: []       # name, description, technologies, url
  hobbies: []        # name, description
  skills: []         # list of skill tags
```

### Profile Priority in CV Generation

When generating CVs, the system follows this priority:
1. **PROFILE JSON** - Source of truth for dates, names, companies, schools
2. **RAG (User Documents)** - Used ONLY to enrich descriptions if profile is succinct

### Agent Integration

- `WriterAgent.generate_cv_content()` accepts `user_profile: Optional[Dict]`
- `PentaAgentsSystem.generate()` accepts and passes `user_profile` to Writer
- `services.py > generate_cv()` loads profile from `storage/profile.json`
- `writer_persona.txt` contains critical instruction for profile priority
- `CVParserAgent.parse_cv_to_profile()` extracts structured data from raw CV text using LLM

## 🛡️ Security & Privacy

- **Local Storage**: All data stored locally (no cloud)
- **No Authentication**: Designed for personal use
- **Open Source**: Fully transparent codebase
- **API Control**: User controls their OpenRouter API key

## 💡 Gotchas

1. **Typst Dependency**: PDF generation requires Typst installed
2. **OpenRouter API Key**: Must be set before using AI features
3. **Document Formats**: Supports `.txt`, `.md`, and `.pdf` for uploads
4. **Cache System**: Avoids re-paying for unchanged CV parts
5. **Vector Store**: Documents are indexed by chunks for efficient retrieval

## 📚 Documentation

- **API Reference**: `http://localhost:8000/docs` (Swagger UI)
- **Agent Logs**: Backend console + Frontend UI
- **Storage**: `./storage/` directory
- **Exports**: `./exports/` directory

## 🔧 Troubleshooting

### Common Issues

1. **"Service not initialized"**: Set OpenRouter API key in settings
2. **"Typst not found"**: System falls back to WeasyPrint or text export
3. **"Connection refused"**: Ensure both backend and frontend are running
4. **"Rate limit exceeded"**: Check OpenRouter API quota
5. **"Documents not uploaded"**: Verify file formats and sizes (<10MB)

### Debugging

**Backend Logs**:
- Terminal where `main.py` started
- File: `storage/logs/backend.log`

**Frontend Logs**:
- Terminal where `npm run dev` started
- Browser: F12 → Console

## 🎯 Best Practices

1. **Document Size**: Keep documents under 10MB
2. **Chunk Size**: Use 500-1000 word chunks for optimal RAG performance
3. **Cache**: Enable cache to save API costs
4. **Model Selection**: Use `anthropic/claude-3.5-sonnet` for quality, `openai/gpt-4o-mini` for cost savings
5. **Testing**: Run tests after significant changes

## 📝 Notes

- Application is 100% local - no data sent to external servers except OpenRouter API
- All files stored in `./storage/`
- History persists between sessions
- Cache prevents redundant API costs

## 🚀 Planned Frontend Enhancements (Roadmap Items Not Yet Implemented in Backend)
