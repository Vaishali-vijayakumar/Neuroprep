"""
avatar.py
===============================================================================
Photorealistic Hugging Face AI Interviewer Router (/api/avatar).
Generates realistic lip-synced talking-head video clips from a persona portrait
image + TTS audio using free Hugging Face Spaces (MuseTalk / LivePortrait /
SadTalker) or a custom Colab/HF endpoint, with local MP4 caching and graceful
fallback to the browser 3D TalkingHead avatar.
===============================================================================
"""

from __future__ import annotations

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


class AvatarSpeakRequest(BaseModel):
    text: str = Field(..., description="Question or statement for the interviewer to speak")
    persona_image_url: str = Field(..., description="Portrait image URL of the interviewer")
    voice_gender: str = Field("F", description="'F' or 'M'")
    track_id: Optional[str] = Field("hr", description="Interview track ID")


@router.get("/status")
async def avatar_status():
    hf_token = bool(os.getenv("HF_TOKEN", "").strip())
    hf_space = os.getenv("HF_AVATAR_SPACE", "").strip()
    hf_endpoint = os.getenv("HF_AVATAR_ENDPOINT", "").strip()
    return {
        "configured": bool(hf_space or hf_endpoint),
        "hf_token_set": hf_token,
        "hf_avatar_space": hf_space or None,
        "hf_avatar_endpoint": hf_endpoint or None,
        "fallback": "talkinghead_3d",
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
    Synthesizes realistic neural speech audio using Edge-TTS (zero-key, ~300ms),
    with optional Hugging Face Inference API fallback. Returns path to temp audio file.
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
        return {"success": False, "fallback": "talkinghead", "reason": "Empty text"}

    cache_key = hashlib.sha1(
        f"{req.persona_image_url}|{req.voice_gender}|{clean_text[:300]}".encode("utf-8")
    ).hexdigest()[:16]
    cached_mp4 = os.path.join(_CACHE_DIR, f"{cache_key}.mp4")

    if os.path.exists(cached_mp4):
        return {
            "success": True,
            "cached": True,
            "video_url": f"/api/avatar/media/{cache_key}.mp4",
            "provider": "cache",
        }

    hf_endpoint = os.getenv("HF_AVATAR_ENDPOINT", "").strip()
    hf_space = os.getenv("HF_AVATAR_SPACE", "").strip()
    hf_token = os.getenv("HF_TOKEN", "").strip() or None

    if not hf_endpoint and not hf_space:
        return {
            "success": False,
            "fallback": "talkinghead",
            "reason": "Set HF_AVATAR_SPACE (e.g. TMElyralab/MuseTalk) or HF_AVATAR_ENDPOINT in backend/.env",
        }

    # 1. Custom FastAPI/Gradio HTTP endpoint (e.g. Colab T4 + MuseTalk)
    if hf_endpoint:
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                res = await client.post(
                    hf_endpoint,
                    json={
                        "text": clean_text[:450],
                        "image_url": req.persona_image_url,
                        "voice_gender": req.voice_gender,
                    },
                )
                if res.status_code == 200 and res.headers.get("content-type", "").startswith("video/"):
                    with open(cached_mp4, "wb") as f:
                        f.write(res.content)
                    return {
                        "success": True,
                        "cached": False,
                        "video_url": f"/api/avatar/media/{cache_key}.mp4",
                        "provider": "hf_custom_endpoint",
                    }
        except Exception as e:
            return {"success": False, "fallback": "talkinghead", "reason": str(e)}

    # 2. Hugging Face Space via gradio_client (MuseTalk / SadTalker / LivePortrait)
    if hf_space:
        tmp_audio = await _synthesize_tts_audio(clean_text, req.voice_gender)
        tmp_img = None
        try:
            from gradio_client import Client, handle_file

            # Download portrait image to temp file
            async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
                img_resp = await client.get(req.persona_image_url)
                if img_resp.status_code == 200:
                    fd, tmp_img = tempfile.mkstemp(suffix=".jpg")
                    os.close(fd)
                    with open(tmp_img, "wb") as f:
                        f.write(img_resp.content)

            if not tmp_img or not tmp_audio:
                return {
                    "success": False,
                    "fallback": "talkinghead",
                    "reason": "Portrait download or HF TTS audio failed (ensure HF_TOKEN is set).",
                }

            g_client = Client(hf_space, token=hf_token)
            if "echomimic" in hf_space.lower():
                result = g_client.predict(
                    uploaded_img=handle_file(tmp_img),
                    uploaded_audio=handle_file(tmp_audio),
                    width=512,
                    height=512,
                    steps=20,
                    fps=24,
                    device="cuda",
                    api_name="/generate_video",
                )
            else:
                result = g_client.predict(
                    handle_file(tmp_img),
                    handle_file(tmp_audio),
                    api_name="/predict",
                )
            video_path = result[0] if isinstance(result, (list, tuple)) else result
            if isinstance(video_path, dict):
                video_path = video_path.get("video") or video_path.get("path")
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
            return {"success": False, "fallback": "talkinghead", "reason": str(e)}
        finally:
            for p in (tmp_audio, tmp_img):
                if p and os.path.exists(p):
                    try:
                        os.remove(p)
                    except Exception:
                        pass

    return {"success": False, "fallback": "talkinghead", "reason": "Avatar generation skipped"}
