import os
import uuid
from datetime import datetime
from fastapi import FastAPI, UploadFile, File, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List

# ── Security & Middleware ──────────────────────────────────────────────────────
from app.services.security_middleware import RateLimitMiddleware, SecurityHeadersMiddleware

# ── Existing ATS services ──────────────────────────────────────────────────────
from app.services.pdf_extractor import extract_pdf_text
from app.services.entity_parser import parse_resume_via_apilayer, map_apilayer_to_profile
from app.services.ats_evaluator import evaluate_ats_score
from app.services.session_manager import save_session

# ── AI Interview Engine routers ────────────────────────────────────────────────
from app.routers import interview as interview_router
from app.routers import evaluate as evaluate_router
from app.routers import report as report_router
from app.routers import code as code_router
from app.routers import stress_analysis as stress_router
from app.routers import dsa_interview as dsa_router  # Live DSA compiler + AI code review
from app.routers import ws_interview
from app.routers import ws_audio          # Hybrid audio pipeline WebSocket
from app.routers import chat as chat_router
from app.routers import rag as rag_router
from app.routers import vent_rag as vent_router  # Voice & Text Recovery RAG Engine
from app.routers import pivot as pivot_router        # Rebuilt Pivot RAG Engine
from app.routers import admin as admin_router        # Protected Admin RBAC Router
from app.routers import avatar as avatar_router      # Photorealistic HF Avatar Router
from app.routers import neurospeak as neurospeak_router  # NeuroSpeak Communication Lab

# ── Environment & Production Debug Settings ────────────────────────────────────
ENVIRONMENT = os.getenv("ENVIRONMENT", "production").lower()
DEBUG_MODE = os.getenv("DEBUG", "false").lower() in ("true", "1")
ENABLE_DOCS = os.getenv("ENABLE_DOCS", "false").lower() in ("true", "1") or DEBUG_MODE

app = FastAPI(
    title="Neroprep — AI Placement Platform",
    description="ATS Resume Analysis + Real-Time AI Mock Interview Engine powered by Gemini 2.0.",
    version="2.0.0",
    docs_url="/docs" if ENABLE_DOCS else None,
    redoc_url="/redoc" if ENABLE_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_DOCS else None,
)

# ── Security Middlewares (Rate Limiting + Headers) ────────────────────────────
app.add_middleware(RateLimitMiddleware, max_requests_per_minute=120)
app.add_middleware(SecurityHeadersMiddleware, is_production=(ENVIRONMENT == "production"))

# ── Restricted Production CORS ────────────────────────────────────────────────
raw_origins = os.getenv("ALLOWED_ORIGINS", "")
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()] if raw_origins else [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:5173",
    "https://neuroprep.vercel.app",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^(https:\/\/.*\.vercel\.app|https:\/\/.*\.onrender\.com|http:\/\/(localhost|127\.0\.0\.1)(:[0-9]+)?)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Mount AI Interview Engine routers ─────────────────────────────────────────
app.include_router(interview_router.router, prefix="/api/interview")
app.include_router(evaluate_router.router, prefix="/api/evaluate")
app.include_router(report_router.router,   prefix="/api/report")
app.include_router(code_router.router,     prefix="/api/code")
app.include_router(dsa_router.router,      prefix="/api/dsa")   # Live DSA compiler
app.include_router(chat_router.router,     prefix="/api/chat")  # Emotional Placement Mentor
app.include_router(rag_router.router,      prefix="/api/rag")   # Hybrid YouTube Video RAG Engine
app.include_router(vent_router.router,     prefix="/api/vent")  # Voice & Text Recovery RAG Engine
app.include_router(pivot_router.router)                         # Rebuilt Pivot RAG (/api/pivot/chat)
app.include_router(admin_router.router,    prefix="/api/admin") # Protected Admin RBAC Router
app.include_router(avatar_router.router,   prefix="/api/avatar") # Photorealistic HF Avatar Router
app.include_router(neurospeak_router.router, prefix="/api/neurospeak") # NeuroSpeak Communication Lab
app.include_router(stress_router.router)    # Spatiotemporal & rPPG Stress API
app.include_router(ws_interview.router)   # WebSocket at /ws/{session_id}
app.include_router(ws_audio.router)       # Audio pipeline at /ws/audio/{session_id}

# ── Health Check & Root Endpoints (Supports Render HEAD & GET checks) ─────────
@app.api_route("/", methods=["GET", "HEAD"])
async def root():
    return {
        "status": "healthy",
        "service": "Neuroprep AI Placement Platform",
        "version": "2.0.0"
    }

@app.api_route("/health", methods=["GET", "HEAD"])
@app.api_route("/api/health", methods=["GET", "HEAD"])
async def health_check():
    return {
        "status": "healthy",
        "service": "Neuroprep AI Platform",
        "version": "2.0.0",
        "timestamp": datetime.utcnow().isoformat() + "Z"
    }


# ══════════════════════════════════════════════════════════════════════════════
# EXISTING ATS / Resume endpoints (preserved from v1)
# ══════════════════════════════════════════════════════════════════════════════

class ContactInfo(BaseModel):
    github: str = ""
    linkedin: str = ""

class TechSkills(BaseModel):
    languages: List[str] = []
    frameworks: List[str] = []
    tools_cloud: List[str] = []

class ProjectItem(BaseModel):
    title: str
    technologies: List[str] = []
    has_metrics: bool
    raw_text: str

class EduItem(BaseModel):
    degree: str
    year: str

class ParsedProfile(BaseModel):
    contact: ContactInfo
    technical_skills: TechSkills
    projects: List[ProjectItem] = []
    experience_level: str
    education: List[EduItem] = []

class AtsSummary(BaseModel):
    overall_score: int
    keyword_alignment_score: int
    quantifiable_impact_score: int
    formatting_readability_score: int

class AtsInsights(BaseModel):
    missing_high_priority_keywords: List[str] = []
    detected_strong_domains: List[str] = []
    actionable_resume_improvements: List[str] = []

class SessionStartResponse(BaseModel):
    status: str = "success"
    session_id: str
    created_at: str
    ats_summary: AtsSummary
    parsed_profile: ParsedProfile
    ats_insights: AtsInsights




@app.post("/api/v1/session/start-from-resume", response_model=SessionStartResponse)
async def start_session_from_resume(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only PDF resume files are supported.")

    try:
        file_bytes = await file.read()
        raw_text, blocks = extract_pdf_text(file_bytes)

        if not raw_text.strip():
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Could not extract readable text from the uploaded PDF.")

        apilayer_data = parse_resume_via_apilayer(file_bytes)
        if not apilayer_data:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Resume Parser API failed. Please verify your API key.")

        parsed_data = map_apilayer_to_profile(apilayer_data)
        exp_entries = apilayer_data.get("experience", [])
        target_role = exp_entries[0].get("job_title", "Software Engineer") if exp_entries else "Software Engineer"

        ats_evaluation = evaluate_ats_score(raw_text, parsed_data, target_role)

        session_id = f"sess_{uuid.uuid4().hex}"
        created_at = datetime.utcnow().isoformat() + "Z"
        session_payload = {
            "session_id": session_id,
            "created_at": created_at,
            "ats_summary": ats_evaluation["summary"],
            "parsed_profile": parsed_data,
            "ats_insights": ats_evaluation["insights"]
        }
        save_session(session_id, session_payload)

        return SessionStartResponse(
            session_id=session_id,
            created_at=created_at,
            ats_summary=AtsSummary(**ats_evaluation["summary"]),
            parsed_profile=ParsedProfile(**parsed_data),
            ats_insights=AtsInsights(**ats_evaluation["insights"])
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Error during resume parsing: {str(e)}")
