"""
NeuroSpeak — IT Placement Communication Lab Router
==================================================
Provides real evaluation, persistence, AI coaching, Group Discussion turns,
Corporate Email review, and HR Communication turns, reusing NeuroPrep's
existing ai_brain (Groq/Gemini) with deterministic Python fallbacks.
"""
import os
import re
import json
import time
import logging
from difflib import SequenceMatcher
from typing import List, Optional, Dict, Any
from fastapi import APIRouter
from pydantic import BaseModel

from app.services import ai_brain

logger = logging.getLogger(__name__)
router = APIRouter(tags=["neurospeak"])

_STORE_PATH = os.path.join(os.path.dirname(__file__), "../../.neurospeak_store.json")
_FILLERS = ["um", "uh", "like", "you know", "basically", "literally", "actually", "so", "well", "kind of", "sort of"]


def _load_store() -> dict:
    try:
        if os.path.exists(_STORE_PATH):
            with open(_STORE_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
    except Exception as e:
        logger.warning(f"[NeuroSpeak] Store load notice: {e}")
    return {}


def _save_store(data: dict):
    try:
        with open(_STORE_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        logger.warning(f"[NeuroSpeak] Store save notice: {e}")


def _normalize_words(text: str) -> List[str]:
    return re.findall(r"[a-zA-Z0-9']+", (text or "").lower())


def _compute_word_diff(reference: str, spoken: str) -> dict:
    ref_words = _normalize_words(reference)
    spk_words = _normalize_words(spoken)
    if not ref_words:
        return {"accuracy": 0, "skipped": [], "extra": [], "matched": 0, "order_score": 0}

    matcher = SequenceMatcher(None, ref_words, spk_words)
    matched = 0
    skipped = []
    extra = []
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            matched += (i2 - i1)
        elif tag == "delete":
            skipped.extend(ref_words[i1:i2])
        elif tag == "insert":
            extra.extend(spk_words[j1:j2])
        elif tag == "replace":
            skipped.extend(ref_words[i1:i2])
            extra.extend(spk_words[j1:j2])

    accuracy = round(min(100.0, (matched / max(1, len(ref_words))) * 100))
    order_score = round(matcher.ratio() * 100)
    return {
        "accuracy": accuracy,
        "order_score": order_score,
        "matched": matched,
        "total_reference_words": len(ref_words),
        "skipped": skipped[:25],
        "extra": extra[:25],
    }


def _count_fillers(text: str) -> dict:
    lower = (text or "").lower()
    found = {}
    total = 0
    for f in _FILLERS:
        cnt = len(re.findall(r"\b" + re.escape(f) + r"\b", lower))
        if cnt > 0:
            found[f] = cnt
            total += cnt
    return {"total": total, "breakdown": found}


class SpeechEvalRequest(BaseModel):
    mode: str = "topic_speaking"  # reading | listen_repeat | topic_speaking | impromptu | tech_explain | recovery
    reference_text: str = ""
    topic: str = ""
    transcript: str
    duration_seconds: float = 30.0
    difficulty: str = "Intermediate"
    track: str = "it_service"


class EmailEvalRequest(BaseModel):
    category: str
    prompt: str
    subject: str
    body: str
    duration_seconds: float = 0.0


class GDTurnRequest(BaseModel):
    topic: str
    history: List[Dict[str, str]] = []
    candidate_text: str = ""
    round_num: int = 1
    finalize: bool = False


class HRTurnRequest(BaseModel):
    question: str
    answer: str
    history: List[Dict[str, str]] = []
    scenario: str = ""
    track: str = "hr_management"
    is_recovery: bool = False


class AttemptRecord(BaseModel):
    user_email: str = "guest"
    module_id: str
    module_name: str
    score: Optional[float] = None
    difficulty: str = "Intermediate"
    track: str = "it_service"
    transcript: str = ""
    metrics: Dict[str, Any] = {}
    weaknesses: List[str] = []
    day_completed: Optional[int] = None


@router.get("/progress/{user_email}")
async def get_progress(user_email: str):
    store = _load_store()
    key = (user_email or "guest").lower()
    user_data = store.get(key, {
        "attempts": [],
        "completed_days": [],
        "incorrect_grammar": [],
    })
    return user_data


@router.post("/attempt")
async def save_attempt(req: AttemptRecord):
    store = _load_store()
    key = (req.user_email or "guest").lower()
    user_data = store.setdefault(key, {
        "attempts": [],
        "completed_days": [],
        "incorrect_grammar": [],
    })
    entry = {
        "id": f"ns_{int(time.time() * 1000)}",
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "module_id": req.module_id,
        "module_name": req.module_name,
        "score": req.score,
        "difficulty": req.difficulty,
        "track": req.track,
        "transcript": req.transcript[:2000],
        "metrics": req.metrics,
        "weaknesses": req.weaknesses,
    }
    user_data["attempts"].append(entry)
    user_data["attempts"] = user_data["attempts"][-100:]
    if req.day_completed and req.day_completed not in user_data["completed_days"]:
        user_data["completed_days"].append(req.day_completed)
    _save_store(store)
    return {"status": "saved", "entry": entry, "total_attempts": len(user_data["attempts"])}


@router.post("/evaluate-speech")
async def evaluate_speech(req: SpeechEvalRequest):
    transcript = (req.transcript or "").strip()
    words = _normalize_words(transcript)
    word_count = len(words)
    dur = max(1.0, float(req.duration_seconds or 1.0))
    wpm = round((word_count / dur) * 60) if word_count > 0 else 0
    fillers = _count_fillers(transcript)

    diff_data = None
    if req.mode in ("reading", "listen_repeat") and req.reference_text:
        diff_data = _compute_word_diff(req.reference_text, transcript)

    # Deterministic baseline metrics
    if word_count == 0:
        return {
            "overall_score": 0,
            "word_count": 0,
            "wpm": 0,
            "filler_count": 0,
            "filler_breakdown": {},
            "diff": diff_data,
            "metrics": {
                "fluency": 0,
                "grammar": 0,
                "clarity": 0,
                "relevance": 0,
                "organization": 0,
            },
            "grammar_mistakes": [],
            "corrected_examples": [],
            "pronunciation_notes": [],
            "strengths": [],
            "weaknesses": ["No spoken response was captured."],
            "suggestions": ["Ensure your microphone is enabled and speak clearly before submitting."],
        }

    pace_score = 90 if 110 <= wpm <= 160 else (75 if 85 <= wpm <= 185 else 58)
    filler_penalty = min(25, fillers["total"] * 4)
    fluency_est = max(35, min(98, pace_score - filler_penalty + (8 if word_count >= 25 else 0)))

    if diff_data:
        clarity_est = diff_data["accuracy"]
        overall_est = round(diff_data["accuracy"] * 0.55 + diff_data["order_score"] * 0.25 + fluency_est * 0.20)
    else:
        clarity_est = max(45, min(95, 78 - filler_penalty // 2 + (10 if word_count >= 35 else 0)))
        overall_est = round((fluency_est + clarity_est) / 2)

    ai_feedback = None
    try:
        prompt = (
            f"You are NeuroSpeak, an IT Placement Communication Evaluator.\n"
            f"Mode: {req.mode} | Difficulty: {req.difficulty} | Track: {req.track}\n"
            f"Topic / Reference: {req.topic or req.reference_text}\n"
            f"Candidate Transcript ({word_count} words, {wpm} WPM, {fillers['total']} filler words): \"{transcript[:1500]}\"\n\n"
            f"Evaluate fairly without penalizing regional accents. Focus on intelligibility, grammar, relevance, and corporate clarity.\n"
            f"Return STRICT JSON with keys:\n"
            f"- grammar_score (0-100)\n"
            f"- relevance_score (0-100)\n"
            f"- organization_score (0-100)\n"
            f"- vocabulary_score (0-100)\n"
            f"- grammar_mistakes (array of up to 4 short strings)\n"
            f"- corrected_examples (array of up to 3 objects {{original, improved}})\n"
            f"- pronunciation_notes (array of up to 3 difficult words/tips if applicable)\n"
            f"- strengths (array of 2-3 concise strings)\n"
            f"- weaknesses (array of 2-3 concise strings)\n"
            f"- suggestions (array of 2-3 actionable practice steps)\n"
        )
        raw = None
        if ai_brain._GROQ_AVAILABLE:
            raw = await ai_brain._groq_chat(
                [{"role": "user", "content": prompt}],
                model=ai_brain.MODEL_EVALUATE,
                max_tokens=650,
                temperature=0.3,
            )
        elif ai_brain._GEMINI_AVAILABLE:
            raw = await ai_brain._gemini_text(prompt, model=ai_brain.MODEL_FAILOVER, max_output_tokens=650)

        if raw:
            ai_feedback = ai_brain._clean_and_parse_json(raw)
    except Exception as e:
        logger.warning(f"[NeuroSpeak] AI speech eval fallback: {e}")

    grammar_score = int((ai_feedback or {}).get("grammar_score", max(50, 84 - fillers["total"] * 2)))
    relevance_score = int((ai_feedback or {}).get("relevance_score", 80 if word_count >= 18 else 55))
    org_score = int((ai_feedback or {}).get("organization_score", 78 if word_count >= 25 else 58))
    vocab_score = int((ai_feedback or {}).get("vocabulary_score", 76))

    if not diff_data:
        overall_est = round(
            grammar_score * 0.20 + fluency_est * 0.25 + clarity_est * 0.20 + relevance_score * 0.20 + org_score * 0.15
        )

    return {
        "overall_score": max(0, min(100, overall_est)),
        "word_count": word_count,
        "wpm": wpm,
        "filler_count": fillers["total"],
        "filler_breakdown": fillers["breakdown"],
        "diff": diff_data,
        "metrics": {
            "fluency": fluency_est,
            "grammar": grammar_score,
            "clarity": clarity_est,
            "relevance": relevance_score,
            "organization": org_score,
            "vocabulary": vocab_score,
        },
        "grammar_mistakes": (ai_feedback or {}).get("grammar_mistakes") or (
            [f"Detected {fillers['total']} filler word(s) ({', '.join(fillers['breakdown'].keys())})."] if fillers["total"] > 0 else []
        ),
        "corrected_examples": (ai_feedback or {}).get("corrected_examples") or [],
        "pronunciation_notes": (ai_feedback or {}).get("pronunciation_notes") or [],
        "strengths": (ai_feedback or {}).get("strengths") or [
            f"Spoke {word_count} words at {wpm} WPM.",
            "Completed the speaking task."
        ],
        "weaknesses": (ai_feedback or {}).get("weaknesses") or (
            ["Reduce filler words and pause silently between ideas."] if fillers["total"] > 2 else ["Expand with a concrete example."]
        ),
        "suggestions": (ai_feedback or {}).get("suggestions") or [
            "Practice structuring responses into: Point -> Reason -> Example -> Takeaway.",
            "Keep a steady 120-150 WPM pace with brief pauses at sentence boundaries."
        ],
    }


@router.post("/evaluate-email")
async def evaluate_email(req: EmailEvalRequest):
    subject = (req.subject or "").strip()
    body = (req.body or "").strip()
    word_count = len(_normalize_words(body))

    has_greeting = bool(re.search(r"\b(dear|hi|hello|respected)\b", body.lower()))
    has_signoff = bool(re.search(r"\b(regards|sincerely|thanks|thank you|best)\b", body.lower()))
    has_subject = len(subject) >= 4

    base_clarity = 75 if word_count >= 40 else (55 if word_count >= 15 else 25)
    base_tone = 82 if (has_greeting and has_signoff) else 62
    base_grammar = 78 if word_count >= 20 else 45

    ai_res = None
    try:
        prompt = (
            f"You are a Corporate Communication Coach evaluating a student's placement email.\n"
            f"Category: {req.category}\nTask: {req.prompt}\n"
            f"Candidate Subject: {subject}\nCandidate Body:\n{body[:1800]}\n\n"
            f"Evaluate the candidate's ORIGINAL email separately from your improved version.\n"
            f"Return STRICT JSON with keys:\n"
            f"- grammar_score (0-100)\n"
            f"- tone_score (0-100)\n"
            f"- clarity_score (0-100)\n"
            f"- grammar_issues (array of specific issues found in original)\n"
            f"- tone_feedback (string)\n"
            f"- improved_subject (string)\n"
            f"- improved_body (string)\n"
        )
        raw = None
        if ai_brain._GROQ_AVAILABLE:
            raw = await ai_brain._groq_chat(
                [{"role": "user", "content": prompt}],
                model=ai_brain.MODEL_EVALUATE,
                max_tokens=800,
                temperature=0.3,
            )
        elif ai_brain._GEMINI_AVAILABLE:
            raw = await ai_brain._gemini_text(prompt, model=ai_brain.MODEL_FAILOVER, max_output_tokens=800)
        if raw:
            ai_res = ai_brain._clean_and_parse_json(raw)
    except Exception as e:
        logger.warning(f"[NeuroSpeak] Email eval fallback: {e}")

    g_score = int((ai_res or {}).get("grammar_score", base_grammar))
    t_score = int((ai_res or {}).get("tone_score", base_tone))
    c_score = int((ai_res or {}).get("clarity_score", base_clarity))
    overall = round(g_score * 0.35 + t_score * 0.35 + c_score * 0.30)

    return {
        "overall_score": overall,
        "word_count": word_count,
        "has_subject": has_subject,
        "has_greeting": has_greeting,
        "has_signoff": has_signoff,
        "scores": {"grammar": g_score, "tone": t_score, "clarity": c_score},
        "grammar_issues": (ai_res or {}).get("grammar_issues") or (
            [] if (has_greeting and has_signoff and has_subject) else ["Ensure a clear subject line, formal salutation, and professional sign-off."]
        ),
        "tone_feedback": (ai_res or {}).get("tone_feedback") or (
            "Professional structure detected." if (has_greeting and has_signoff) else "Include a polite opening salutation and closing sign-off."
        ),
        "improved_subject": (ai_res or {}).get("improved_subject") or (subject or f"Update regarding {req.category}"),
        "improved_body": (ai_res or {}).get("improved_body") or (
            f"Dear Team,\n\nI am writing to provide an update regarding {req.category.lower()}. "
            f"{body}\n\nPlease let me know if you need any additional details.\n\nBest regards,\n[Your Name]"
        ),
    }


@router.post("/gd-turn")
async def group_discussion_turn(req: GDTurnRequest):
    if req.finalize:
        candidate_msgs = [m.get("text", "") for m in req.history if m.get("speaker") == "You"]
        if req.candidate_text.strip():
            candidate_msgs.append(req.candidate_text.strip())
        total_words = sum(len(_normalize_words(t)) for t in candidate_msgs)
        turns = len(candidate_msgs)

        eval_json = None
        try:
            prompt = (
                f"Evaluate the candidate's performance in this Group Discussion.\n"
                f"Topic: {req.topic}\n"
                f"Candidate contributions ({turns} turns, {total_words} words): {json.dumps(candidate_msgs)[:1800]}\n"
                f"Evaluate quality (NOT just speaking time). Return STRICT JSON with:\n"
                f"- overall_score (0-100)\n"
                f"- relevance (0-100), clarity (0-100), logical_reasoning (0-100), respectful_disagreement (0-100), initiation (0-100), summarization (0-100)\n"
                f"- strengths (array of strings)\n"
                f"- improvements (array of strings)\n"
            )
            raw = None
            if ai_brain._GROQ_AVAILABLE:
                raw = await ai_brain._groq_chat([{"role": "user", "content": prompt}], model=ai_brain.MODEL_EVALUATE, max_tokens=500)
            if raw:
                eval_json = ai_brain._clean_and_parse_json(raw)
        except Exception:
            pass

        base = min(92, max(35, 50 + turns * 8 + min(25, total_words // 6))) if turns > 0 else 0
        return {
            "evaluation": eval_json or {
                "overall_score": base,
                "relevance": base,
                "clarity": base,
                "logical_reasoning": max(0, base - 4),
                "respectful_disagreement": base,
                "initiation": 82 if turns >= 1 else 0,
                "summarization": 78 if turns >= 3 else 55,
                "strengths": ["Participated actively in the discussion."] if turns > 0 else [],
                "improvements": ["Support points with concrete data or workplace examples."],
            }
        }

    # Generate 2 sequential AI participant responses (distinct personalities)
    participants = [
        ("Aarav", "Analytical Participant"),
        ("Priya", "Supportive Participant"),
        ("Rohan", "Competitive Participant"),
        ("Meera", "Confident Participant"),
        ("Kabir", "Quiet Participant"),
    ]
    start_idx = (req.round_num * 2) % len(participants)
    chosen = [participants[start_idx], participants[(start_idx + 1) % len(participants)]]

    turns_out = []
    try:
        prompt = (
            f"Group Discussion Topic: \"{req.topic}\"\n"
            f"Candidate just said: \"{req.candidate_text[:400]}\"\n"
            f"Generate brief, realistic, sequential responses (1-2 sentences each) from:\n"
            f"1. {chosen[0][0]} ({chosen[0][1]})\n"
            f"2. {chosen[1][0]} ({chosen[1][1]})\n"
            f"Return STRICT JSON: {{\"turns\": [{{\"speaker\": \"name\", \"role\": \"role\", \"text\": \"...\"}}]}}"
        )
        raw = None
        if ai_brain._GROQ_AVAILABLE:
            raw = await ai_brain._groq_chat([{"role": "user", "content": prompt}], model=ai_brain.MODEL_QUESTION, max_tokens=300)
        if raw:
            parsed = ai_brain._clean_and_parse_json(raw)
            if isinstance(parsed.get("turns"), list) and parsed["turns"]:
                turns_out = parsed["turns"]
    except Exception:
        pass

    if not turns_out:
        turns_out = [
            {
                "speaker": chosen[0][0],
                "role": chosen[0][1],
                "text": f"That is an interesting angle on {req.topic}. From a practical implementation standpoint, we should also weigh long-term scalability and team readiness.",
            },
            {
                "speaker": chosen[1][0],
                "role": chosen[1][1],
                "text": "I partially agree, though let's consider how this impacts entry-level engineers and day-to-day collaboration.",
            },
        ]

    return {"turns": turns_out}


@router.post("/hr-turn")
async def hr_communication_turn(req: HRTurnRequest):
    answer = (req.answer or "").strip()
    word_count = len(_normalize_words(answer))

    ai_res = None
    try:
        prompt = (
            f"You are Maya, an HR Communication Coach conducting an IT placement HR round.\n"
            f"Question: \"{req.question}\"\n"
            f"Candidate Answer: \"{answer[:1200]}\"\n"
            f"Is Recovery Exercise: {req.is_recovery}\n\n"
            f"Return STRICT JSON:\n"
            f"- score (0-100)\n"
            f"- feedback (2 concise sentences)\n"
            f"- improved_answer (a polished 2-4 sentence example answer)\n"
            f"- follow_up_question (1 natural adaptive follow-up question)\n"
        )
        raw = None
        if ai_brain._GROQ_AVAILABLE:
            raw = await ai_brain._groq_chat([{"role": "user", "content": prompt}], model=ai_brain.MODEL_QUESTION, max_tokens=450)
        if raw:
            ai_res = ai_brain._clean_and_parse_json(raw)
    except Exception:
        pass

    fallback_score = min(92, max(40, 52 + word_count)) if word_count > 0 else 0
    return {
        "score": int((ai_res or {}).get("score", fallback_score)),
        "feedback": (ai_res or {}).get("feedback") or "Clear attempt. Strengthen your response by highlighting your specific role and a measurable outcome.",
        "improved_answer": (ai_res or {}).get("improved_answer") or "In my recent project, I took ownership of core module testing, resolved key edge cases early, and improved overall reliability for our team.",
        "follow_up_question": (ai_res or {}).get("follow_up_question") or "Can you share one specific challenge you faced during that experience and how you resolved it?",
    }


@router.post("/coach")
async def ai_communication_coach(payload: Dict[str, Any]):
    attempts = payload.get("attempts") or []
    weaknesses = payload.get("weaknesses") or []
    readiness = payload.get("readiness_score", 0)

    ai_res = None
    try:
        prompt = (
            f"You are the NeuroSpeak AI Communication Coach for IT placements.\n"
            f"Readiness Score: {readiness}/100 | Attempts: {len(attempts)} | Recurring Weaknesses: {weaknesses[:8]}\n"
            f"Provide specific, actionable coaching (NOT generic motivation).\n"
            f"Return STRICT JSON with:\n"
            f"- diagnosis (2 sentences)\n"
            f"- daily_target (string)\n"
            f"- recommended_exercises (array of 3 objects {{title, reason, module_id}})\n"
            f"- practice_prompt (1 tailored speaking/writing prompt)\n"
        )
        raw = None
        if ai_brain._GROQ_AVAILABLE:
            raw = await ai_brain._groq_chat([{"role": "user", "content": prompt}], model=ai_brain.MODEL_QUESTION, max_tokens=450)
        if raw:
            ai_res = ai_brain._clean_and_parse_json(raw)
    except Exception:
        pass

    return ai_res or {
        "diagnosis": "Focus on completing structured 60-second responses without filler words and sharpening workplace email clarity.",
        "daily_target": "Complete 1 Reading & Pronunciation passage and 1 Topic-Based Speaking drill today.",
        "recommended_exercises": [
            {"title": "60-Second Continuous Speaking", "reason": "Builds fluency and reduces mid-sentence pauses.", "module_id": "topic_speaking"},
            {"title": "Corporate Email Tone Drill", "reason": "Sharpens concise, professional workplace writing.", "module_id": "corporate_email"},
            {"title": "Listen & Repeat Precision", "reason": "Improves auditory memory and sentence accuracy.", "module_id": "listen_repeat"},
        ],
        "practice_prompt": "Explain a technical bug you solved recently to a non-technical HR interviewer in 60 seconds.",
    }
