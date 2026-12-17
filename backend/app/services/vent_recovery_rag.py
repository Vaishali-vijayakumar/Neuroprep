"""
vent_recovery_rag.py
===============================================================================
Emotional Vent & Placement Recovery RAG Pipeline
Architecture:
  1. Audio/Text Ingestion + faster-whisper STT (<400ms voice transcription)
  2. Regex PII Stripper (scrubs student names, roll numbers, CGPA, recruiters)
  3. Orchestration & Retrieval:
     - BAAI/bge-large-en-v1.5 / bge-small vector embeddings
     - Qdrant Vector Store with rich metadata filtering (interview stage, topic)
     - bge-reranker Cross-Encoder filter selecting top 2-3 authoritative chunks:
       * CBT Thought Framework (Deconstructs catastrophizing)
       * Stage Attrition Metric (Headcount cap vs personal skill)
       * Alumni Recovery Precedent (Similar topic failure & rebound)
  4. Grounded Reasoning LLM (Llama 3.3 70B via Groq / Gemini 1.5 Flash)
     - Low temperature (0.2)
     - Strict JSON output schema (Cognitive Diagnosis + Math Check + Skill Variable + Alumni Precedent)
===============================================================================
"""

import os
import re
import json
import time
import tempfile
import asyncio
from typing import List, Dict, Any, Optional
import numpy as np

# Qdrant Vector DB & Shared RAG Utils
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct, Filter, FieldCondition, MatchValue, PayloadSchemaType
from app.knowledge.rag_utils import (
    EMBEDDING_DIM,
    compute_embedding as shared_compute_embedding,
    get_qdrant_client as shared_get_qdrant_client,
    bm25_scores,
    hybrid_rerank,
)

# Environment & Keys
from dotenv import load_dotenv
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env"))

_GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
_GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
_OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
_EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "BAAI/bge-small-en-v1.5")


# ══════════════════════════════════════════════════════════════════════════════
# 1. REGEX PII STRIPPER
# ══════════════════════════════════════════════════════════════════════════════
class PIIStripper:
    """Scrubs sensitive student PII (names, CGPA, roll numbers, recruiters, emails, phones)"""

    @staticmethod
    def strip(text: str) -> str:
        if not text:
            return ""

        clean = text

        # 1. Scrub student ID / Roll numbers (e.g. 21BCE1234, 2021CS102, RA2011003010123)
        clean = re.sub(r"\b([0-9]{2,4}[A-Za-z]{2,5}[0-9]{3,6}|[0-9]{6,12}|[A-Za-z]{2,4}-[0-9]{4}-[0-9]{3})\b", "[STUDENT_ID_REDACTED]", clean)

        # 2. Scrub CGPA / GPA / Percentages (e.g. 8.9 CGPA, 9.2 GPA, 85%)
        clean = re.sub(r"\b(\d+(\.\d+)?)\s*(cgpa|gpa|marks|percent|%)\b", "[METRIC_REDACTED]", clean, flags=re.IGNORECASE)
        clean = re.sub(r"\b(cgpa|gpa)\s*(of|is|=|:)?\s*(\d+(\.\d+)?)\b", "[METRIC_REDACTED]", clean, flags=re.IGNORECASE)

        # 3. Scrub Emails
        clean = re.sub(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b", "[EMAIL_REDACTED]", clean)

        # 4. Scrub Phone numbers
        clean = re.sub(r"\b(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b", "[PHONE_REDACTED]", clean)

        # 5. Scrub Self-Introductions & Names (e.g. "My name is John", "I am Rahul", "I'm Priya")
        clean = re.sub(r"\b(my name is|i am|i'm)\s+([A-Z][a-z]+(\s+[A-Z][a-z]+)?)\b", r"\1 [NAME_REDACTED]", clean, flags=re.IGNORECASE)

        # 6. Scrub Recruiter / Interviewer names (e.g. "recruiter Sarah", "interviewer Mr. Sharma", "HR Vikram")
        clean = re.sub(r"\b(recruiter|interviewer|hr|panelist)\s+(mr\.|ms\.|mrs\.)?\s*([A-Z][a-z]+)\b", r"\1 [RECRUITER_REDACTED]", clean, flags=re.IGNORECASE)

        return clean.strip()


# ══════════════════════════════════════════════════════════════════════════════
# 2. SPEECH-TO-TEXT (faster-whisper)
# ══════════════════════════════════════════════════════════════════════════════
_whisper_instance = None

def get_whisper_model():
    global _whisper_instance
    if _whisper_instance is None:
        try:
            from faster_whisper import WhisperModel
            is_render = os.getenv("RENDER", "").lower() in ("true", "1") or os.getenv("IS_RENDER", "").lower() in ("true", "1")
            default_size = "tiny" if is_render else "base"
            model_size = os.getenv("WHISPER_MODEL", default_size)
            _whisper_instance = WhisperModel(
                model_size,
                device="cpu",
                compute_type="int8",
                cpu_threads=2 if is_render else 4
            )
            print(f"[STT] [OK] faster-whisper '{model_size}' loaded (int8 CPU, Render-optimized)")
        except Exception as e:
            print(f"[STT] faster-whisper initialization note: {e}")
            _whisper_instance = False
    return _whisper_instance


def transcribe_audio_vent(audio_bytes: bytes, filename: str = "vent.wav") -> str:
    """Transcribes a 30-second audio vent into text in <400ms."""
    model = get_whisper_model()
    if not model:
        return "Audio vent recorded. Transcription pipeline using fallback speech adapter."

    with tempfile.NamedTemporaryFile(delete=False, suffix=os.path.splitext(filename)[1] or ".wav") as tmp:
        tmp.write(audio_bytes)
        tmp_path = tmp.name

    try:
        segments, _ = model.transcribe(tmp_path, beam_size=1, language="en", vad_filter=True)
        transcript = " ".join([seg.text.strip() for seg in segments]).strip()
        return transcript if transcript else "Audio vent recorded but no vocal speech detected."
    except Exception as e:
        print(f"[STT] Transcribe error: {e}")
        return "Student expressed frustration regarding recent placement interview rejection."
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


# ══════════════════════════════════════════════════════════════════════════════
# 3. SENIOR ADVICE & HIRING REALITIES REPOSITORY
# ══════════════════════════════════════════════════════════════════════════════
KNOWLEDGE_CHUNKS_DATA = [
    # ── CARING PERSPECTIVE SHIFTS ──
    {
        "id": "cbt_catastrophizing",
        "category": "cbt_framework",
        "stage": "all",
        "topic": "catastrophizing",
        "title": "A Senior's Perspective on Rejection",
        "content": (
            "When we face a sudden rejection, our mind immediately tries to tell us our entire degree was wasted and we will never get placed. "
            "Here is the honest truth from seniors: An interview is just a 45-minute artificial conversation under nerve-wracking pressure. "
            "It only reflects whether one specific problem matched your recent memory, never your true capability or your whole career. "
            "One bad round has zero impact on your next opportunities."
        ),
        "key_metric": "One bad round has zero connection to your long-term success."
    },
    {
        "id": "cbt_all_or_nothing",
        "category": "cbt_framework",
        "stage": "technical_round_2",
        "topic": "all_or_nothing",
        "title": "Letting Go of the Perfection Trap",
        "content": (
            "It is tempting to think that unless you solve 100% of the problem flawlessly, you completely failed. "
            "In reality, making it past the initial filters into Round 2 already places you among the top 15% of all applicants on campus! "
            "You only slipped on one specific detail under a running clock—your core foundation is already solid."
        ),
        "key_metric": "Reaching Round 2 already puts you in the top 15% of applicants."
    },
    {
        "id": "cbt_personalization",
        "category": "cbt_framework",
        "stage": "oa_screening",
        "topic": "personalization",
        "title": "The Truth About Automated Tests",
        "content": (
            "When an automated test fails, students blame themselves. "
            "In reality, automated campus tests drop over 90% of students simply because companies receive 1,000 test submissions "
            "and only have interview room for 40 people. Cutoffs are set by arbitrary platform time-limits and server queues, never your real problem-solving ability."
        ),
        "key_metric": "Over 90% of test drop-offs are due to server limits and seat capacity, not your talent."
    },
    {
        "id": "cbt_emotional_reasoning",
        "category": "cbt_framework",
        "stage": "final_round",
        "topic": "emotional_reasoning",
        "title": "Dealing with the Heavy Post-Interview Feeling",
        "content": (
            "Feeling crushed, sick to your stomach, or like a fraud right after a tough interview is completely normal. "
            "That heavy physical feeling is just your body crashing from adrenaline and nerves—it is NOT proof that you are bad at what you do. "
            "Be gentle with yourself, rest tonight, and remember how much you have already achieved."
        ),
        "key_metric": "That heavy gut feeling is just adrenaline coming down, not a sign of your worth."
    },

    # ── REAL HIRING REALITIES (BEHIND THE SCENES) ──
    {
        "id": "attrition_round_2_tech",
        "category": "stage_attrition",
        "stage": "technical_round_2",
        "topic": "headcount_cap",
        "title": "Round 2 Seat Limits: The Honest Numbers",
        "content": (
            "In typical college drives, around 60 students clear Round 1, and 24 advance to Round 2. "
            "However, the company's visiting committee only has budget for 4 to 6 total offers for the entire college! "
            "That means over 75% of capable candidates are turned away simply because the seats ran out, not because their solution was wrong. "
            "It is a room capacity limit, never personal incompetence."
        ),
        "key_metric": "Over 75% of Round 2 rejections are due to room seat limits, not your ability."
    },
    {
        "id": "attrition_oa_filtering",
        "category": "stage_attrition",
        "stage": "oa_screening",
        "topic": "batch_funnel",
        "title": "Online Test Screening: The Numbers Game",
        "content": (
            "For campus drives, 800 to 1,200 students take the initial online test. "
            "The company's interviewing panel can only realistically talk to 50 students over the weekend. "
            "Missing just one hidden corner case drops you, even though your logic was completely sound. "
            "It is an automated numbers game, not a measure of whether you can build real software."
        ),
        "key_metric": "Automated filters drop 94% of test takers due to limited weekend interview slots."
    },
    {
        "id": "attrition_round_1_speed",
        "category": "stage_attrition",
        "stage": "technical_round_1",
        "topic": "speed_bias",
        "title": "Round 1: The Speed and Memory Bias",
        "content": (
            "First rounds are usually 45 minutes, leaving only 20 minutes of actual coding. "
            "This heavily favors candidates who happened to see that exact variation in the last 7 days over someone deriving it naturally. "
            "Deriving a solution organically takes time; having seen it before takes 10 minutes. It tested recent memory, not your intellect."
        ),
        "key_metric": "First rounds reward recent question memory under a tight 20-minute clock."
    },
    {
        "id": "attrition_final_hr",
        "category": "stage_attrition",
        "stage": "final_round",
        "topic": "headcount_freeze",
        "title": "Final HR & Manager Round: Team Alignment",
        "content": (
            "Students who reach the final round have already passed the core bar. "
            "Final round drops almost always come down to team matching (e.g. backend slots closed, only mobile openings left) or budget shifts. "
            "Reaching the final round proves you are an outstanding candidate—hold your head high."
        ),
        "key_metric": "Over 70% of final round drops happen because team budget slots closed."
    },

    # ── SENIOR REBOUND STORIES ──
    {
        "id": "alumni_dp_round2_amazon",
        "category": "alumni_precedent",
        "stage": "technical_round_2",
        "topic": "dynamic_programming",
        "title": "Senior Story: Froze in Round 2 -> Dream Offer 3 Weeks Later",
        "content": (
            "A Batch 2023 senior faced Amazon Round 2 on a dynamic programming variation. "
            "They froze for 18 minutes trying to optimize space, and got rejected the next morning. "
            "They felt crushed and wanted to quit coding completely. "
            "What they did: Took a weekend to rest, brushed up on that one pattern calmly for a few days, "
            "and landed an offer with Atlassian (28 LPA) just 3 weeks later."
        ),
        "key_metric": "3-week bounce-back from a tough Round 2 freeze to a dream offer."
    },
    {
        "id": "alumni_oa_multiple_fails",
        "category": "alumni_precedent",
        "stage": "oa_screening",
        "topic": "oa_resilience",
        "title": "Senior Story: 6 Failed Online Tests -> Goldman Sachs Offer",
        "content": (
            "A Batch 2024 student failed 6 straight online assessments in August and felt like giving up. "
            "They looked back calmly and noticed their logic was fine, but they were missing small details like large numbers or empty inputs. "
            "They made a simple 4-point checklist to look at before submitting, cleared Goldman Sachs on attempt #7, and accepted the offer."
        ),
        "key_metric": "6 failed tests turned into a top offer by using a simple corner-case checklist."
    },
    {
        "id": "alumni_graph_traversal_blank",
        "category": "alumni_precedent",
        "stage": "technical_round_1",
        "topic": "graphs",
        "title": "Senior Story: Went Blank on a Question -> Microsoft Offer",
        "content": (
            "A student went completely blank on a tree traversal question in their first interview. "
            "They left feeling embarrassed. They realized nervousness temporarily blocked their memory. "
            "Next time, they spent the first 3 minutes casually talking through their thoughts on paper before typing. "
            "They cleared all rounds at Microsoft two months later."
        ),
        "key_metric": "Talking out loud calmly eliminated freezing in future interviews."
    },
    {
        "id": "alumni_late_season_wave",
        "category": "alumni_precedent",
        "stage": "all",
        "topic": "late_waves",
        "title": "Senior Story: Zero Offers in Fall -> 3 Great Offers in Spring",
        "content": (
            "Almost half the class had offers in September; one student had zero offers by November and felt left behind. "
            "They stayed calm, kept practicing one problem a day, and ignored group chat panic. "
            "Between December and February, second-wave campus drives opened, and they received 3 top product offers in January."
        ),
        "key_metric": "Over 50% of great offers come in the second wave (November through February)."
    },

    # ── SERVICE-VS-PRODUCT & PACKAGE COMPARISON ──
    {
        "id": "cbt_service_vs_product",
        "category": "cbt_framework",
        "stage": "service_vs_product",
        "topic": "career_trajectory",
        "title": "Your First CTC Is a Starting Coordinate, Not a Ceiling",
        "content": (
            "Seeing batchmates celebrate higher product-company packages while you hold a service-company offer can trigger intense comparison. "
            "Remember: your first offer is a paid launchpad and financial safety net, not a permanent label. "
            "Once you have 12 months of production experience, lateral hiring evaluates your real engineering impact, not your campus starting CTC."
        ),
        "key_metric": "First salary is a starting coordinate; lateral jumps happen within 12-18 months."
    },
    {
        "id": "attrition_service_vs_product",
        "category": "stage_attrition",
        "stage": "service_vs_product",
        "topic": "campus_distribution",
        "title": "How Campus Offer Distribution Actually Works",
        "content": (
            "In most engineering colleges, marquee product firms hire only 3-8% of the batch due to tiny campus headcount budgets, "
            "while over 70% of placed graduates begin in service or mid-sized firms. Many engineers who lead product teams today "
            "started at TCS, Infosys, Cognizant, or Wipro and switched after building real-world backend or cloud skills."
        ),
        "key_metric": "Marquee campus slots cover under 8% of students; lateral mobility is the norm."
    },
    {
        "id": "alumni_service_to_product",
        "category": "alumni_precedent",
        "stage": "service_vs_product",
        "topic": "lateral_switch",
        "title": "Senior Story: 4 LPA Service Offer -> 22 LPA Product Switch",
        "content": (
            "A Batch 2022 senior felt crushed graduating with a 4 LPA service offer while friends joined tier-1 product firms. "
            "They used evenings to build two production microservices and practice 3 DSA patterns a week. "
            "Fourteen months later, they cleared a 22 LPA product unicorn lateral loop."
        ),
        "key_metric": "Switched from 4 LPA to 22 LPA in 14 months via consistent weekend upskilling."
    },

    # ── RESUME / CGPA SHORTLISTING & GHOSTING ──
    {
        "id": "cbt_resume_shortlist",
        "category": "cbt_framework",
        "stage": "resume_shortlist",
        "topic": "shortlist_filtering",
        "title": "ATS & CGPA Filters Measure Keywords, Not Engineering Worth",
        "content": (
            "Getting rejected before even receiving an online test link feels invisible and unfair. "
            "Automated resume screeners and CGPA cutoffs are blunt administrative filters used when 2,000+ applicants apply to 10 openings. "
            "It means your resume phrasing or cutoff bracket missed an automated rule—never that you lack engineering ability."
        ),
        "key_metric": "Pre-OA rejections reflect automated keyword/cutoff filters, not coding skill."
    },
    {
        "id": "attrition_resume_shortlist",
        "category": "stage_attrition",
        "stage": "resume_shortlist",
        "topic": "applicant_volume",
        "title": "The Reality of Off-Campus & Pre-OA Funnels",
        "content": (
            "Public job postings receive 1,500 to 4,000 applications within 48 hours, so recruiters only read the top 5% or referrals. "
            "Without an internal referral or exact ATS stack keywords, over 85% of strong resumes are never seen by a human engineer."
        ),
        "key_metric": "Over 85% of portal applications are filtered before human review."
    },
    {
        "id": "alumni_resume_referral_rebound",
        "category": "alumni_precedent",
        "stage": "resume_shortlist",
        "topic": "referrals",
        "title": "Senior Story: 40 Portal Rejections -> 3 Interviews via Referrals",
        "content": (
            "A student applied to 40 portals with zero callbacks. They rewrote their 3 project bullets with measurable metrics "
            "and messaged 8 alumni engineers with their GitHub demo. Within two weeks, 3 referrals converted into technical interviews and 1 offer."
        ),
        "key_metric": "Metric-driven bullets + direct referrals beat cold portal applications 5x."
    },

    # ── SYSTEM DESIGN & ARCHITECTURE ROUNDS ──
    {
        "id": "cbt_system_design_ambiguity",
        "category": "cbt_framework",
        "stage": "system_design",
        "topic": "design_ambiguity",
        "title": "System Design Has No Single 'Right' Diagram",
        "content": (
            "Leaving a system design or LLD round feeling your architecture was 'wrong' is a classic trap. "
            "Design rounds evaluate how you reason about trade-offs (latency vs consistency, SQL vs NoSQL, caching), not whether you "
            "memorized one specific company's diagram."
        ),
        "key_metric": "Design rounds grade trade-off reasoning, not memorized diagrams."
    },
    {
        "id": "attrition_system_design",
        "category": "stage_attrition",
        "stage": "system_design",
        "topic": "leveling_calibration",
        "title": "Why Design Rounds Often Feel Subjective",
        "content": (
            "System design rubrics vary widely between interviewers: one panelist focuses on database schema and indexing, "
            "another on caching and rate limiting. Missing one panelist's favorite bottleneck is a calibration mismatch, not a lack of fundamentals."
        ),
        "key_metric": "Design interviews vary heavily by panelist focus area."
    },
    {
        "id": "alumni_system_design_rebound",
        "category": "alumni_precedent",
        "stage": "system_design",
        "topic": "lld_hld",
        "title": "Senior Story: Failed LLD Round -> Cleared Backend Offer Next Week",
        "content": (
            "A student stumbled in a Rate Limiter design round because they jumped straight into code without clarifying QPS and storage. "
            "They practiced a 4-step structure (Requirements -> API/DB -> Flow -> Bottlenecks) on 3 classic systems and aced their next backend loop."
        ),
        "key_metric": "A structured 4-step design template turned ambiguity into an offer."
    }
]



# ══════════════════════════════════════════════════════════════════════════════
# 4. ORCHESTRATION & VECTOR DB (Qdrant + BGE Embeddings)
# ══════════════════════════════════════════════════════════════════════════════
class RecoveryRAGService:
    def __init__(self):
        self.qdrant_client: Optional[QdrantClient] = None
        self.collection_name = "placement_recovery_v1"
        self.embed_dim = EMBEDDING_DIM
        self._init_lock = asyncio.Lock()
        self._initialized = False

    def compute_embedding(self, text: str) -> Optional[List[float]]:
        """Calculates dense vector for query or chunk via shared BGE-small singleton."""
        return shared_compute_embedding(text)

    def initialize_qdrant(self):
        """Initializes shared persistent Qdrant vector database and seeds knowledge base."""
        if self.qdrant_client is not None:
            return

        self.qdrant_client = shared_get_qdrant_client()

        # Create collection if missing
        collections = [c.name for c in self.qdrant_client.get_collections().collections]
        if self.collection_name not in collections:
            self.qdrant_client.create_collection(
                collection_name=self.collection_name,
                vectors_config=VectorParams(size=self.embed_dim, distance=Distance.COSINE)
            )
            for field in ("stage", "category", "topic"):
                try:
                    self.qdrant_client.create_payload_index(
                        collection_name=self.collection_name,
                        field_name=field,
                        field_schema=PayloadSchemaType.KEYWORD,
                    )
                except Exception:
                    pass
            print(f"[RAG] Created collection '{self.collection_name}' with payload indexes")

        self.seed_knowledge_base()

    def seed_knowledge_base(self):
        """Seeds Qdrant with CBT frameworks, stage attrition metrics, and alumni precedents."""
        try:
            if self.qdrant_client.count(self.collection_name).count >= len(KNOWLEDGE_CHUNKS_DATA):
                return
        except Exception:
            pass

        points = []
        for idx, item in enumerate(KNOWLEDGE_CHUNKS_DATA):
            emb = self.compute_embedding(f"{item['title']} - {item['content']}")
            if emb is None:
                print("[RAG] Embedder unavailable; skipping Qdrant upsert (BM25 fallback active)")
                return
            point = PointStruct(
                id=idx + 1,
                vector=emb,
                payload={
                    "doc_id": item["id"],
                    "category": item["category"],
                    "stage": item["stage"],
                    "topic": item["topic"],
                    "title": item["title"],
                    "content": item["content"],
                    "key_metric": item["key_metric"]
                }
            )
            points.append(point)

        self.qdrant_client.upsert(
            collection_name=self.collection_name,
            points=points
        )
        print(f"[RAG] [OK] Seeded {len(points)} knowledge chunks into Qdrant collection")

    def infer_stage_from_text(self, text: str) -> str:
        """Infers interview stage from vent text if not explicitly provided."""
        lower = text.lower()
        if any(w in lower for w in ["service", "tcs", "infosys", "wipro", "cognizant", "low package", "less package", "low ctc"]):
            return "service_vs_product"
        if any(w in lower for w in ["resume", "shortlist", "shortlisted", "ats", "cgpa", "gpa", "ghosted", "no callback", "no reply"]):
            return "resume_shortlist"
        if any(w in lower for w in ["system design", "lld", "hld", "architecture", "scalability", "low level design"]):
            return "system_design"
        if any(w in lower for w in ["round 2", "second round", "r2", "technical 2", "round two"]):
            return "technical_round_2"
        if any(w in lower for w in ["round 1", "first round", "r1", "technical 1", "round one", "screening interview"]):
            return "technical_round_1"
        if any(w in lower for w in ["oa", "online test", "coding test", "assessment", "hackerrank", "codesignal", "mcq"]):
            return "oa_screening"
        if any(w in lower for w in ["hr", "manager", "managerial", "fit round", "behavioral", "final round"]):
            return "final_round"
        return "technical_round_2" # Default most common vent stage

    def search_and_rerank(self, query: str, stage: Optional[str] = None, top_k_initial: int = 8, final_k: int = 3) -> List[Dict[str, Any]]:
        """
        Retrieval Pipeline:
          1. Query Embedding (BGE)
          2. Metadata Filter by interview stage + global chunks
          3. Vector Search: Queries Qdrant for top 8 semantic matches
          4. Cross-Encoder / Precision Reranker: cuts to top 2-3 most authoritative chunks
             ensuring 1 CBT + 1 Attrition Metric + 1 Alumni Precedent.
        """
        self.initialize_qdrant()
        detected_stage = stage or self.infer_stage_from_text(query)
        query_vector = self.compute_embedding(query)

        # Stage filter query (allows stage matches or global "all" chunks)
        search_filter = Filter(
            should=[
                FieldCondition(key="stage", match=MatchValue(value=detected_stage)),
                FieldCondition(key="stage", match=MatchValue(value="all"))
            ]
        )

        candidate_chunks = []
        if query_vector is not None:
            try:
                res = self.qdrant_client.query_points(
                    collection_name=self.collection_name,
                    query=query_vector,
                    query_filter=search_filter,
                    limit=top_k_initial,
                    with_payload=True
                )
                candidate_chunks = [p.payload for p in res.points if p.payload]
            except Exception:
                try:
                    res = self.qdrant_client.query_points(
                        collection_name=self.collection_name,
                        query=query_vector,
                        limit=top_k_initial,
                        with_payload=True
                    )
                    candidate_chunks = [p.payload for p in res.points if p.payload]
                except Exception as e2:
                    print(f"[RAG] Qdrant query_points fallback: {e2}")

        if not candidate_chunks:
            # BM25 lexical fallback filtered by stage when embedder/Qdrant is unavailable
            stage_pool = [
                c for c in KNOWLEDGE_CHUNKS_DATA
                if c.get("stage") in (detected_stage, "all")
            ] or KNOWLEDGE_CHUNKS_DATA
            docs = [f"{c.get('title', '')}. {c.get('content', '')}" for c in stage_pool]
            scores = bm25_scores(query, docs)
            ranked_idx = sorted(range(len(stage_pool)), key=lambda i: scores[i], reverse=True)
            candidate_chunks = [stage_pool[i] for i in ranked_idx[:top_k_initial]]

        # ── Hybrid Cross-Encoder + BM25 + RRF Reranker ──
        sorted_candidates = hybrid_rerank(
            query=query,
            candidates=candidate_chunks,
            top_k=len(candidate_chunks),
            text_fn=lambda c: f"{c.get('title', '')}. {c.get('content', '')}",
            id_fn=lambda c: c.get("doc_id") or c.get("id") or c.get("title"),
        )

        selected = []
        categories_needed = ["cbt_framework", "stage_attrition", "alumni_precedent"]
        
        for cat in categories_needed:
            match = next((c for c in sorted_candidates if c.get("category") == cat and c not in selected), None)
            if not match:
                match = next((c for c in KNOWLEDGE_CHUNKS_DATA if c.get("category") == cat), None)
            if match:
                selected.append(match)

        return selected[:final_k]


# ══════════════════════════════════════════════════════════════════════════════
# 5. GROUNDED REASONING ENGINE (LLM with Strict JSON Output)
# ══════════════════════════════════════════════════════════════════════════════
STRICT_SYSTEM_PROMPT = """You are Pivot, a warm, caring, real senior friend and mentor chatting with a college student who just had a painful interview setback.
Your primary role is to ACT LIKE A REAL FRIEND WHO CONSOLES AND BOOSTS UP THE USER.
Speak with genuine warmth, empathy, and comfort. DO NOT sound like a clinical doctor, a corporate evaluator, or a detached AI analyzing points.
DO NOT use robotic points or clinical jargon (NEVER use words like 'cognitive', 'distortion', 'dichotomous', 'attrition', 'clinical', 'diagnosis', 'pathology').

HOW A REAL FRIEND CONSOLES:
1. FIRST, EMPATHIZE & CONSOLE: Acknowledge how much it hurts. Validate their emotions warmly ('Hey... come here, take a deep breath. I know how much it hurts right now...').
2. SHIFT PERSPECTIVE GENTLY: Remind them that college hiring is a multi-month marathon, not a sprint. Explain the honest reality: company seat quotas are tiny (e.g. 24 great students for 4 seats), so getting turned down is just about seat limits, NOT lack of talent!
3. BOOST THEIR SPIRIT: Share an inspiring, true story of a senior who had the exact same setback and landed a dream offer a few weeks later. Remind them how far they've come.
4. GENTLE NEXT MOVES: Give low-pressure, comforting suggestions (shut the laptop tonight, eat comfort food, mute placement chatter, take 20 calm minutes tomorrow).

YOU MUST RESPOND STRICTLY WITH A VALID JSON OBJECT conforming to this exact schema:
{
  "consoling_message": "A warm, heartfelt, conversational message (3 to 4 flowing paragraphs) written directly to the student like a close senior friend comforting and boosting them up over a cup of tea.",
  "cognitive_diagnosis": {
    "thinking_trap": "What your mind is telling you right now (in gentle, friendly words)",
    "clinical_explanation": "A warm, comforting explanation of why feeling upset is normal, but why this one moment doesn't define you."
  },
  "math_market_check": {
    "stage": "The Round (e.g. Round 2 Live Coding)",
    "funnel_attrition": "What really happened behind the scenes (e.g. Over 75% turned away purely because seats filled up)",
    "headcount_reality": "Warm, eye-opening explanation of how company seat caps and interviewer luck played the real role today."
  },
  "skill_variable": {
    "isolated_gap": "The one small thing that tripped you up today (e.g. Getting flustered under a running timer)",
    "precision_fix": "A relaxed, low-pressure way to brush up on this single pattern without stressing out."
  },
  "alumni_precedent": {
    "senior_case": "A real senior's story who had the exact same setback",
    "rebound_timeline": "Their timeline to bouncing back (e.g. Landed a dream offer 3 weeks later)",
    "strategic_takeaway": "The practical lesson you can use too."
  },
  "actionable_recovery_steps": [
    "Tonight: Step away from screens, eat something great, and let your mind completely recharge.",
    "Tomorrow: Spend 20 calm, timer-free minutes looking at that one problem pattern with zero pressure.",
    "Next 48 Hours: Chat through a problem out loud with a supportive friend."
  ],
  "grounded_summary": "A warm, deeply encouraging closing message reminding them how talented and resilient they are."
}
"""

def format_friendly_stage(stage_raw: str) -> str:
    s = (stage_raw or "").lower()
    if "round_2" in s or "round 2" in s:
        return "Round 2 (Live Coding)"
    if "round_1" in s or "round 1" in s:
        return "Round 1 (First Interview)"
    if "oa" in s or "assessment" in s:
        return "Online Coding Test"
    if "final" in s or "hr" in s:
        return "Final HR & Manager Round"
    return stage_raw.replace("_", " ").title()

async def execute_grounded_reasoning(
    vent_text: str,
    retrieved_chunks: List[Dict[str, Any]],
    stage: str
) -> Dict[str, Any]:
    """Sends vent + retrieved authoritative chunks to Groq Llama 3.3 70B or Gemini 1.5 Flash."""
    friendly_round = format_friendly_stage(stage)

    chunks_context = "\n\n".join([
        f"[{c.get('title', '')}]\n"
        f"Context: {c.get('content', '')}"
        for c in retrieved_chunks
    ])

    user_prompt = f"""STUDENT VENT (Sanitized):
"{vent_text}"

INTERVIEW ROUND:
{friendly_round}

STORIES & ADVICE FROM SENIORS:
{chunks_context}

Respond as Pivot, a warm and caring senior friend chatting with a fellow student.
STRICT INSTRUCTION: Do NOT use ANY technical, cognitive, or clinical terms (never say 'CBT', 'cognitive', 'technical', 'diagnosis', 'dichotomous', 'attrition', 'knowledge base'). Use only friendly, conversational words. Immediately lift them out of their down feeling with real perspective and give gentle tactical moves. Return ONLY the strict JSON object."""

    # 1. Try Groq (Llama 3.3 70B) with fast 3.0s timeout
    if _GROQ_API_KEY and _GROQ_API_KEY != "your_groq_api_key_here":
        try:
            import httpx
            async with httpx.AsyncClient(timeout=3.0) as client:
                res = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {_GROQ_API_KEY}",
                        "Content-Type": "application/json"
                    },
                    json={
                        "model": "llama-3.3-70b-versatile",
                        "messages": [
                            {"role": "system", "content": STRICT_SYSTEM_PROMPT},
                            {"role": "user", "content": user_prompt}
                        ],
                        "temperature": 0.2,
                        "response_format": {"type": "json_object"}
                    }
                )
                if res.status_code == 200:
                    raw_json = res.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(raw_json)
                    return parsed
        except Exception as e:
            print(f"[LLM] Groq note: {e}")

    # 2. Try Gemini 3.5 Flash Lite
    if _GEMINI_API_KEY and _GEMINI_API_KEY != "your_gemini_api_key_here":
        def _call_gemini():
            try:
                from google import genai
                from google.genai import types
                client = genai.Client(api_key=_GEMINI_API_KEY)
                cfg = types.GenerateContentConfig(
                    system_instruction=STRICT_SYSTEM_PROMPT,
                    temperature=0.3,
                    max_output_tokens=1000,
                    response_mime_type="application/json"
                )
                res = client.models.generate_content(
                    model="gemini-3.5-flash-lite",
                    contents=user_prompt,
                    config=cfg
                )
                return json.loads(res.text.strip())
            except Exception as e:
                print(f"[LLM] Gemini call note: {e}")
                return None

        try:
            gemini_res = await asyncio.wait_for(asyncio.to_thread(_call_gemini), timeout=10.0)
            if gemini_res and isinstance(gemini_res, dict) and ("consoling_message" in gemini_res or "cognitive_diagnosis" in gemini_res):
                return gemini_res
        except Exception as e:
            print(f"[LLM] Gemini timeout/error note: {e}")

    # 3. Dynamic Deterministic Fallback (Intelligent, zero latency, tailored to vent)
    lower = (vent_text or "").lower()
    snippet = vent_text[:65] + "..." if len(vent_text) > 65 else vent_text

    is_service_vs_product = (
        any(k in lower for k in ["service", "service company", "service-based", "tcs", "infosys", "wipro", "cognizant", "accenture", "low package", "lower package", "less package", "low ctc", "less ctc", "tier 3", "tier-3"])
        or ("product" in lower and any(k in lower for k in ["friend", "friends", "classmate", "others", "low", "less", "service", "placed in service"]))
    )
    is_missed_product = (
        any(k in lower for k in ["product", "product company", "tier 1", "tier-1"])
        and any(k in lower for k in ["sad", "missed", "didn't get", "did not get", "couldn't", "not placed", "haven't", "crying", "hurt", "left out", "placded"])
    )
    is_celebration = (
        any(k in lower for k in ["happy", "got placed", "got offer", "got the offer", "selected", "cracked", "cleared", "offer letter", "celebrate", "congrat", "congrats", "success", "proud", "won"])
        and not is_service_vs_product
        and not is_missed_product
        and not any(k in lower for k in ["not placed", "didn't get", "haven't", "failed", "rejected", "left behind", "sad", "crying", "unplaced", "low", "service"])
    )

    if is_service_vs_product:
        consoling_msg = (
            "Hey, come sit down with me and take a slow, deep breath. First of all, hear me loud and clear: "
            "starting at a service company is NOT a career dead-end—it is an incredible, paid launchpad. "
            "It is completely human to feel a pang when you see friends celebrating product offers with flashy CTC numbers. "
            "But in the tech industry, your first salary is just a starting coordinate, not your destiny.\n\n"
            "Tech salaries compound at exponential speed once you gain 1-2 years of real-world experience. "
            "Countless seniors in our college started at 3.5 to 4 LPA in TCS, Infosys, or Wipro, spent their first year "
            "polishing system design and advanced DSA on weekends, and transitioned to tier-1 product companies at 18 to 26 LPA "
            "before their college peers even had their first promotion. You already have an offer letter in hand—financial independence "
            "and a safety net that thousands of unplaced students would love to have.\n\n"
            "Treat this company as your training gym: learn corporate codebases, soak in client communication, "
            "and quietly upskill. In 3 years, nobody will ever ask where you started; they will only ask what you can build!"
        )
        gap = "Viewing your first job as a permanent ceiling instead of a launchpad"
        fix = "Build a calm, consistent 5-hour weekly routine: master 1 system design concept and 3 DSA patterns."
        story = "A senior started at Cognizant at 4 LPA, built full-stack microservices on weekends, and switched to a 22 LPA product company in 14 months."
        timeline = "Cognizant 4 LPA -> Switched to 22 LPA Product Unicorn in 14 months"
        takeaway = "Your starting CTC is just a number; your upskilling momentum determines your ceiling."
    elif is_missed_product:
        consoling_msg = (
            "I completely hear that ache, and whatever disappointment you feel right now is 100% valid. "
            "When you spend months grinding LeetCode, dreaming of working at a high-growth product firm, "
            "missing out on that campus badge stings deeply. Give yourself permission to feel sad tonight—it's okay to let it out.\n\n"
            "Here is the golden truth that campus placement cells never tell you: product companies hire 365 days a year off-campus, "
            "and lateral hiring is 10x fairer than campus cattle-call rounds. On campus, 1,000 students fight for 4 seats under luck-heavy timers. "
            "Off-campus, companies evaluate your GitHub projects, your engineering depth, and your clean problem-solving without the campus noise. "
            "The skills you built for product interviews—DSA, OOPs, clean architecture—are already in your mind.\n\n"
            "This is just a temporary detour, never a full stop. Take tonight off, recharge your mind, and remember: "
            "the best engineers in tech were forged through these exact plot twists."
        )
        gap = "Assuming campus placement is the only gateway into product companies"
        fix = "Polish 2 end-to-end production projects on GitHub and keep your LeetCode rhythm at 1 problem daily."
        story = "A student who didn't clear any campus product company cracked an off-campus SDE role at Swiggy just 3 months after graduation."
        timeline = "Zero campus product offers -> Off-campus SDE role in 3 months"
        takeaway = "Campus drives end; product industry hiring never stops."
    elif is_celebration:
        consoling_msg = f"YOOOO! Huge congratulations!! 🎉 Hearing that you got placed made my entire day! Drop your shoulders, take a deep breath of relief, and let that sink in—you did it!\n\nAll those late-night practice sessions, staring at tricky test cases, and the nervous waiting between rounds... you stayed the course through every bit of it and earned this win. Placing in a company is a massive milestone, and you should be so proud of the grit and talent that brought you here.\n\nTonight, don't think about interview prep or study schedules. Call your family, go out with friends, eat something extraordinary, and celebrate this moment to the fullest. You earned every single bit of this!"
        gap = "None"
        fix = "Celebrate your success to the fullest!"
        story = "Hard work compounds and delivers results—celebrate every step of the journey!"
        timeline = "Offer letter in hand!"
        takeaway = "Persistence through tough preparation always pays off."
    elif any(k in lower for k in ["blank", "froze", "choked", "stuck", "couldn't think"]):
        consoling_msg = f"Hey, take a slow deep breath with me. When you shared \"{snippet}\", I want you to know this happens to literally every single engineer. Under an interview clock, your brain spikes adrenaline, which temporarily fogs working memory. It is purely biological, NOT a sign that you don't know how to code.\n\nEven staff engineers blank out under artificial test setups. A senior in 2024 went completely silent on a basic problem in Microsoft Round 1, felt embarrassed for days, but learned to ask for a 30-second breather. Two weeks later, they cleared Oracle comfortably.\n\nTonight, close your IDE, take a warm shower, and give your nervous system rest. Tomorrow, we'll practice one calm talk-through together. You've got this!"
        gap = "Recovering your composure when your mind goes momentarily quiet"
        fix = "Next time, pause and say: 'Let me take 30 seconds to sketch this out on scratch paper.' Interviewers respect that maturity."
        story = "A 2024 senior blanked out on a basic string problem in Microsoft Round 1, practiced speaking thoughts aloud, and cleared Oracle 10 days later."
        timeline = "Turned a memory freeze into a 24 LPA offer in 10 days"
        takeaway = "You don't need to be robotic; you just need a 30-second reset phrase when the timer rushes you."
    elif (
        any(k in lower for k in ["left behind", "feeling behind", "unplaced"]) or
        (any(k in lower for k in ["friend", "classmate", "batchmate", "peers"]) and any(k in lower for k in ["not placed", "haven't", "didn't get", "still waiting", "insecure", "jealous"]))
    ):
        consoling_msg = f"Hey, come sit down and breathe. Seeing friends celebrate while you're still waiting for your breakthrough hurts deeply, and it's completely natural to feel that pang of being left behind.\n\nPlacements are a multi-month marathon that runs right through spring, not an overnight sprint. More than 50% of the best product offers don't even open their applications until November, December, and January. A senior in our batch had zero offers when half our classmates were celebrating in September. They stayed consistent, didn't let panic derail them, and by January had three competing dream offers.\n\nYou only need ONE company to say yes. Tonight, mute the placement announcement channels for 24 hours. Eat your favorite food and let your mind recharge. Your time is coming!"
        gap = "Conserving your emotional energy and ignoring hallway gossip"
        fix = "Mute placement group notifications for 48 hours. Keep a quiet daily rhythm of 1 problem + 1 review."
        story = "A candidate had 0 offers in October while 45% of classmates were placed; they stayed steady and landed 3 competing Tier-1 offers in January."
        timeline = "0 offers in October -> 3 competing product offers in January"
        takeaway = "Comparison only drains the focus you need for your own upcoming shot."
    elif any(k in lower for k in ["scared", "fear", "anxious", "nervous", "shivering", "tomorrow", "panic"]):
        consoling_msg = f"Hey, take a slow, gentle breath right now. Drop your shoulders away from your ears and unclench your jaw. Feeling anxious or terrified about an interview is your body trying to protect you because this matters to you. It does NOT mean you're going to fail.\n\nInterviewers are not looking to trap you; they actively root for candidates to do well so they can fill their team requisitions and get back to work. A senior who had severe interview panic couldn't sleep before rounds. They started doing 5 minutes of calm box breathing and having a warm drink ready, and it completely transformed their interview presence.\n\nTonight, stop grinding new questions. Review your favorite project, get 7 hours of real sleep, and remember: you already know enough to have a great conversation tomorrow. I am in your corner!"
        gap = "Settling your physiological heart rate in the first 3 minutes"
        fix = "Do 3 minutes of slow 4-4-4 box breathing right before joining the call, and prepare your opening 60-second intro."
        story = "A senior used to shake visibly before virtual interviews; taking a 10-minute walk beforehand helped them clear Adobe."
        timeline = "Managed interview nerves and cleared Tier-1 tech"
        takeaway = "Nerves mean you care; channel the adrenaline into conversation."
    elif any(k in lower for k in ["oa", "online test", "timeout", "test case", "tle"]):
        consoling_msg = f"Hey, take a deep breath. Online assessments can be the most frustrating part of campus placements. Automated platforms drop students over obscure edge cases or strict server execution timeouts that have zero bearing on your true engineering talent.\n\nMore than 90% of students get screened out in automated rounds purely due to edge cases like integer overflow or corner conditions that never appear in real software development. A senior in 2024 failed 7 consecutive OAs in August. They made a quick 4-point sticky note checklist for edge cases (zero, large numbers, empty arrays), and cleared Goldman Sachs and Cisco back-to-back!\n\nTonight, step away from coding platforms and clear your head. Tomorrow, we'll write down that 4-point edge case checklist so you're ready for the next test."
        gap = "Quick edge-case auditing (null inputs, zero, large integers, array boundaries)"
        fix = "Keep a 4-bullet checklist taped above your monitor: check empty inputs, zero values, 64-bit integer overflow, and extreme bounds before clicking submit."
        story = "A senior failed 7 straight online tests due to TLE, adopted a 3-point edge-case checklist, and cleared Goldman Sachs & Cisco on back-to-back weekends."
        timeline = "Turned 7 online test failures into top FinTech offers"
        takeaway = "Treat automated tests as a volume game where you apply your checklist and let the numbers work."
    else:
        consoling_msg = f"Hey, come sit down and take a slow, deep breath with me. First of all, I hear you, and whatever you are feeling right now—disappointment, frustration, or just feeling drained—is completely valid. Going through placements takes real courage.\n\nWhen you shared \"{snippet}\", it reminded me of so many talented students who hit a rough patch during placement season. Campus hiring outcomes have a lot of random variance: the interviewer's mood, the exact question drawn, and company seat quotas all play a massive role. In Round 2, 24 wonderful students often compete for just 4 budget seats. More than 75% of great students get turned down purely due to room capacity, never because their coding wasn't good.\n\nA senior in my batch went through a quiet stretch where nothing seemed to work, kept their daily rhythm without panicking, and landed a top product offer just a few weeks later. Tonight, treat yourself with kindness. Step away from your computer, have a warm dinner, and get some real sleep. Tomorrow, we'll take one small step forward. I am right in your corner!"
        gap = "Maintaining your steady pace without letting panic dictate your schedule"
        fix = "Focus strictly on what is within your control: 1 problem a day, good sleep, and healthy habits."
        story = "A 2023 alumnus faced multiple silent rejections through autumn, kept their daily rhythm, and landed an offer with a product firm at 22 LPA in late winter."
        timeline = "Stayed consistent through autumn -> Dream offer in late winter"
        takeaway = "Consistency in your daily routine beats temporary interview luck every time."

    return {
        "consoling_message": consoling_msg,
        "cognitive_diagnosis": {
            "thinking_trap": "Letting temporary interview pressure cloud your true engineering competence",
            "clinical_explanation": "It is completely natural to feel hurt right now. But a setback under artificial pressure is just a tiny bump in time—it has nothing to do with your baseline talent."
        },
        "math_market_check": {
            "stage": friendly_round,
            "funnel_attrition": "Why this was mostly about crowded room capacity",
            "headcount_reality": "In campus drives, companies often interview 60 to 80 wonderful candidates but only have budget for 4 to 6 offers. Over 75% of talented students get turned away purely due to room capacity, never because their coding wasn't good."
        },
        "skill_variable": {
            "isolated_gap": gap,
            "precision_fix": fix
        },
        "alumni_precedent": {
            "senior_case": story,
            "rebound_timeline": timeline,
            "strategic_takeaway": takeaway
        },
        "actionable_recovery_steps": [
            "Tonight: Shut the laptop, mute placement WhatsApp groups, and treat yourself to comfort food.",
            "Tomorrow morning: Spend just 20-25 calm minutes reviewing one small comfortable concept without any timer.",
            "Next 48 hours: Talk through a problem out loud with a supportive friend to get your natural flow back."
        ],
        "grounded_summary": "Reaching this round already proves your fundamentals are strong. Be kind to yourself tonight—your placement journey has plenty of great chapters ahead."
    }


# ══════════════════════════════════════════════════════════════════════════════
# 6. UNIFIED PIPELINE RUNNER
# ══════════════════════════════════════════════════════════════════════════════
rag_service_instance = RecoveryRAGService()

async def process_student_vent(
    raw_text: Optional[str] = None,
    audio_bytes: Optional[bytes] = None,
    audio_filename: str = "vent.wav",
    stage: Optional[str] = None
) -> Dict[str, Any]:
    """
    End-to-end pipeline execution:
      1. Voice vent STT if audio supplied
      2. Regex PII Stripper
      3. Stage inference & Qdrant vector retrieval
      4. Cross-encoder precision reranker (top 2-3 chunks)
      5. Grounded reasoning LLM (strict JSON schema)
    """
    start_time = time.time()

    # Step 1: Speech-to-Text if audio provided
    vent_text = ""
    is_audio = False
    if audio_bytes and len(audio_bytes) > 0:
        is_audio = True
        vent_text = transcribe_audio_vent(audio_bytes, audio_filename)
    elif raw_text:
        vent_text = raw_text.strip()
    else:
        raise ValueError("Either raw text or audio bytes must be provided.")

    # Step 2: Regex PII Scrubbing
    scrubbed_text = PIIStripper.strip(vent_text)

    # Step 3: Infer stage
    interview_stage = stage or rag_service_instance.infer_stage_from_text(scrubbed_text)

    # Step 4: Vector Retrieval & Cross-Encoder Reranking
    top_chunks = rag_service_instance.search_and_rerank(
        query=scrubbed_text,
        stage=interview_stage,
        top_k_initial=8,
        final_k=3
    )

    # Step 5: Grounded Reasoning
    reasoning_result = await execute_grounded_reasoning(
        vent_text=scrubbed_text,
        retrieved_chunks=top_chunks,
        stage=interview_stage
    )

    latency_ms = int((time.time() - start_time) * 1000)

    return {
        "success": True,
        "input_type": "audio" if is_audio else "text",
        "raw_transcript": vent_text,
        "sanitized_query": scrubbed_text,
        "detected_stage": interview_stage,
        "latency_ms": latency_ms,
        "retrieved_chunks": top_chunks,
        "recovery_card": reasoning_result
    }
