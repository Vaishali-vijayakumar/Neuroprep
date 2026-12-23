import React, { useEffect, useRef } from 'react';
import { Mic, Volume2, Loader2, Sparkles, Pause } from 'lucide-react';

/**
 * CircularVoiceVisualizer
 * -----------------------
 * Voice-only AI Interviewer centerpiece for NeuroPrep.
 * Renders an organic, audio-reactive circular waveform driven by real
 * Web Audio AnalyserNode data (when Maya speaks) or AudioAnalyser mic volume
 * (when the candidate speaks), without any human face or cartoon avatar.
 */
export default function CircularVoiceVisualizer({
  personaName = 'MORGAN',
  personaTitle = 'Interview Evaluator',
  currentStage = 'Introduction',
  aiStatus = 'waiting', // 'speaking' | 'listening' | 'thinking' | 'evaluating' | 'waiting'
  isPaused = false,
  aiAudioLevel = 0,     // 0 - 100
  aiSpectrum = null,    // array of frequency bins (0 - 255)
  userMicLevel = 0,     // 0 - 100
  micEnabled = true,
  ttsProvider = 'neural',
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({ aiStatus, isPaused, aiAudioLevel, aiSpectrum, userMicLevel });
  stateRef.current = { aiStatus, isPaused, aiAudioLevel, aiSpectrum, userMicLevel };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let phase = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const size = 280;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const { aiStatus: st, isPaused: paused, aiAudioLevel: aiLvl, aiSpectrum: spec, userMicLevel: micLvl } = stateRef.current;

      phase += paused ? 0.005 : st === 'thinking' || st === 'evaluating' ? 0.045 : 0.025;

      const activeLevel = paused
        ? 0
        : st === 'speaking'
        ? Math.max(8, aiLvl)
        : st === 'listening'
        ? Math.max(4, micLvl)
        : 0;

      // Outer subtle ambient halo
      const haloRadius = 96 + (activeLevel / 100) * 18 + Math.sin(phase) * 2.5;
      const grad = ctx.createRadialGradient(cx, cy, 42, cx, cy, haloRadius + 18);
      if (st === 'listening' && !paused) {
        grad.addColorStop(0, 'rgba(82, 98, 87, 0.22)');
        grad.addColorStop(0.7, 'rgba(104, 112, 95, 0.09)');
        grad.addColorStop(1, 'rgba(82, 98, 87, 0)');
      } else if (st === 'evaluating' || st === 'thinking') {
        grad.addColorStop(0, 'rgba(154, 104, 84, 0.16)');
        grad.addColorStop(0.7, 'rgba(82, 98, 87, 0.08)');
        grad.addColorStop(1, 'rgba(82, 98, 87, 0)');
      } else {
        grad.addColorStop(0, 'rgba(82, 98, 87, 0.20)');
        grad.addColorStop(0.7, 'rgba(82, 98, 87, 0.07)');
        grad.addColorStop(1, 'rgba(82, 98, 87, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius + 18, 0, Math.PI * 2);
      ctx.fill();

      // Concentric guide ring
      ctx.strokeStyle = st === 'listening' && !paused
        ? 'rgba(82, 98, 87, 0.28)'
        : 'rgba(216, 210, 206, 0.75)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, 86, 0, Math.PI * 2);
      ctx.stroke();

      // Radial audio-reactive bars (48 bars around the circle)
      const bars = 48;
      const baseR = 68;
      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        let magnitude = 0;

        if (!paused && st === 'speaking') {
          if (spec && spec.length > 0) {
            const bin = spec[i % spec.length] || 0;
            magnitude = (bin / 255) * 28 + (aiLvl / 100) * 6;
          } else {
            const wave = Math.sin(angle * 4 + phase * 2.4) * 0.5 + 0.5;
            magnitude = (aiLvl / 100) * 26 * (0.45 + 0.55 * wave);
          }
        } else if (!paused && st === 'listening') {
          const wave = Math.sin(angle * 3 - phase * 2.2) * 0.5 + 0.5;
          magnitude = 3 + (micLvl / 100) * 26 * (0.4 + 0.6 * wave);
        } else if (!paused && (st === 'thinking' || st === 'evaluating')) {
          const sweep = Math.sin(angle - phase * 2.5) * 0.5 + 0.5;
          magnitude = 3 + Math.pow(sweep, 3) * 14;
        } else {
          magnitude = 2.5 + Math.sin(phase + i * 0.25) * 1.5;
        }

        const r1 = baseR;
        const r2 = baseR + Math.max(2, magnitude);
        const x1 = cx + Math.cos(angle) * r1;
        const y1 = cy + Math.sin(angle) * r1;
        const x2 = cx + Math.cos(angle) * r2;
        const y2 = cy + Math.sin(angle) * r2;

        ctx.strokeStyle =
          st === 'evaluating' && !paused
            ? 'rgba(154, 104, 84, 0.85)'
            : st === 'speaking' && !paused
            ? 'rgba(82, 98, 87, 0.92)'
            : st === 'listening' && !paused
            ? 'rgba(65, 80, 70, 0.88)'
            : 'rgba(137, 135, 138, 0.45)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Inner core disc
      const coreRadius = 56 + (activeLevel / 100) * 4;
      const coreGrad = ctx.createLinearGradient(cx - 50, cy - 50, cx + 50, cy + 50);
      if (paused) {
        coreGrad.addColorStop(0, '#F5F0EB');
        coreGrad.addColorStop(1, '#E8E2DC');
      } else if (st === 'speaking') {
        coreGrad.addColorStop(0, '#526257');
        coreGrad.addColorStop(1, '#3D4B41');
      } else if (st === 'listening') {
        coreGrad.addColorStop(0, '#5D7062');
        coreGrad.addColorStop(1, '#415046');
      } else if (st === 'evaluating') {
        coreGrad.addColorStop(0, '#9A6854');
        coreGrad.addColorStop(1, '#7D5140');
      } else {
        coreGrad.addColorStop(0, '#FCF9F6');
        coreGrad.addColorStop(1, '#EAECE8');
      }

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  const statusMeta = (() => {
    if (isPaused) {
      return {
        label: 'Interview paused',
        sublabel: 'Click Resume when you are ready to continue',
        badgeBg: '#F5EBE6',
        badgeColor: '#9A6854',
        iconColor: '#526257',
        Icon: Pause,
      };
    }
    switch (aiStatus) {
      case 'speaking':
        return {
          label: `${personaName.charAt(0) + personaName.slice(1).toLowerCase()} is speaking`,
          sublabel: ttsProvider === 'neural' ? 'Natural voice stream active • Press Space to respond' : 'Voice active • Press Space to respond',
          badgeBg: '#EAECE8',
          badgeColor: '#415046',
          iconColor: '#FFFFFF',
          Icon: Volume2,
        };
      case 'listening':
        return {
          label: `${personaName.charAt(0) + personaName.slice(1).toLowerCase()} is listening`,
          sublabel: micEnabled ? 'Microphone active — speak naturally at your own pace' : 'Microphone muted — unmute or type your response',
          badgeBg: '#E6F0EA',
          badgeColor: '#2F523B',
          iconColor: '#FFFFFF',
          Icon: Mic,
        };
      case 'evaluating':
        return {
          label: `${personaName.charAt(0) + personaName.slice(1).toLowerCase()} is evaluating your response`,
          sublabel: 'Reviewing clarity, depth, and key concepts...',
          badgeBg: '#F5EBE6',
          badgeColor: '#9A6854',
          iconColor: '#FFFFFF',
          Icon: Sparkles,
        };
      case 'thinking':
        return {
          label: `${personaName.charAt(0) + personaName.slice(1).toLowerCase()} is thinking`,
          sublabel: 'Preparing a contextual follow-up question...',
          badgeBg: '#EAECE8',
          badgeColor: '#4F5056',
          iconColor: '#526257',
          Icon: Loader2,
        };
      default:
        return {
          label: 'Waiting for your response',
          sublabel: micEnabled ? 'Microphone ready — start speaking when ready' : 'Enable microphone or type below to answer',
          badgeBg: '#FCF9F6',
          badgeColor: '#526257',
          iconColor: '#526257',
          Icon: Mic,
        };
    }
  })();

  const StatusIcon = statusMeta.Icon;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      height: '100%',
      padding: '20px 16px',
      textAlign: 'center',
      userSelect: 'none',
    }}>
      {/* Identity Header */}
      <div style={{ marginBottom: '6px' }}>
        <div style={{
          fontSize: '1.25rem',
          fontWeight: 700,
          color: 'var(--main-heading)',
          fontFamily: 'var(--font-heading)',
          letterSpacing: '-0.02em',
        }}>
          {personaName} – {personaTitle}
        </div>
        <div style={{
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--text-muted)',
          marginTop: '2px',
          fontFamily: 'var(--font-body)',
        }}>
          Stage: <span style={{ color: 'var(--btn-sage)', fontWeight: 700 }}>{currentStage}</span>
        </div>
      </div>

      {/* Circular Audio Visualizer */}
      <div style={{ position: 'relative', width: '280px', height: '280px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '280px', height: '280px', display: 'block' }}
        />
        <div style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}>
          <StatusIcon
            size={30}
            color={statusMeta.iconColor}
            style={{
              animation: !isPaused && aiStatus === 'thinking' ? 'spin 1.4s linear infinite' : undefined,
            }}
          />
          <span style={{
            marginTop: '6px',
            fontSize: '10.5px',
            fontWeight: 800,
            letterSpacing: '0.8px',
            textTransform: 'uppercase',
            color: statusMeta.iconColor,
            opacity: 0.9,
          }}>
            {isPaused ? 'Paused' : aiStatus}
          </span>
        </div>
      </div>

      {/* Live Status Pill & Sublabel */}
      <div style={{
        marginTop: '4px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '6px',
      }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 16px',
          borderRadius: '999px',
          backgroundColor: statusMeta.badgeBg,
          color: statusMeta.badgeColor,
          border: '1px solid var(--border-color)',
          fontSize: '0.88rem',
          fontWeight: 700,
          fontFamily: 'var(--font-body)',
        }}>
          <span style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: statusMeta.badgeColor,
          }} />
          {statusMeta.label}
        </div>
        <div style={{
          fontSize: '0.78rem',
          color: 'var(--text-muted)',
          fontWeight: 500,
          maxWidth: '340px',
          lineHeight: 1.4,
        }}>
          {statusMeta.sublabel}
        </div>
      </div>
    </div>
  );
}
