"""
Google Colab T4 Avatar Server (SadTalker + Edge-TTS + FastAPI)
==============================================================
Run this in a Google Colab T4 GPU notebook to generate real-time lip-synced
interviewer MP4 videos for NeuroPrep's `/api/avatar/speak` endpoint.

Colab Setup Cells:
  Cell 1 (Install SadTalker + Dependencies):
    !git clone https://github.com/OpenTalker/SadTalker.git /content/SadTalker
    %cd /content/SadTalker
    !pip install -q edge-tts fastapi uvicorn httpx python-multipart
    !bash scripts/download_models.sh
    !wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O /usr/local/bin/cloudflared
    !chmod +x /usr/local/bin/cloudflared

  Cell 2 (Run Server + Cloudflare Tunnel):
    !python /content/colab_avatar_server.py &
    !cloudflared tunnel --url http://localhost:8001

  Then copy the printed `https://....trycloudflare.com` URL and set in `backend/.env`:
    HF_AVATAR_ENDPOINT=https://your-tunnel.trycloudflare.com/generate
"""

import hashlib
import os
import subprocess
import tempfile
from pathlib import Path

import edge_tts
import httpx
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

app = FastAPI(title="NeuroPrep Colab Avatar Server")

SADTALKER_DIR = Path(os.getenv("SADTALKER_DIR", "/content/SadTalker"))
CACHE_DIR = Path("/content/avatar_cache")
IMG_CACHE_DIR = CACHE_DIR / "images"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
IMG_CACHE_DIR.mkdir(parents=True, exist_ok=True)


class GenerateRequest(BaseModel):
    text: str
    image_url: str
    voice_gender: str = "F"


async def _get_portrait(image_url: str) -> Path:
    key = hashlib.sha1(image_url.encode("utf-8")).hexdigest()[:16]
    img_path = IMG_CACHE_DIR / f"{key}.jpg"
    if img_path.exists() and img_path.stat().st_size > 1000:
        return img_path

    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        resp = await client.get(image_url)
        resp.raise_for_status()
        img_path.write_bytes(resp.content)
    return img_path


async def _tts_to_mp3(text: str, voice_gender: str, out_path: Path) -> None:
    voice = "en-US-AndrewNeural" if voice_gender.upper() == "M" else "en-US-JennyNeural"
    communicate = edge_tts.Communicate(text[:450], voice=voice)
    await communicate.save(str(out_path))


@app.get("/health")
def health():
    return {"status": "ok", "sadtalker_exists": SADTALKER_DIR.exists()}


@app.post("/generate")
async def generate_avatar(req: GenerateRequest):
    clean_text = (req.text or "").strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Empty text")

    key = hashlib.sha1(f"{req.image_url}|{req.voice_gender}|{clean_text[:300]}".encode("utf-8")).hexdigest()[:16]
    out_mp4 = CACHE_DIR / f"{key}.mp4"
    if out_mp4.exists() and out_mp4.stat().st_size > 5000:
        return FileResponse(out_mp4, media_type="video/mp4")

    img_path = await _get_portrait(req.image_url)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        audio_path = tmp / "speech.mp3"
        result_dir = tmp / "results"
        result_dir.mkdir(parents=True, exist_ok=True)

        await _tts_to_mp3(clean_text, req.voice_gender, audio_path)

        cmd = [
            "python",
            str(SADTALKER_DIR / "inference.py"),
            "--driven_audio", str(audio_path),
            "--source_image", str(img_path),
            "--result_dir", str(result_dir),
            "--still",
            "--preprocess", "crop",
            "--size", "256",
        ]
        proc = subprocess.run(cmd, cwd=str(SADTALKER_DIR), capture_output=True, text=True, timeout=90)
        if proc.returncode != 0:
            raise HTTPException(status_code=500, detail=f"SadTalker failed: {proc.stderr[-300:]}")

        mp4s = list(result_dir.rglob("*.mp4"))
        if not mp4s:
            raise HTTPException(status_code=500, detail="No MP4 produced by SadTalker")

        out_mp4.write_bytes(mp4s[0].read_bytes())

    return FileResponse(out_mp4, media_type="video/mp4")


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
