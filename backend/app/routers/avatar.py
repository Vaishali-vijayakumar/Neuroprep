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


class AvatarSpeakRequest(BaseModel):
    text: str = Field(..., description="Question or statement for the interviewer to speak")
    persona_image_url: str = Field(..., description="Portrait image URL of the interviewer")
    voice_gender: str = Field("F", description="'F' or 'M'")
    track_id: Optional[str] = Field("hr", description="Interview track ID")


@router.get("/status")
async def avatar_status():
    higgsfield_key = bool((os.getenv("HIGGSFIELD_API_KEY") or os.getenv("HF_KEY") or "").strip())
    higgsfield_model = os.getenv("HIGGSFIELD_MODEL", "higgsfield-ai/speak/v2").strip()
    hf_token = bool(os.getenv("HF_TOKEN", "").strip())
    hf_space = os.getenv("HF_AVATAR_SPACE", "").strip()
    hf_endpoint = os.getenv("HF_AVATAR_ENDPOINT", "").strip()
    return {
        "configured": bool(higgsfield_key or hf_space or hf_endpoint),
        "higgsfield_configured": higgsfield_key,
        "higgsfield_model": higgsfield_model if higgsfield_key else None,
        "hf_token_set": hf_token,
        "hf_avatar_space": hf_space or None,
        "hf_avatar_endpoint": hf_endpoint or None,
        "fallback": "facemesh_lipsync",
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


def _extract_video_url(result) -> Optional[str]:
    if isinstance(result, str) and result.startswith("http"):
        return result
    if isinstance(result, dict):
        for key in ("video", "output", "result", "data"):
            val = result.get(key)
            if isinstance(val, dict) and isinstance(val.get("url"), str):
                return val["url"]
            if isinstance(val, str) and val.startswith("http"):
                return val
        if isinstance(result.get("url"), str):
            return result["url"]
    return None


async def _generate_with_higgsfield(
    text: str,
    image_url: str,
    voice_gender: str,
    cached_mp4: str,
    higgsfield_key: str,
    model_id: str,
) -> Optional[dict]:
    tmp_audio = await _synthesize_tts_audio(text, voice_gender)
    if not tmp_audio:
        return None
    try:
        # Ensure SDK sees HF_KEY if user configured HIGGSFIELD_API_KEY
        if not os.getenv("HF_KEY") and higgsfield_key:
            os.environ["HF_KEY"] = higgsfield_key

        import higgsfield_client

        audio_url = higgsfield_client.upload_file(tmp_audio)
        result = await higgsfield_client.subscribe_async(
            model_id,
            arguments={
                "prompt": "Professional technical interviewer speaking clearly and naturally to the camera, natural head movement and studio lighting",
                "image_url": image_url,
                "audio_url": audio_url,
                "quality": os.getenv("HIGGSFIELD_QUALITY", "high"),
            },
        )
        video_url = _extract_video_url(result)
        if video_url:
            async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
                vid_resp = await client.get(video_url)
                if vid_resp.status_code == 200 and len(vid_resp.content) > 1000:
                    with open(cached_mp4, "wb") as f:
                        f.write(vid_resp.content)
                    return {
                        "success": True,
                        "cached": False,
                        "video_url": f"/api/avatar/media/{os.path.basename(cached_mp4)}",
                        "provider": f"higgsfield:{model_id}",
                    }
    except ImportError:
        print("[Avatar Higgsfield] higgsfield-client not installed; run pip install higgsfield-client")
    except Exception as e:
        print(f"[Avatar Higgsfield] generation note: {e}")
    finally:
        if tmp_audio and os.path.exists(tmp_audio):
            try:
                os.remove(tmp_audio)
            except Exception:
                pass
    return None


@router.post("/speak")
async def generate_avatar_video(req: AvatarSpeakRequest):
    clean_text = (req.text or "").strip()
    if not clean_text:
        return {"success": False, "fallback": "facemesh_lipsync", "reason": "Empty text"}

    higgsfield_key = (os.getenv("HIGGSFIELD_API_KEY") or os.getenv("HF_KEY") or "").strip()
    higgsfield_model = os.getenv("HIGGSFIELD_MODEL", "higgsfield-ai/speak/v2").strip()
    hf_space = os.getenv("HF_AVATAR_SPACE", "").strip()
    hf_width = int(os.getenv("HF_AVATAR_WIDTH", "512"))
    hf_height = int(os.getenv("HF_AVATAR_HEIGHT", "512"))
    hf_steps = int(os.getenv("HF_AVATAR_STEPS", "20"))
    hf_fps = int(os.getenv("HF_AVATAR_FPS", "24"))
    provider_tag = (
        f"higgsfield:{higgsfield_model}"
        if higgsfield_key
        else f"hf:{hf_space}:{hf_width}x{hf_height}:s{hf_steps}:f{hf_fps}"
    )

    cache_key = hashlib.sha1(
        f"{provider_tag}|{req.persona_image_url}|{req.voice_gender}|{clean_text[:300]}".encode("utf-8")
    ).hexdigest()[:16]
    cached_mp4 = os.path.join(_CACHE_DIR, f"{cache_key}.mp4")

    if os.path.exists(cached_mp4):
        return {
            "success": True,
            "cached": True,
            "video_url": f"/api/avatar/media/{cache_key}.mp4",
            "provider": "cache",
        }

    # 1. Primary: High-end Higgsfield Speak model
    if higgsfield_key:
        hf_res = await _generate_with_higgsfield(
            clean_text,
            req.persona_image_url,
            req.voice_gender,
            cached_mp4,
            higgsfield_key,
            higgsfield_model,
        )
        if hf_res:
            return hf_res

    hf_endpoint = os.getenv("HF_AVATAR_ENDPOINT", "").strip()
    hf_space = os.getenv("HF_AVATAR_SPACE", "").strip()
    hf_token = os.getenv("HF_TOKEN", "").strip() or None

    if not hf_endpoint and not hf_space:
        return {
            "success": False,
            "fallback": "facemesh_lipsync",
            "reason": "Set HIGGSFIELD_API_KEY (or HF_KEY) in backend/.env to enable Higgsfield Speak.",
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

    # 2. Hugging Face Space via gradio_client (EchoMimic / MuseTalk / SadTalker / LivePortrait)
    if hf_space:
        async def _run_hf_space() -> dict:
            tmp_audio = await _synthesize_tts_audio(clean_text, req.voice_gender)
            tmp_img = None
            try:
                from gradio_client import Client, handle_file

                # Download high-res portrait image to temp file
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
                    if "echomimic" in hf_space.lower():
                        return g_client.predict(
                            uploaded_img=handle_file(tmp_img),
                            uploaded_audio=handle_file(tmp_audio),
                            width=hf_width,
                            height=hf_height,
                            steps=hf_steps,
                            fps=hf_fps,
                            cfg=2.5,
                            device="cuda",
                            api_name="/generate_video",
                        )
                    return g_client.predict(
                        handle_file(tmp_img),
                        handle_file(tmp_audio),
                        api_name="/predict",
                    )

                result = await asyncio.to_thread(_predict_sync)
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
                        "resolution": f"{hf_width}x{hf_height}@{hf_fps}fps",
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
            return {"success": False, "fallback": "facemesh_lipsync", "reason": "Avatar generation skipped"}

        task = _INFLIGHT_TASKS.get(cache_key)
        if task is None or task.done():
            task = asyncio.create_task(_run_hf_space())
            _INFLIGHT_TASKS[cache_key] = task
        try:
            return await task
        finally:
            if _INFLIGHT_TASKS.get(cache_key) is task and task.done():
                _INFLIGHT_TASKS.pop(cache_key, None)

    return {"success": False, "fallback": "facemesh_lipsync", "reason": "Avatar generation skipped"}
