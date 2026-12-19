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
  width = '100%',
  height = '100%'
}) {
  const [realVideoUrl, setRealVideoUrl] = useState(null);
  const videoRef = useRef(null);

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

  // Adjust playback rate smoothly between speaking (natural 1.0x) and listening/thinking (calm 0.55x)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    try {
      vid.playbackRate = isSpeaking ? 1.0 : 0.55;
      if (vid.paused) vid.play().catch(() => {});
    } catch (_) {}
  }, [isSpeaking, aiStatus, realVideoUrl]);

  const activeSrc = (isSpeaking && realVideoUrl) ? realVideoUrl : persona.videoUrl;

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

      {/* Real Human Webcam Video (100% genuine human movement, zero photo shaking) */}
      <video
        ref={videoRef}
        key={activeSrc}
        src={activeSrc}
        poster={persona.posterUrl}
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
          objectFit: 'cover',
          objectPosition: 'center 25%',
          filter: isEmpathyActive ? 'contrast(1.04) saturate(1.06)' : 'contrast(1.02) saturate(1.01)',
          zIndex: 2,
        }}
      />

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
