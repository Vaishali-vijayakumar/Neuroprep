import React, { useEffect, useState } from 'react';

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
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&q=90'
  },
  tech: {
    name: 'Alex',
    role: 'Technical Specialist',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&q=90'
  },
  dsa: {
    name: 'Aria',
    role: 'DSA Evaluator',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&q=90'
  },
  coding: {
    name: 'Aria',
    role: 'Live Coding Lead',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&q=90'
  },
  system_design: {
    name: 'Daniel',
    role: 'System Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&q=90'
  },
  lld: {
    name: 'Daniel',
    role: 'LLD Specialist',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&q=90'
  },
  behavioral: {
    name: 'Maya',
    role: 'Behavioral Evaluator',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&q=90'
  },
  managerial: {
    name: 'Sarah',
    role: 'Engineering Manager',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&q=90'
  },
  project: {
    name: 'Alex',
    role: 'Project Viva Examiner',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&q=90'
  },
  resume: {
    name: 'Sarah',
    role: 'Resume Examiner',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=1200&q=90'
  },
  stress: {
    name: 'Victor',
    role: 'Stress Interviewer',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&q=90'
  },
  ai_ml: {
    name: 'Nova',
    role: 'AI / ML Specialist',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&q=90'
  },
  cybersecurity: {
    name: 'Cipher',
    role: 'Security Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&q=90'
  },
  cloud: {
    name: 'Marcus',
    role: 'Cloud Architect',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=1200&q=90'
  },
  devops: {
    name: 'Soren',
    role: 'DevOps Engineer',
    body: 'M',
    posterUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1200&q=90'
  },
  default: {
    name: 'Morgan',
    role: 'AI Interviewer',
    body: 'F',
    posterUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&q=90'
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

  const cleanTrackId = String(trackId || 'hr').toLowerCase();
  const persona = SADTALKER_TRACK_PERSONAS[cleanTrackId] || SADTALKER_TRACK_PERSONAS.default;
  const isSpeaking = aiStatus === 'speaking';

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

      {/* Realistic Human Portrait Base Layer with Lifelike Head Sway, Nod & Breathing */}
      <img
        src={persona.posterUrl}
        alt={persona.name}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center 35%',
          animation: isSpeaking ? 'humanSpeakMotion 2.6s ease-in-out infinite' : 'humanIdleMotion 5.5s ease-in-out infinite',
          filter: isEmpathyActive ? 'contrast(1.06) saturate(1.08)' : 'contrast(1.03) saturate(1.02)',
          willChange: 'transform',
          zIndex: 1,
        }}
      />

      {/* Subtle Natural Eye-Blink & Speech-Cadence Micro-Shading Layer */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(circle at 50% 44%, rgba(25, 22, 20, 0.25) 0%, transparent 28%)',
          animation: 'humanBlinkOverlay 4.2s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />

      {isSpeaking && (
        <div
          style={{
            position: 'absolute',
            left: '35%',
            right: '35%',
            top: '50%',
            bottom: '22%',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse at center, rgba(255,255,255,0.18) 0%, transparent 70%)',
            animation: 'humanSpeakJawOverlay 0.42s ease-in-out infinite',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        />
      )}

      {/* Photorealistic Hugging Face EchoMimic Talking-Head Video Layer (when ZeroGPU quota allows) */}
      {realVideoUrl && isSpeaking && (
        <video
          src={realVideoUrl}
          autoPlay
          playsInline
          muted
          onEnded={() => setRealVideoUrl(null)}
          onError={() => setRealVideoUrl(null)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center 35%',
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
