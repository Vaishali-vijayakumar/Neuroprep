import React, { useEffect, useRef, useState } from 'react';

/**
 * 100% Real-Human Video AI Interviewer Avatar.
 * Uses real widescreen webcam MP4 video clips (`/avatars/female_interviewer.mp4` and
 * `/avatars/male_interviewer.mp4`) with live playback-rate modulation for natural
 * speaking vs. attentive listening, plus Hugging Face EchoMimic lip-synced clips
 * from `/api/avatar/speak` when available.
 */
export const SADTALKER_TRACK_PERSONAS = {
  hr: {
    name: 'Maya',
    role: 'HR Talent Lead',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  },
  tech: {
    name: 'Alex',
    role: 'Technical Specialist',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  dsa: {
    name: 'Aria',
    role: 'DSA Evaluator',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  },
  coding: {
    name: 'Aria',
    role: 'Live Coding Lead',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  },
  system_design: {
    name: 'Daniel',
    role: 'System Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  lld: {
    name: 'Daniel',
    role: 'LLD Specialist',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  behavioral: {
    name: 'Maya',
    role: 'Behavioral Evaluator',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  },
  managerial: {
    name: 'Sarah',
    role: 'Engineering Manager',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  },
  project: {
    name: 'Alex',
    role: 'Project Viva Examiner',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  resume: {
    name: 'Sarah',
    role: 'Resume Examiner',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  },
  stress: {
    name: 'Victor',
    role: 'Stress Interviewer',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  ai_ml: {
    name: 'Nova',
    role: 'AI / ML Specialist',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  },
  cybersecurity: {
    name: 'Cipher',
    role: 'Security Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  cloud: {
    name: 'Marcus',
    role: 'Cloud Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  devops: {
    name: 'Soren',
    role: 'DevOps Engineer',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/male_interviewer.mp4'
  },
  default: {
    name: 'Morgan',
    role: 'AI Interviewer',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90',
    videoUrl: '/avatars/female_interviewer.mp4'
  }
};

export default function SadTalkerRealHumanAvatar({
  aiStatus = 'speaking', // 'speaking' | 'listening' | 'thinking' | 'connecting'
  isEmpathyActive = false,
  spokenText = '',
  trackId = 'hr',
  videoUrlOverride = null,
  disableAutoFetch = false,
  playbackSpeed = 1.0,
  speechEnvelope = null, // { active: boolean, openness: number, word?: string, pulseId?: number }
  onVideoSpeechEnd = null,
  onVideoSpeechError = null,
  width = '100%',
  height = '100%'
}) {
  const [realVideoUrl, setRealVideoUrl] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const portraitImgRef = useRef(null);
  const mouthBoxRef = useRef(null); // { cx, upperY, lowerY, width, chinY } normalized [0..1]
  const speechTargetRef = useRef({ active: false, openness: 0, lastPulseAt: 0 });
  const animStateRef = useRef({ open: 0, nod: 0 });

  const cleanTrackId = String(trackId || 'hr').toLowerCase();
  const persona = SADTALKER_TRACK_PERSONAS[cleanTrackId] || SADTALKER_TRACK_PERSONAS.default;
  const isSpeaking = aiStatus === 'speaking';

  // Update real-time lip-sync target whenever VoiceEngine emits word/syllable activity
  useEffect(() => {
    if (!isSpeaking || !speechEnvelope?.active) {
      speechTargetRef.current = { active: false, openness: 0, lastPulseAt: 0 };
      return;
    }
    speechTargetRef.current = {
      active: true,
      openness: Math.max(0, Math.min(1, Number(speechEnvelope.openness) || 0.45)),
      lastPulseAt: performance.now(),
    };
  }, [isSpeaking, speechEnvelope]);

  // Request photorealistic Hugging Face EchoMimic talking-head clip when speaking (unless parent coordinates it)
  useEffect(() => {
    if (disableAutoFetch || videoUrlOverride) {
      if (!isSpeaking) setRealVideoUrl(null);
      return;
    }
    if (!isSpeaking) {
      setRealVideoUrl(null);
      return;
    }
    const text = (spokenText || '').trim();
    if (!text) return;

    let cancelled = false;
    const apiBase = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || 'http://localhost:8000';
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 120000);

    fetch(`${apiBase}/api/avatar/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.slice(0, 450),
        persona_image_url: persona.posterUrl,
        voice_gender: persona.body,
        track_id: cleanTrackId,
      }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.success && data?.video_url) {
          const fullUrl = data.video_url.startsWith('http') ? data.video_url : `${apiBase}${data.video_url}`;
          setRealVideoUrl(fullUrl);
        }
      })
      .catch(() => {})
      .finally(() => clearTimeout(tid));

    return () => {
      cancelled = true;
      clearTimeout(tid);
      controller.abort();
    };
  }, [disableAutoFetch, videoUrlOverride, isSpeaking, spokenText, persona.posterUrl, persona.body, cleanTrackId]);

  const lipSyncSrc = isSpeaking ? (videoUrlOverride || realVideoUrl) : null;
  const activeSrc = lipSyncSrc || persona.videoUrl;
  const hasLipSyncVideo = Boolean(lipSyncSrc);

  // Load persona portrait & detect exact mouth landmarks via MediaPipe FaceMesh for audio-synced lip animation
  useEffect(() => {
    let cancelled = false;
    mouthBoxRef.current = null;
    portraitImgRef.current = null;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      if (cancelled) return;
      portraitImgRef.current = img;

      // Default proportional mouth fallback before/if FaceMesh resolves
      mouthBoxRef.current = {
        cx: 0.5,
        upperY: 0.58,
        lowerY: 0.61,
        width: 0.13,
        chinY: 0.74,
      };

      try {
        let FaceMeshCtor = typeof window !== 'undefined' ? window.FaceMesh : null;
        if (!FaceMeshCtor) {
          const mp = await import('@mediapipe/face_mesh');
          FaceMeshCtor = (typeof mp.FaceMesh === 'function' ? mp.FaceMesh : null)
            || (typeof mp.default?.FaceMesh === 'function' ? mp.default.FaceMesh : null)
            || (typeof window !== 'undefined' ? window.FaceMesh : null);
        }
        if (!FaceMeshCtor || cancelled) return;

        const mesh = new FaceMeshCtor({
          locateFile: (f) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}`,
        });
        mesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: false,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        mesh.onResults((res) => {
          if (cancelled) return;
          const lm = res?.multiFaceLandmarks?.[0];
          if (lm && lm.length > 300) {
            const upper = lm[13];
            const lower = lm[14];
            const left = lm[61];
            const right = lm[291];
            const chin = lm[152];
            mouthBoxRef.current = {
              cx: (left.x + right.x) * 0.5,
              upperY: upper.y,
              lowerY: lower.y,
              width: Math.max(0.06, Math.abs(right.x - left.x)),
              chinY: chin.y,
            };
          }
          try { mesh.close(); } catch (_) {}
        });
        await mesh.send({ image: img });
      } catch (_) {}
    };
    img.src = persona.posterUrl;

    return () => {
      cancelled = true;
    };
  }, [persona.posterUrl]);

  // 60fps real-time audio-synced lip & micro-expression renderer when not playing a pre-rendered EchoMimic MP4
  useEffect(() => {
    if (hasLipSyncVideo) return;
    let rafId = 0;

    const renderFrame = (now) => {
      const canvas = canvasRef.current;
      const img = portraitImgRef.current;
      if (canvas && img && img.complete && img.naturalWidth > 0) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(64, Math.round(rect.width * dpr));
        const h = Math.max(64, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          const targetInfo = speechTargetRef.current;
          const elapsedSincePulse = now - (targetInfo.lastPulseAt || 0);
          // Natural syllable decay: opens on word boundary, relaxes between syllables
          let targetOpen = 0;
          if (isSpeaking && targetInfo.active) {
            const decay = Math.max(0.15, 1 - elapsedSincePulse / 260);
            targetOpen = targetInfo.openness * decay;
          }

          const st = animStateRef.current;
          const lerpRate = targetOpen > st.open ? 0.42 : 0.24;
          st.open += (targetOpen - st.open) * lerpRate;
          const targetNod = isSpeaking && targetInfo.active ? Math.sin(now * 0.008) * 1.4 * st.open : 0;
          st.nod += (targetNod - st.nod) * 0.15;

          // Subtle breathing motion
          const breathScale = 1.012 + Math.sin(now * 0.0018) * 0.004;
          const breathY = Math.sin(now * 0.0018) * 1.5 * dpr + st.nod * dpr;

          // Compute object-fit: cover with object-position: center 25%
          const imgAspect = img.naturalWidth / img.naturalHeight;
          const canAspect = w / h;
          let drawW, drawH;
          if (canAspect > imgAspect) {
            drawW = w * breathScale;
            drawH = drawW / imgAspect;
          } else {
            drawH = h * breathScale;
            drawW = drawH * imgAspect;
          }
          const drawX = (w - drawW) * 0.5;
          const drawY = (h - drawH) * 0.25 + breathY;

          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, drawX, drawY, drawW, drawH);

          // Render synchronized mouth / jaw articulation from FaceMesh landmarks
          const mb = mouthBoxRef.current;
          if (mb && st.open > 0.015) {
            const mx = drawX + mb.cx * drawW;
            const upperY = drawY + mb.upperY * drawH;
            const lowerY = drawY + mb.lowerY * drawH;
            const mw = mb.width * drawW;
            const chinY = drawY + mb.chinY * drawH;

            const dropPx = st.open * mw * 0.36;
            const mouthMidY = (upperY + lowerY) * 0.5;
            const rx = mw * 0.48;
            const ry = Math.max(2, dropPx * 0.62);

            // 1. Shift lower-lip & chin patch downward smoothly with soft feathered ellipse
            const patchX = mx - mw * 0.85;
            const patchY = mouthMidY - mw * 0.05;
            const patchW = mw * 1.7;
            const patchH = Math.max(mw * 0.9, (chinY - mouthMidY) + mw * 0.45);

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(mx, mouthMidY + patchH * 0.46 + dropPx * 0.5, patchW * 0.48, patchH * 0.54, 0, 0, Math.PI * 2);
            ctx.clip();

            // Sample from source image corresponding to lower-lip/chin region and draw shifted down
            const sx = ((patchX - drawX) / drawW) * img.naturalWidth;
            const sy = ((patchY - drawY) / drawH) * img.naturalHeight;
            const sw = (patchW / drawW) * img.naturalWidth;
            const sh = (patchH / drawH) * img.naturalHeight;
            if (sw > 0 && sh > 0) {
              ctx.drawImage(img, sx, sy, sw, sh, patchX, patchY + dropPx, patchW, patchH);
            }
            ctx.restore();

            // 2. Inner mouth cavity (natural dark shadow + subtle upper teeth edge)
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(mx, mouthMidY + dropPx * 0.48, rx * 0.86, ry, 0, 0, Math.PI * 2);
            const grad = ctx.createRadialGradient(mx, mouthMidY + dropPx * 0.45, rx * 0.1, mx, mouthMidY + dropPx * 0.48, Math.max(rx, ry));
            grad.addColorStop(0, 'rgba(34, 14, 15, 0.92)');
            grad.addColorStop(0.75, 'rgba(64, 26, 26, 0.85)');
            grad.addColorStop(1, 'rgba(90, 42, 40, 0.0)');
            ctx.fillStyle = grad;
            ctx.fill();

            if (st.open > 0.3) {
              ctx.beginPath();
              ctx.ellipse(mx, mouthMidY + dropPx * 0.18, rx * 0.56, Math.max(1.2, ry * 0.25), 0, 0, Math.PI);
              ctx.fillStyle = `rgba(242, 236, 228, ${Math.min(0.55, st.open * 0.6)})`;
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [hasLipSyncVideo, isSpeaking]);

  // Adjust playback rate smoothly and handle unmuted autoplay for lip-synced clips
  useEffect(() => {
    if (!hasLipSyncVideo) return;
    const vid = videoRef.current;
    if (!vid) return;
    try {
      vid.muted = false;
      vid.playbackRate = playbackSpeed;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (!videoUrlOverride) setRealVideoUrl(null);
          onVideoSpeechError?.();
        });
      }
    } catch (_) {}
  }, [isSpeaking, aiStatus, activeSrc, hasLipSyncVideo, playbackSpeed, videoUrlOverride, onVideoSpeechError]);

  return (
    <div
      style={{
        width,
        height,
        position: 'relative',
        borderRadius: '14px',
        overflow: 'hidden',
        background: '#EAECE8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <style>{`
        @keyframes avatarVoiceBar {
          0%, 100% { height: 4px; }
          50% { height: 14px; }
        }
      `}</style>

      {/* Pre-rendered EchoMimic lip-synced MP4 when available, otherwise real-time FaceMesh audio-synced canvas */}
      {hasLipSyncVideo ? (
        <video
          ref={videoRef}
          key={activeSrc}
          src={activeSrc}
          poster={persona.posterUrl}
          autoPlay
          playsInline
          muted={false}
          onEnded={() => {
            if (!videoUrlOverride) setRealVideoUrl(null);
            onVideoSpeechEnd?.();
          }}
          onError={() => {
            if (!videoUrlOverride) setRealVideoUrl(null);
            onVideoSpeechError?.();
          }}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center 25%',
            filter: isEmpathyActive ? 'contrast(1.04) saturate(1.06)' : 'contrast(1.02) saturate(1.01)',
            zIndex: 2,
          }}
        />
      ) : (
        <>
          <img
            src={persona.posterUrl}
            alt={persona.name}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: 'center 25%',
              filter: isEmpathyActive ? 'contrast(1.04) saturate(1.06)' : 'contrast(1.02) saturate(1.01)',
              zIndex: 1,
            }}
          />
          <canvas
            ref={canvasRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              filter: isEmpathyActive ? 'contrast(1.04) saturate(1.06)' : 'contrast(1.02) saturate(1.01)',
              zIndex: 2,
              pointerEvents: 'none',
            }}
          />
        </>
      )}

      {/* Subtle Live Activity Indicator (Voice Bars / Listening Dot) */}
      <div
        aria-label={isSpeaking ? 'Interviewer speaking' : `Interviewer ${aiStatus}`}
        style={{
          position: 'absolute',
          bottom: '10px',
          right: '10px',
          padding: '4px 8px',
          borderRadius: '999px',
          background: 'rgba(254, 252, 250, 0.9)',
          border: '1px solid #D8D2CE',
          display: 'flex',
          alignItems: 'center',
          gap: '3px',
          pointerEvents: 'none',
          zIndex: 6
        }}
      >
        {isSpeaking ? (
          <>
            <span style={{ width: '2.5px', background: '#526257', borderRadius: '2px', animation: 'avatarVoiceBar 0.55s ease-in-out infinite' }} />
            <span style={{ width: '2.5px', background: '#526257', borderRadius: '2px', animation: 'avatarVoiceBar 0.45s ease-in-out 0.15s infinite' }} />
            <span style={{ width: '2.5px', background: '#526257', borderRadius: '2px', animation: 'avatarVoiceBar 0.6s ease-in-out 0.3s infinite' }} />
          </>
        ) : (
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: aiStatus === 'thinking' ? '#D97706' : '#526257'
            }}
          />
        )}
      </div>
    </div>
  );
}
