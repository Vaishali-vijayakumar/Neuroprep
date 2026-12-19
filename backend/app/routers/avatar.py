"""
avatar.py
===============================================================================
Photorealistic AI Interviewer Avatar Router (/api/avatar).
Uses ZJYang/AniPortrait_official (from the DmitryRyumin/avatars Hugging Face
collection: AniPortrait — Audio-Driven Synthesis of Photorealistic Portrait
Animation) with Edge-TTS neural speech and local MP4 caching.
===============================================================================
"""

from __future__ import annotations

import asyncio
import hashlib
import os
import tempfile
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

router = APIRouter(tags=["Photorealistic AI Interviewer Avatar"])

_CACHE_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "../../.avatar_cache")
)
os.makedirs(_CACHE_DIR, exist_ok=True)
_INFLIGHT_TASKS: dict[str, asyncio.Task] = {}

ANIPORTRAIT_SPACE = "ZJYang/AniPortrait_official"


class AvatarSpeakRequest(BaseModel):
    text: str = Field(..., description="Question or statement for the interviewer to speak")
    persona_image_url: str = Field(..., description="Portrait image URL of the interviewer")
    voice_gender: str = Field("F", description="'F' or 'M'")
    track_id: Optional[str] = Field("hr", description="Interview track ID")


@router.get("/status")
async def avatar_status():
    hf_token = bool(os.getenv("HF_TOKEN", "").strip())
    hf_space = os.getenv("HF_AVATAR_SPACE", ANIPORTRAIT_SPACE).strip() or ANIPORTRAIT_SPACE
    return {
        "configured": True,
        "provider": "huggingface",
        "model": hf_space,
        "collection": "https://huggingface.co/collections/DmitryRyumin/avatars",
        "hf_token_set": hf_token,
    }


@router.get("/media/{filename}")
async def serve_avatar_media(filename: str):
    safe_name = os.path.basename(filename)
    path = os.path.join(_CACHE_DIR, safe_name)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Avatar media not found")
    return FileResponse(path, media_type="video/mp4")


async def _synthesize_tts_audio(text: str, voice_gender: str) -> Optional[str]:
    """
    Synthesizes neural speech audio using Edge-TTS, with Hugging Face
    Inference API fallback. Returns path to temp audio file.
    """
    try:
        import edge_tts

        voice = "en-US-AndrewNeural" if str(voice_gender).upper() == "M" else "en-US-JennyNeural"
        fd, tmp_audio = tempfile.mkstemp(suffix=".mp3")
        os.close(fd)
        communicate = edge_tts.Communicate(text[:450], voice=voice)
        await communicate.save(tmp_audio)
        if os.path.exists(tmp_audio) and os.path.getsize(tmp_audio) > 500:
            return tmp_audio
    except Exception as e:
        print(f"[Avatar TTS] edge-tts note: {e}")

    hf_token = os.getenv("HF_TOKEN", "").strip()
    if not hf_token:
        return None

    tts_model = os.getenv("HF_TTS_MODEL", "facebook/mms-tts-eng").strip()
    url = f"https://router.huggingface.co/hf-inference/models/{tts_model}"
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                url,
                headers={"Authorization": f"Bearer {hf_token}"},
                json={"inputs": text[:450]},
            )
            if resp.status_code == 200 and len(resp.content) > 500:
                fd, tmp_audio = tempfile.mkstemp(suffix=".flac")
                os.close(fd)
                with open(tmp_audio, "wb") as f:
                    f.write(resp.content)
                return tmp_audio
    except Exception as e:
        print(f"[Avatar TTS] HF Inference note: {e}")
    return None


@router.post("/speak")
async def generate_avatar_video(req: AvatarSpeakRequest):
    clean_text = (req.text or "").strip()
    if not clean_text:
        return {"success": False, "fallback": "facemesh_lipsync", "reason": "Empty text"}

    hf_space = os.getenv("HF_AVATAR_SPACE", ANIPORTRAIT_SPACE).strip() or ANIPORTRAIT_SPACE
    hf_token = os.getenv("HF_TOKEN", "").strip() or None
    size = int(os.getenv("ANIPORTRAIT_SIZE", "384"))
    steps = int(os.getenv("ANIPORTRAIT_STEPS", "15"))
    length = int(os.getenv("ANIPORTRAIT_LENGTH", "90"))

    cache_key = hashlib.sha1(
        f"{hf_space}:{size}:s{steps}:l{length}|{req.persona_image_url}|{req.voice_gender}|{clean_text[:300]}".encode("utf-8")
    ).hexdigest()[:16]
    cached_mp4 = os.path.join(_CACHE_DIR, f"{cache_key}.mp4")

    if os.path.exists(cached_mp4):
        return {
            "success": True,
            "cached": True,
            "video_url": f"/api/avatar/media/{cache_key}.mp4",
            "provider": "cache",
        }

    async def _run_aniportrait() -> dict:
        tmp_audio = await _synthesize_tts_audio(clean_text, req.voice_gender)
        tmp_img = None
        try:
            from gradio_client import Client, handle_file

            async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
                img_resp = await client.get(req.persona_image_url)
                if img_resp.status_code == 200:
                    fd, tmp_img = tempfile.mkstemp(suffix=".jpg")
                    os.close(fd)
                    with open(tmp_img, "wb") as f:
                        f.write(img_resp.content)

            if not tmp_img or not tmp_audio:
                return {
                    "success": False,
                    "fallback": "facemesh_lipsync",
                    "reason": "Portrait download or TTS audio failed.",
                }

            def _predict_sync():
                g_client = Client(hf_space, token=hf_token)
                return g_client.predict(
                    input_audio=handle_file(tmp_audio),
                    ref_img=handle_file(tmp_img),
                    headpose_video=None,
                    size=size,
                    steps=steps,
                    length=length,
                    seed=42,
                    api_name="/audio2video",
                )

            result = await asyncio.to_thread(_predict_sync)
            video_item = result[0] if isinstance(result, (list, tuple)) else result
            video_path = video_item.get("video") if isinstance(video_item, dict) else video_item
            if video_path and os.path.exists(str(video_path)):
                with open(str(video_path), "rb") as src, open(cached_mp4, "wb") as dst:
                    dst.write(src.read())
                return {
                    "success": True,
                    "cached": False,
                    "video_url": f"/api/avatar/media/{cache_key}.mp4",
                    "provider": hf_space,
                }
        except Exception as e:
            return {"success": False, "fallback": "facemesh_lipsync", "reason": str(e)}
        finally:
            for p in (tmp_audio, tmp_img):
                if p and os.path.exists(p):
                    try:
                        os.remove(p)
                    except Exception:
                        pass
        return {"success": False, "fallback": "facemesh_lipsync", "reason": "AniPortrait generation skipped"}

    task = _INFLIGHT_TASKS.get(cache_key)
    if task is None or task.done():
        task = asyncio.create_task(_run_aniportrait())
        _INFLIGHT_TASKS[cache_key] = task
    try:
        return await task
    finally:
        if _INFLIGHT_TASKS.get(cache_key) is task and task.done():
            _INFLIGHT_TASKS.pop(cache_key, None)
