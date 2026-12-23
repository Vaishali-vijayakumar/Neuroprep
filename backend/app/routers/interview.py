"""
Interview Router — REST endpoints for session management, Neural TTS, and STT.
"""
import io
import logging
from fastapi import APIRouter, HTTPException, UploadFile, File
from fastapi.responses import Response
from pydantic import BaseModel
from app.models.schemas import StartSessionRequest, StartSessionResponse
from app.services import interview_memory, ai_brain

logger = logging.getLogger(__name__)
router = APIRouter(tags=["interview"])


class TTSRequest(BaseModel):
    text: str
    voice: str = ""
    gender: str = "F"
    rate: float = 1.0
    pitch: str = "+0Hz"
    personality: str = "professional"


class RecoveryRequest(BaseModel):
    question: str
    partial_answer: str = ""
    personality: str = "professional"
    track_id: str = "hr"


@router.post("/start", response_model=StartSessionResponse)
async def start_interview(req: StartSessionRequest):
    """Create a new interview session and return the AI greeting."""
    config     = req.config.model_dump()
    session_id = interview_memory.create_session(config)

    # Generate greeting via Gemini
    greeting = await ai_brain.get_next_question(
        session_id=session_id,
        conversation_history=[],
        config=config,
        stress_index=0,
        question_count=0,
        is_first=True,
    )

    interview_memory.append_message(session_id, "ai", greeting)
    user_key = str(config.get("userEmail") or config.get("email") or "global").lower()
    ai_brain.record_persistent_asked_question(greeting, user_key=user_key)

    return StartSessionResponse(session_id=session_id, greeting=greeting)


@router.get("/session/{session_id}")
async def get_session(session_id: str):
    """Retrieve current session state."""
    sess = interview_memory.get_session(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    return sess


@router.post("/end/{session_id}")
async def end_interview(session_id: str):
    """Mark session as ended."""
    sess = interview_memory.get_session(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    interview_memory.end_session(session_id)
    return {"status": "ended", "session_id": session_id}


from fastapi import UploadFile, File

@router.post("/transcribe")
async def transcribe_audio_endpoint(file: UploadFile = File(...)):
    """Transcribe spoken audio with high-precision AI speech recognition."""
    audio_bytes = await file.read()
    mime_type = file.content_type or "audio/webm"
    result = await ai_brain.transcribe_audio_bytes(audio_bytes, mime_type=mime_type)
    return result


@router.post("/tts")
async def synthesize_speech(req: TTSRequest):
    """Synthesize natural human-like neural voice audio via edge-tts."""
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required")

    # Select natural neural voice
    voice = req.voice
    if not voice:
        if str(req.gender or "F").upper() == "M":
            voice = "en-US-GuyNeural"
        elif req.personality == "friendly":
            voice = "en-US-JennyNeural"
        elif req.personality == "strict":
            voice = "en-GB-SoniaNeural"
        else:
            voice = "en-US-AriaNeural"

    try:
        import edge_tts
        rate_pct = int(round((max(0.5, min(2.0, req.rate or 1.0)) - 1.0) * 100))
        rate_str = f"+{rate_pct}%" if rate_pct >= 0 else f"{rate_pct}%"
        pitch_str = req.pitch if (req.pitch and ("Hz" in req.pitch)) else "+0Hz"
        communicate = edge_tts.Communicate(text[:1200], voice=voice, rate=rate_str, pitch=pitch_str)
        audio_buffer = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_buffer.write(chunk["data"])
        audio_bytes = audio_buffer.getvalue()
        if not audio_bytes:
            raise RuntimeError("Empty TTS output")
        return Response(
            content=audio_bytes,
            media_type="audio/mpeg",
            headers={"Cache-Control": "no-store"},
        )
    except Exception as e:
        logger.warning(f"[TTS] edge-tts synthesis failed: {e}")
        raise HTTPException(status_code=503, detail=f"TTS unavailable: {e}")


@router.post("/recovery")
async def answer_recovery_prompt(req: RecoveryRequest):
    """Provide a gentle, non-spoiling interviewer prompt when a candidate needs to reorganize thoughts."""
    q = (req.question or "").strip()
    partial = (req.partial_answer or "").strip()
    personality = (req.personality or "professional").lower()

    if personality == "friendly":
        fallback = "No rush at all—take a breath. Try breaking your answer into the situation, what you personally did, and the final outcome."
    elif personality == "strict":
        fallback = "Take five seconds to structure your response. Focus directly on the core mechanism and one concrete example."
    else:
        fallback = "Take a brief moment to organize your thoughts. Focus on the main principle first, then walk through a specific example."

    try:
        prompt = (
            f"You are Maya, an AI interviewer ({personality} style). "
            f"The candidate paused or wants to reorganize their answer to: \"{q}\". "
            f"Their partial answer so far: \"{partial[:300]}\". "
            f"Give a brief (1-2 sentences) encouraging, professional prompt to help them structure their thoughts WITHOUT giving away the answer."
        )
        if ai_brain._GROQ_AVAILABLE:
            text = await ai_brain._groq_chat(
                [{"role": "user", "content": prompt}],
                model=ai_brain.MODEL_QUESTION,
                max_tokens=120,
                temperature=0.5,
            )
            if text and text.strip():
                return {"prompt": text.strip()}
    except Exception as e:
        logger.warning(f"[Recovery] AI prompt fallback: {e}")

    return {"prompt": fallback}


