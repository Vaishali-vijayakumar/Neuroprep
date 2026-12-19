import React, { useEffect, useRef, useState } from 'react';

/**
 * 100% Photorealistic Human AI Interviewer Avatar.
 * Renders a real human portrait with lifelike camera breathing/micro-motion,
 * and overlays Hugging Face EchoMimic lip-synced talking-head video clips
 * from `/api/avatar/speak` (never a cartoon 3D GLB model).
 */
export const SADTALKER_TRACK_PERSONAS = {
  hr: {
    name: 'Maya',
    role: 'HR Talent Lead',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  tech: {
    name: 'Alex',
    role: 'Technical Specialist',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  dsa: {
    name: 'Aria',
    role: 'DSA Evaluator',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  coding: {
    name: 'Aria',
    role: 'Live Coding Lead',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  system_design: {
    name: 'Daniel',
    role: 'System Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  lld: {
    name: 'Daniel',
    role: 'LLD Specialist',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  behavioral: {
    name: 'Maya',
    role: 'Behavioral Evaluator',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  managerial: {
    name: 'Sarah',
    role: 'Engineering Manager',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  project: {
    name: 'Alex',
    role: 'Project Viva Examiner',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  resume: {
    name: 'Sarah',
    role: 'Resume Examiner',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  stress: {
    name: 'Victor',
    role: 'Stress Interviewer',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  ai_ml: {
    name: 'Nova',
    role: 'AI / ML Specialist',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  cybersecurity: {
    name: 'Cipher',
    role: 'Security Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  cloud: {
    name: 'Marcus',
    role: 'Cloud Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  devops: {
    name: 'Soren',
    role: 'DevOps Engineer',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  },
  default: {
    name: 'Morgan',
    role: 'AI Interviewer',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&h=800&crop=faces,top&q=90'
  }
};

export default function SadTalkerRealHumanAvatar({
  aiStatus = 'speaking', // 'speaking' | 'listening' | 'thinking' | 'connecting'
  isEmpathyActive = false,
  spokenText = '',
  trackId = 'hr',
  width = '100%',
  height = '100%'
}) {
  const [realVideoUrl, setRealVideoUrl] = useState(null);
  const canvasRef = useRef(null);
  const statusRef = useRef(aiStatus);
  const empathyRef = useRef(isEmpathyActive);
  statusRef.current = aiStatus;
  empathyRef.current = isEmpathyActive;

  const cleanTrackId = String(trackId || 'hr').toLowerCase();
  const persona = SADTALKER_TRACK_PERSONAS[cleanTrackId] || SADTALKER_TRACK_PERSONAS.default;
  const isSpeaking = aiStatus === 'speaking';

  // Real-time 60fps Reactive Human Canvas Animator (blinking, nodding, listening reactions, speech articulation)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = null;
    let disposed = false;
    const img = new Image();
    img.src = persona.posterUrl;

    const render = (nowMs) => {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(64, Math.round(rect.width * dpr));
      const ch = Math.max(64, Math.round(rect.height * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      if (img.complete && img.naturalWidth > 0) {
        const t = nowMs / 1000;
        const mode = statusRef.current;
        const empathy = empathyRef.current;
        const speaking = mode === 'speaking';
        const listening = mode === 'listening';
        const thinking = mode === 'thinking';

        // Fit full face & shoulders inside horizontal panel without cropping top/chin
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const boxAspect = cw / ch;
        let dw, dh, dx, dy;
        if (boxAspect > imgAspect) {
          // Wide horizontal panel: fit height with headroom so full head & face are always visible
          dh = ch * 0.95;
          dw = dh * imgAspect;
          dx = (cw - dw) / 2;
          dy = ch * 0.025;
        } else {
          dw = cw * 0.95;
          dh = dw / imgAspect;
          dx = cw * 0.025;
          dy = (ch - dh) / 2;
        }

        // Behavioral head motion reacting to the interviewee
        let tx = 0;
        let ty = 0;
        let rot = 0;
        let scale = 1.04;

        if (speaking) {
          // Expressive conversational head movement while asking question
          tx = Math.sin(t * 1.5) * (cw * 0.007);
          ty = Math.sin(t * 2.7) * (ch * 0.009);
          rot = Math.sin(t * 1.1) * 0.02;
          scale = 1.025 + Math.sin(t * 1.9) * 0.008;
        } else if (listening) {
          // Realistic attentive double-nod reaction every ~3.4s while interviewee speaks
          const cycle = (t % 3.4) / 3.4;
          const nod1 = cycle < 0.16 ? Math.sin((cycle / 0.16) * Math.PI) : 0;
          const nod2 = (cycle >= 0.18 && cycle < 0.32) ? Math.sin(((cycle - 0.18) / 0.14) * Math.PI) * 0.75 : 0;
          const nodPulse = nod1 + nod2;
          tx = Math.sin(t * 0.75) * (cw * 0.005);
          ty = nodPulse * (ch * 0.022) + Math.sin(t * 1.2) * (ch * 0.004);
          rot = Math.sin(t * 0.85) * 0.016 + (empathy ? 0.02 : 0);
          scale = 1.02 + nodPulse * 0.01 + Math.sin(t * 1.1) * 0.005;
        } else if (thinking) {
          // Thoughtful slight head tilt while analyzing
          tx = Math.sin(t * 0.65) * (cw * 0.005);
          ty = Math.sin(t * 1.0) * (ch * 0.005);
          rot = 0.026 + Math.sin(t * 0.75) * 0.009;
          scale = 1.02;
        } else {
          // Gentle breathing
          ty = Math.sin(t * 1.3) * (ch * 0.004);
          scale = 1.015 + Math.sin(t * 1.3) * 0.005;
        }

        // Natural eye-blink cycle every ~3.2s (150ms soft blink)
        const blinkPhase = t % 3.2;
        const blink = blinkPhase < 0.15 ? Math.sin((blinkPhase / 0.15) * Math.PI) : 0;

        // Speech jaw articulation (multi-harmonic syllable cadence)
        const jawOpen = speaking
          ? Math.max(0, Math.sin(t * 11.5) * 0.5 + Math.sin(t * 17.3) * 0.3 + 0.35)
          : 0;

        ctx.clearRect(0, 0, cw, ch);
        ctx.save();
        ctx.translate(cw / 2 + tx, ch / 2 + ty);
        ctx.rotate(rot);
        ctx.scale(scale, scale);
        ctx.translate(-cw / 2, -ch / 2);

        // Draw full face & shoulders cleanly
        ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, dx, dy, dw, dh);

        // Subtle jaw/chin drop when speaking so mouth visibly articulates
        if (jawOpen > 0.05) {
          const splitY = 0.56;
          const dropPx = jawOpen * (dh * 0.011);
          const sLowerY = img.naturalHeight * splitY;
          const sLowerH = img.naturalHeight * (1 - splitY);
          const dLowerY = dy + dh * splitY;
          const dLowerH = dh * (1 - splitY);

          const grad = ctx.createRadialGradient(dx + dw * 0.5, dLowerY, 1, dx + dw * 0.5, dLowerY, dw * 0.055);
          grad.addColorStop(0, `rgba(45, 22, 20, ${0.30 * jawOpen})`);
          grad.addColorStop(1, 'rgba(45, 22, 20, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(dx + dw * 0.4, dLowerY - dh * 0.02, dw * 0.2, dh * 0.05);

          ctx.drawImage(img, 0, sLowerY, img.naturalWidth, sLowerH, dx, dLowerY + dropPx, dw, dLowerH);
        }

        // Soft feathered eyelid blink (two gentle radial gradients over eye region, no hard box)
        if (blink > 0.08) {
          const eyeY = dy + dh * 0.39;
          const eyeRx = dw * 0.045;
          for (const ex of [dx + dw * 0.43, dx + dw * 0.57]) {
            const bGrad = ctx.createRadialGradient(ex, eyeY, 1, ex, eyeY, eyeRx);
            bGrad.addColorStop(0, `rgba(180, 140, 120, ${0.35 * blink})`);
            bGrad.addColorStop(1, 'rgba(180, 140, 120, 0)');
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.arc(ex, eyeY, eyeRx, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Subtle studio webcam vignette for natural depth
        const vig = ctx.createRadialGradient(cw * 0.5, ch * 0.45, Math.min(cw, ch) * 0.32, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.72);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(20, 22, 20, 0.16)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, cw, ch);

        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [persona.posterUrl]);

  // Request photorealistic Hugging Face EchoMimic talking-head clip when speaking
  useEffect(() => {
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
  }, [isSpeaking, spokenText, persona.posterUrl, persona.body, cleanTrackId]);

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
        @keyframes humanIdleMotion {
          0%, 100% { transform: scale(1.06) translate(0px, 0px) rotate(0deg); }
          25% { transform: scale(1.072) translate(1.5px, -2px) rotate(0.25deg); }
          50% { transform: scale(1.065) translate(0px, -3px) rotate(0deg); }
          75% { transform: scale(1.072) translate(-1.5px, -1.5px) rotate(-0.25deg); }
        }
        @keyframes humanSpeakMotion {
          0%, 100% { transform: scale(1.07) translate(0px, 0px) rotate(0deg); }
          20% { transform: scale(1.085) translate(1px, -2.5px) rotate(0.35deg); }
          45% { transform: scale(1.078) translate(-1px, -1px) rotate(-0.25deg); }
          70% { transform: scale(1.088) translate(0.5px, -3px) rotate(0.3deg); }
        }
        @keyframes humanBlinkOverlay {
          0%, 92%, 100% { opacity: 0; }
          95% { opacity: 0.22; }
        }
        @keyframes humanSpeakJawOverlay {
          0%, 100% { transform: scaleY(1); opacity: 0.06; }
          30% { transform: scaleY(1.08); opacity: 0.16; }
          60% { transform: scaleY(0.98); opacity: 0.08; }
          85% { transform: scaleY(1.06); opacity: 0.14; }
        }
      `}</style>

      {/* Soft Ambient Backdrop Fill (blends horizontal panel edges seamlessly) */}
      <img
        src={persona.posterUrl}
        alt=""
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center 30%',
          filter: 'blur(24px) brightness(0.92) saturate(0.9)',
          transform: 'scale(1.12)',
          zIndex: 0,
        }}
      />

      {/* Fallback High-Res Portrait Image (full face visible) */}
      <img
        src={persona.posterUrl}
        alt={persona.name}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          objectPosition: 'center center',
          zIndex: 1,
        }}
      />

      {/* Real-Time Reactive Human Canvas Layer (Blinking, Attentive Nodding, Speech Articulation) */}
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />

      {/* Photorealistic Hugging Face EchoMimic Talking-Head Video Layer (live clip or bundled local MP4) */}
      {isSpeaking && (realVideoUrl || persona.body === 'F') && (
        <video
          key={realVideoUrl || '/avatars/female_speaking.mp4'}
          src={realVideoUrl || '/avatars/female_speaking.mp4'}
          autoPlay
          loop={!realVideoUrl}
          playsInline
          muted
          onEnded={() => {
            if (realVideoUrl) setRealVideoUrl(null);
          }}
          onError={() => {
            if (realVideoUrl) setRealVideoUrl(null);
          }}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            objectPosition: 'center center',
            zIndex: 4,
          }}
        />
      )}

      {/* Subtle Live Activity Indicator (Voice Bars / Listening Dot) */}
      <div
        aria-label={isSpeaking ? 'Interviewer speaking' : `Interviewer ${aiStatus}`}
        style={{
          position: 'absolute',
          bottom: '6px',
          right: '6px',
          padding: '3px 6px',
          borderRadius: '999px',
          background: 'rgba(17, 24, 20, 0.72)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          gap: '2.5px',
          pointerEvents: 'none',
          zIndex: 6
        }}
      >
        {isSpeaking ? (
          <>
            <span style={{ width: '2.5px', background: '#6EE7B7', borderRadius: '2px', animation: 'avatarVoiceBar 0.55s ease-in-out infinite' }} />
            <span style={{ width: '2.5px', background: '#6EE7B7', borderRadius: '2px', animation: 'avatarVoiceBar 0.45s ease-in-out 0.15s infinite' }} />
            <span style={{ width: '2.5px', background: '#6EE7B7', borderRadius: '2px', animation: 'avatarVoiceBar 0.6s ease-in-out 0.3s infinite' }} />
          </>
        ) : (
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: aiStatus === 'thinking' ? '#FBBF24' : '#93C5FD'
            }}
          />
        )}
      </div>
    </div>
  );
}
