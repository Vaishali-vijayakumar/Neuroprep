import React, { useEffect, useRef, useState, useCallback } from 'react';
import useInterviewStore from '../../store/interviewStore';
import VideoFeed from './VideoFeed';
import MonacoEditorPanel from './MonacoEditorPanel';
import CodingRoom from './CodingRoom';

import { VoiceEngine } from './engines/VoiceEngine';
import { AudioAnalyser } from './engines/AudioAnalyser';
import { FaceEngine } from './engines/FaceEngine';
import { VocalIntelligenceEngine } from './engines/VocalIntelligenceEngine';
import { AIQuestionEngine } from './engines/AIQuestionEngine';
import { useInterviewSocket, startInterviewSession } from './useInterviewSocket';
import { HeyGenAvatarService } from './engines/HeyGenAvatarService';
import SadTalkerRealHumanAvatar, { SADTALKER_TRACK_PERSONAS } from './SadTalkerRealHumanAvatar';

// ── Monochrome design tokens ──────────────────────────────────────────────────
const BLACK = '#111111';
const GREY = '#6B7280';
const BORDER = '#E5E7EB';
const BG = '#F9FAFB';

// ── Persona & Stage definitions per track ─────────────────────────────────────
const TRACK_PERSONAS = {
 hr: { name: "MAYA", title: "HR Talent Lead" },
 tech: { name: "ALEX", title: "Technical Specialist" },
 dsa: { name: "ARIA", title: "DSA Evaluator" },
 coding: { name: "ARIA", title: "Live Coding Lead" },
 system_design: { name: "DANIEL", title: "System Architect" },
 lld: { name: "DANIEL", title: "LLD Expert" },
 behavioral: { name: "MAYA", title: "Behavioral Evaluator" },
 managerial: { name: "SARAH", title: "Engineering Manager" },
 project: { name: "ALEX", title: "Project Viva Examiner" },
 resume: { name: "SARAH", title: "Resume Examiner" },
 stress: { name: "VICTOR", title: "Stress Interviewer" },
 ai_ml: { name: "NOVA", title: "AI / ML Specialist" },
 cybersecurity: { name: "CIPHER", title: "Security Specialist" },
 cloud: { name: "MARCUS", title: "Cloud Architect" },
 devops: { name: "SOREN", title: "DevOps Engineer" },
 default: { name: "MORGAN", title: "AI Interviewer" },
};

const TRACK_STAGES = {
 hr: ["Introduction", "Background", "Experience", "Behavioral", "Career Goals", "Company Fit", "Final"],
 dsa: ["Warm-up", "Concept", "Problem", "Optimization", "Complexity", "Follow-up"],
 coding: ["Warm-up", "Concept", "Problem", "Optimization", "Complexity", "Follow-up"],
 system_design: ["Requirements", "Scale", "API Design", "Database", "Bottlenecks", "Trade-offs", "Failure Handling"],
 lld: ["Overview", "Classes & Design", "SOLID Principles", "Design Patterns", "Relationships", "Wrap-up"],
 behavioral: ["Situation", "Task", "Action", "Result", "Leadership", "Reflection"],
 project: ["Overview", "Architecture", "Technology", "Database", "API", "Deployment", "Challenges"],
 resume: ["Introduction", "Resume Deep Dive", "Project Ownership", "Skills Verification", "Final"],
 managerial: ["Team Context", "Delegation", "Conflict Resolution", "Prioritization", "Risk Management", "Wrap-up"],
 ai_ml: ["Fundamentals", "Model Architecture", "Training & Tuning", "Vector DB & RAG", "Evaluation", "Wrap-up"],
 cloud: ["Architecture", "Services", "Scalability", "Fault Tolerance", "Security", "Wrap-up"],
 devops: ["CI/CD Pipeline", "Containers", "Kubernetes", "Monitoring", "Disaster Recovery", "Wrap-up"],
 default: ["Intro", "Core Concepts", "Deep Dive", "Trade-offs", "Optimization", "Wrap-up"],
};

const CALM_CORNER_QUOTES = [
  "You are doing wonderful practice! Step by step, your confidence is growing.",
  "Take a deep, grounding breath. Your skills and preparation are working for you.",
  "A momentary pause is a sign of thoughtful mastery, not hesitation.",
  "Focus on clarity over speed. Break the problem down into simple fundamentals.",
  "Every great engineer takes tactical pauses to structure scalable thoughts."
];

export default function InterviewRoom() {
 const config = useInterviewStore((s) => s.config);
 const elapsedSeconds = useInterviewStore((s) => s.elapsedSeconds) || 0;
 const tickTimer = useInterviewStore((s) => s.tickTimer);
 const endInterview = useInterviewStore((s) => s.endInterview);
 const exitInterview = useInterviewStore((s) => s.exitInterview);
 const addTranscriptLine = useInterviewStore((s) => s.addTranscriptLine);
 const setStressIndex = useInterviewStore((s) => s.setStressIndex);
 const sharedStream = useInterviewStore((s) => s.mediaStream);

  const trackId = String(config?.trackId || 'default').toLowerCase();
  const persona = TRACK_PERSONAS[trackId] || TRACK_PERSONAS.default || { name: 'MORGAN', title: 'AI Interviewer' };
  const stages = TRACK_STAGES[trackId] || TRACK_STAGES.default || ['Introduction', 'Core Questions', 'Wrap-up'];
  const isCoding = trackId === 'coding' || trackId === 'dsa' || trackId === 'system_design' || trackId === 'lld';

  // Engine refs
  const voiceRef = useRef(null);
  const audioRef = useRef(null);
  const faceRef = useRef(null);
  const vocalRef = useRef(null);
  const canvasRef = useRef(null);
  const aiEngineRef = useRef(null);
  const fallbackIndexRef = useRef(0);
  const cleanupRef = useRef(null);

 // Initialize engine synchronously to load first question immediately
 if (!aiEngineRef.current) {
 try {
 aiEngineRef.current = new AIQuestionEngine(config || {});
 } catch (_) {}
 }

 // Local UI state
 const [stream, setStream] = useState(null);
 const [sessionId, setSessionId] = useState(null);
 const [aiStatus, setAiStatus] = useState('speaking'); // 'connecting' | 'speaking' | 'listening' | 'thinking'
 const [micEnabled, setMicEnabled] = useState(true);
 const [camEnabled, setCamEnabled] = useState(true);
 const [interimText, setInterimText] = useState('');
 const [userAnswerText, setUserAnswerText] = useState('');
 const [submitWarning, setSubmitWarning] = useState('');
 const [currentCode, setCurrentCode] = useState('');
  const [currentQ, setCurrentQ] = useState(() => {
    try {
      const q = aiEngineRef.current?.getNextQuestion?.();
      return (typeof q === 'string' && q.trim()) ? q : 'Please introduce yourself and explain your academic background and key technical strengths.';
    } catch (_) {
      return 'Please introduce yourself and explain your academic background and key technical strengths.';
    }
  });
 const [questionNum, setQuestionNum] = useState(1);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0); // 0.85 | 1.0 | 1.15
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(-1);
  const [activeAvatarVideoUrl, setActiveAvatarVideoUrl] = useState(null);
  const [speechEnvelope, setSpeechEnvelope] = useState({ active: false, openness: 0, word: '' });
 const streamRef = useRef(null);
 const [faceTelemetry, setFaceTelemetry] = useState({
   faceDetected: true,
   blinkRate: 16,
   headPose: 'forward',
   eyeContact: 92,
   stressScore: 22,
   cognitiveLoad: 'Optimal',
   primaryEmotion: 'Calm',
   fearScore: 8,
   facialStressScore: 12,
   hrBpm: 72,
   hrvMs: 48,
   baselineCalibration: { isCalibrated: false, progress: 0, baseline: { hr: 72, hrv: 45 } },
   phoneReadingDetected: false,
   phoneObjectVisible: false,
   phoneAlerts: 0,
   phoneAlertReason: '',
   phoneDistractionScore: 0,
 });
  const BREATH_PHASES = [
    { key: 'inhale', name: 'Inhale', hint: 'Slowly breathe in fresh oxygen & confidence', color: 'var(--btn-sage)' },
    { key: 'hold1', name: 'Hold', hint: 'Pause with calm, steady composure', color: 'var(--accent-terracotta)' },
    { key: 'exhale', name: 'Exhale', hint: 'Slowly release all tension & pressure', color: 'var(--secondary-olive)' },
    { key: 'hold2', name: 'Hold', hint: 'Rest in quiet clarity and stillness', color: 'var(--btn-sage)' }
  ];
  const [breathPhaseIdx, setBreathPhaseIdx] = useState(0);
  const [breathSeconds, setBreathSeconds] = useState(4);
  const [vocalAnalysis, setVocalAnalysis] = useState(null);
  // ── Live Audio Metrics from AudioAnalyser ──────────────────────────────────
  const [audioMetrics, setAudioMetrics] = useState({ volume: 0, wpm: 0, isVoice: false, silenceDuration: 0 });
  // ── Distraction & Cognitive Load (30-second continuous threshold) Tracker ─────────
  const [isCalmModalActive, setIsCalmModalActive] = useState(false);
  const [distractionSeconds, setDistractionSeconds] = useState(0);
  const [calmQuoteIdx, setCalmQuoteIdx] = useState(0);
  const [backendUp, setBackendUp] = useState(false);
  const [responseTimer, setResponseTimer] = useState(0);
  const [thinkingTime, setThinkingTime] = useState(false);
  const [stressIndex, setLocalStressIdx] = useState(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [isTerminated, setIsTerminated] = useState(false);
  const [showViolationModal, setShowViolationModal] = useState(false);
  const [hasNudgedForQ, setHasNudgedForQ] = useState(false);
  const [highStressSeconds, setHighStressSeconds] = useState(0);
  const [isEmpathyNudgeActive, setIsEmpathyNudgeActive] = useState(false);
  const [empathyNudgeText, setEmpathyNudgeText] = useState('');

  // ── HeyGen Interactive Streaming AI Avatar ──────────────────────────────
  const heyGenVideoRef = useRef(null);
  const heyGenServiceRef = useRef(null);
  const [heyGenKey, setHeyGenKey] = useState(() => localStorage.getItem('neuroprep_heygen_key') || '');
  const [heyGenAvatarId, setHeyGenAvatarId] = useState(() => localStorage.getItem('neuroprep_heygen_avatar_id') || 'josh_lite3_20230714');
  const [isHeyGenStreaming, setIsHeyGenStreaming] = useState(false);
  const [isHeyGenConnecting, setIsHeyGenConnecting] = useState(false);

  const connectHeyGen = async () => {
    if (!heyGenKey) return;
    setIsHeyGenConnecting(true);
    try {
      if (!heyGenServiceRef.current) {
        heyGenServiceRef.current = new HeyGenAvatarService({
          apiKey: heyGenKey,
          avatarId: heyGenAvatarId,
          onTalkingStatusChange: (talking) => {
            setAiStatus(talking ? 'speaking' : 'listening');
          },
          onStreamReady: () => {
            setIsHeyGenStreaming(true);
            setIsHeyGenConnecting(false);
          },
          onError: (err) => {
            console.warn('[HeyGen] Stream notice:', err.message);
            setIsHeyGenStreaming(false);
            setIsHeyGenConnecting(false);
          }
        });
      }
      await heyGenServiceRef.current.startSession(heyGenVideoRef.current);
      setIsHeyGenStreaming(true);
    } catch (e) {
      console.warn('[HeyGen] Connect notice:', e.message);
      setIsHeyGenStreaming(false);
    } finally {
      setIsHeyGenConnecting(false);
    }
  };

  const disconnectHeyGen = async () => {
    if (heyGenServiceRef.current) {
      await heyGenServiceRef.current.stopSession();
    }
    setIsHeyGenStreaming(false);
  };

  // Auto-connect HeyGen stream in background when key is provided
  useEffect(() => {
    if (heyGenKey && !isHeyGenStreaming) {
      connectHeyGen();
    }
  }, [heyGenKey]);

  // Live distraction calculation (gaze loss, looking away/down, face loss, phone alerts, tab switches, facial fear/stress spikes)
  const rawDistraction = (
    (!faceTelemetry.faceDetected && elapsedSeconds > 4 ? 60 : 0) +
    (faceTelemetry.eyeContact != null && faceTelemetry.eyeContact < 60 ? Math.round((60 - faceTelemetry.eyeContact) * 1.0) : 0) +
    (faceTelemetry.headPose && ['left', 'right', 'down'].includes(faceTelemetry.headPose) ? 35 : 0) +
    ((faceTelemetry.fearScore || 0) >= 55 ? Math.round((faceTelemetry.fearScore - 45) * 0.6) : 0) +
    ((faceTelemetry.facialStressScore || 0) >= 60 ? Math.round((faceTelemetry.facialStressScore - 50) * 0.5) : 0) +
    (tabSwitchCount > 0 ? Math.min(30, tabSwitchCount * 15) : 0) +
    ((faceTelemetry.phoneAlerts || 0) > 0 ? 40 : 0)
  );
  const liveDistractionScore = Math.min(100, Math.max(0, rawDistraction));

  // Determine current live cognitive load percentage (fused with facial fear & facial stress)
  const effectiveCognitiveLoad = faceTelemetry?.stressScore != null
    ? faceTelemetry.stressScore
    : (faceTelemetry?.cognitiveLoad === 'High' ? 82 : (stressIndex || 0));

  // Calm Anchor trigger: ONLY if fear >= 75% continuously for 5 minutes (300s) OR heavy stammering
  const isHighFearContinuous = (faceTelemetry?.fearScore || 0) >= 75;
  const repeatedStumbles = ((userAnswerText || '').match(/\b([a-zA-Z]{2,})\s+\1\b/gi) || []).length;
  const isHeavyStammering =
    (vocalAnalysis?.stammerCount || 0) >= 3 ||
    (vocalAnalysis?.fillerCount || 0) >= 6 ||
    repeatedStumbles >= 3;

  // Track if fear >= 75% remains strictly continuous for 5 minutes (300s)
  useEffect(() => {
    if (isCalmModalActive) return;

    const fearTimer = setInterval(() => {
      if (isHighFearContinuous) {
        setDistractionSeconds((prev) => {
          const nextVal = prev + 1;
          if (nextVal >= 300) {
            setIsCalmModalActive(true);
            return 0; // Reset counter once triggered
          }
          return nextVal;
        });
      } else {
        // Continuous requirement: reset immediately to 0 if fear drops below 75%
        setDistractionSeconds(0);
      }
    }, 1000);

    return () => clearInterval(fearTimer);
  }, [isHighFearContinuous, isCalmModalActive]);

  // Trigger Calm Anchor on heavy stammering (once per episode)
  const stammerTriggeredRef = useRef(false);
  useEffect(() => {
    if (!isHeavyStammering) {
      stammerTriggeredRef.current = false;
      return;
    }
    if (!isCalmModalActive && !stammerTriggeredRef.current) {
      stammerTriggeredRef.current = true;
      setIsCalmModalActive(true);
    }
  }, [isHeavyStammering, isCalmModalActive]);

  // Handler for closing the modal and resuming interview
  const handleReadyResume = () => {
    setIsCalmModalActive(false);
    setDistractionSeconds(0);
  };

  const CALM_CORNER_QUOTES = [
    "Take a gentle pause. It is completely okay to take a moment and collect your thoughts.",
    "Drop your shoulders, inhale deeply, and speak at your natural, comfortable pace.",
    "One question does not define your worth or talent. Trust your preparation.",
    "Breathe in calm confidence, and release any sudden interview tension.",
    "You have solved challenging problems before; you have everything you need right now."
  ];

  // 4-Phase Box Breathing Timer (4s Inhale, 4s Hold, 4s Exhale, 4s Hold)
  useEffect(() => {
    if (!isCalmModalActive) {
      setBreathPhaseIdx(0);
      setBreathSeconds(4);
      return;
    }
    const timer = setInterval(() => {
      setBreathSeconds((prev) => {
        if (prev <= 1) {
          setBreathPhaseIdx((p) => (p + 1) % 4);
          return 4;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isCalmModalActive]);

  // Relaxing Quote Rotation Timer
  useEffect(() => {
    if (!isCalmModalActive) return;
    const quoteTimer = setInterval(() => {
      setCalmQuoteIdx(prev => (prev + 1) % CALM_CORNER_QUOTES.length);
    }, 8000);
    return () => clearInterval(quoteTimer);
  }, [isCalmModalActive]);

  const EMPATHY_NUDGE_PHRASES = [
    "Take your time with this one, it’s a multi-layered question. I'm really interested to hear your perspective.",
    "Take a comfortable breath; there is no single textbook answer. I'm keen to hear your architectural thought process.",
    "You are doing great on the technical structure. Collect your thoughts, and speak whenever you're ready.",
    "Remember, explaining the trade-offs is what matters most. Feel free to talk through your initial reasoning step by step."
  ];

  // Ref bindings to prevent rapid telemetry updates from resetting timers
  const stressRefs = useRef({});
  stressRefs.current = {
    isElevated: (effectiveCognitiveLoad >= 60) ||
                ((faceTelemetry?.fearScore || 0) >= 45) ||
                ((faceTelemetry?.facialStressScore || 0) >= 50) ||
                (liveDistractionScore >= 60) ||
                Boolean(faceTelemetry?.maskedPanicDetected),
    hasNudged: hasNudgedForQ,
    aiStatus,
    isCalmModalActive
  };

  const hasNudgedRef = useRef(false);

  // Frequent fear/stress popups disabled — Calm Anchor triggers only on 5-min continuous fear or heavy stammering.

  // Strict Tab switch / Window blur proctoring detection with Visual Modal Alert
  useEffect(() => {
    let lastAlertTime = 0;
    const triggerViolation = (reason = 'Tab switch or window defocus detected') => {
      const now = Date.now();
      if (now - lastAlertTime < 800) return;
      lastAlertTime = now;

      setTabSwitchCount((prev) => {
        const nextCount = prev + 1;
        if (nextCount >= 3) {
          setIsTerminated(true);
        }
        setShowViolationModal(true);

        useInterviewStore.getState().addPhoneIncident?.({
          reason: `Proctoring Violation: ${reason} (Violation #${nextCount})`,
          timestamp: new Date().toLocaleTimeString(),
          count: nextCount,
        });

        return nextCount;
      });
    };

    const handleVis = () => {
      if (document.hidden) {
        triggerViolation('Tab switch detected (navigated away)');
      }
    };

    const handleBlur = () => {
      triggerViolation('Window defocused (application blur)');
    };

    document.addEventListener('visibilitychange', handleVis);
    window.addEventListener('blur', handleBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVis);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const speakingQRef = useRef('');
  const speechSeqRef = useRef(0);
  const safetyTimerRef = useRef(null);
  const onFinishSpeakingRef = useRef(null);
  const activeAvatarTextRef = useRef('');

  // Hardware-level acoustic isolation & software mic management
  const toggleMicHardware = useCallback((enabled) => {
    voiceRef.current?.setHardwareAudioEnabled?.(enabled);
  }, []);

  // Force start listening immediately (bypasses TTS audio playback / Natural Barge-In)
  const forceStartListening = useCallback(() => {
    speechSeqRef.current += 1;
    clearTimeout(safetyTimerRef.current);
    setActiveAvatarVideoUrl(null);
    setSpeechEnvelope({ active: false, openness: 0, word: '' });
    try {
      if (isHeyGenStreaming && heyGenServiceRef.current) {
        heyGenServiceRef.current.interrupt();
      }
      voiceRef.current?.stopSpeaking?.();
    } catch (_) {}
    setActiveSentenceIdx(-1);
    setAiStatus('listening');
    setResponseTimer(0);
    toggleMicHardware(true);
    try {
      audioRef.current?.resume();
    } catch (_) {}
    try {
      voiceRef.current?.startListening();
    } catch (_) {}
  }, [isHeyGenStreaming, toggleMicHardware]);

  // Natural Barge-In: Spacebar quick interruption
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (aiStatus === 'speaking' && e.code === 'Space') {
        const tag = document.activeElement?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') {
          e.preventDefault();
          forceStartListening();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [aiStatus, forceStartListening]);

  const pendingSpeechRef = useRef(null);
  const speakQuestionRef = useRef(null);

  // Helper to safely speak question with lip-synced avatar video (or synchronized TTS fallback)
  const speakQuestion = useCallback((text) => {
    if (!text) return;

    const seq = ++speechSeqRef.current;
    clearTimeout(safetyTimerRef.current);
    setActiveAvatarVideoUrl(null);
    setSpeechEnvelope({ active: false, openness: 0, word: '' });
    speakingQRef.current = text;
    activeAvatarTextRef.current = text;

    try {
      voiceRef.current?.stopSpeaking?.();
    } catch (_) {}

    setAiStatus('speaking');
    setThinkingTime(false);
    setSubmitWarning('');
    setUserAnswerText('');
    setInterimText('');
    setHasNudgedForQ(false);
    hasNudgedRef.current = false;
    setHighStressSeconds(0);
    setIsEmpathyNudgeActive(false);
    setActiveSentenceIdx(0);

    toggleMicHardware(false);

    try {
      voiceRef.current?.resetTranscript?.();
      voiceRef.current?.stopListening();
    } catch (_) {}

    // Generous emergency recovery timeout (35s max) so speech is never prematurely cut off
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const safetyTimeoutMs = Math.max(30000, wordCount * 1400);
    safetyTimerRef.current = setTimeout(() => {
      if (speechSeqRef.current !== seq) return;
      setActiveAvatarVideoUrl(null);
      setAiStatus((prev) => {
        if (prev === 'speaking') {
          setActiveSentenceIdx(-1);
          setResponseTimer(0);
          toggleMicHardware(true);
          try { voiceRef.current?.startListening(); } catch (_) {}
          return 'listening';
        }
        return prev;
      });
    }, safetyTimeoutMs);

    const onFinishSpeaking = () => {
      if (speechSeqRef.current !== seq) return;
      clearTimeout(safetyTimerRef.current);
      setActiveAvatarVideoUrl(null);
      setSpeechEnvelope({ active: false, openness: 0, word: '' });
      setActiveSentenceIdx(-1);
      setAiStatus('listening');
      setResponseTimer(0);
      toggleMicHardware(true);
      setTimeout(() => {
        if (speechSeqRef.current !== seq) return;
        try { voiceRef.current?.startListening(); } catch (_) {}
      }, 100);
    };
    onFinishSpeakingRef.current = onFinishSpeaking;

    const sadPersona = SADTALKER_TRACK_PERSONAS[trackId] || SADTALKER_TRACK_PERSONAS.default;

    const startBrowserVoiceFallback = () => {
      if (speechSeqRef.current !== seq) return;
      if (voiceRef.current?.speak) {
        voiceRef.current.speak(text, {
          rate: playbackSpeed,
          gender: sadPersona.body,
          onSentenceChange: (idx) => {
            if (speechSeqRef.current === seq) setActiveSentenceIdx(idx);
          },
          onSpeechActivity: (env) => {
            if (speechSeqRef.current === seq) setSpeechEnvelope(env);
          }
        })
          .then(onFinishSpeaking)
          .catch(onFinishSpeaking);
      } else {
        // VoiceEngine is still mounting — save and speak when initialized
        pendingSpeechRef.current = text;
        // Safety advance only if engine fails to mount within 3.5s
        setTimeout(() => {
          if (speechSeqRef.current === seq && pendingSpeechRef.current === text && !voiceRef.current?.speak) {
            onFinishSpeaking();
          }
        }, 3500);
      }
    };

    if (isHeyGenStreaming && heyGenServiceRef.current) {
      heyGenServiceRef.current.speak(text).then((ok) => {
        if (speechSeqRef.current !== seq) return;
        if (!ok) {
          startBrowserVoiceFallback();
        } else {
          onFinishSpeaking();
        }
      }).catch(() => {
        if (speechSeqRef.current === seq) startBrowserVoiceFallback();
      });
      return;
    }

    // Try lip-synced avatar video first (uses embedded Edge-TTS audio for 100% lip-sync).
    // If cached/fast (<1.5s), play the video unmuted; otherwise start browser TTS immediately
    // while allowing the backend to finish caching the clip for replay.
    const apiBase = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || 'http://localhost:8000';
    let settled = false;

    const avatarPromise = fetch(`${apiBase}/api/avatar/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.trim().slice(0, 450),
        persona_image_url: sadPersona.posterUrl,
        voice_gender: sadPersona.body,
        track_id: trackId,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => (data?.success && data?.video_url
        ? (data.video_url.startsWith('http') ? data.video_url : `${apiBase}${data.video_url}`)
        : null))
      .catch(() => null);

    const fastTimeout = new Promise((resolve) => setTimeout(() => resolve('__TIMEOUT__'), 1500));

    Promise.race([avatarPromise, fastTimeout]).then((result) => {
      if (settled || speechSeqRef.current !== seq) return;
      settled = true;
      if (result && result !== '__TIMEOUT__') {
        setActiveAvatarVideoUrl(result);
      } else {
        startBrowserVoiceFallback();
      }
    });
  }, [playbackSpeed, isHeyGenStreaming, toggleMicHardware, trackId]);
  speakQuestionRef.current = speakQuestion;

  // Render question cleanly without yellow sentence highlighting while speaking
  const renderTeleprompterQuestion = (questionText) => {
    let qStr = questionText;
    if (qStr && typeof qStr === 'object') {
      qStr = qStr.question || qStr.text || qStr.title || qStr.prompt || '';
    }
    if (!qStr || typeof qStr !== 'string' || !qStr.trim()) {
      return 'Please introduce yourself and explain your academic background and key technical strengths.';
    }
    return qStr;
  };

 // WebSocket hook — uses cleanupRef so _cleanupAndEnd can be defined after this hook
 const { sendAnswer, sendTelemetry, endInterview: sendEndWs } = useInterviewSocket({
 sessionId,
 onQuestion: (text, qNum) => {
 if (text === '...') { setAiStatus('thinking'); return; }
 // If the local AIQuestionEngine is actively driving question progression,
 // prevent backend WebSocket echo from repeating the question and wiping candidate speech
 if (aiEngineRef.current && currentQ) {
 return;
 }
 setCurrentQ(text || '');
 if (qNum) setQuestionNum(qNum);
 if (addTranscriptLine) addTranscriptLine({ role: 'ai', text });
 speakQuestion(text);
 },
 onEval: (rubric) => useInterviewStore.getState().setLastRubric?.(rubric),
 onReport: (report) => {
 useInterviewStore.getState().setReport?.(report);
 cleanupRef.current?.();
 },
 onAdaptation: () => {},
 onStressUpdate: (score) => {
 setLocalStressIdx(score || 0);
 setStressIndex?.(score);
 },
 });

  // Master timer & candidate response timer (Paused when Calm Corner Focus Reset is active)
  useEffect(() => {
    if (!tickTimer || isCalmModalActive) return;
    const t = setInterval(tickTimer, 1000);
    return () => clearInterval(t);
  }, [tickTimer, isCalmModalActive]);

  useEffect(() => {
    let rt;
    if (aiStatus === 'listening' && !isCalmModalActive) {
      rt = setInterval(() => setResponseTimer(s => s + 1), 1000);
    }
    return () => clearInterval(rt);
  }, [aiStatus, isCalmModalActive]);

  // Pause voice listening when Calm Corner Focus Reset is active
  useEffect(() => {
    if (isCalmModalActive) {
      try { voiceRef.current?.stopListening(); } catch (_) {}
    } else if (aiStatus === 'listening') {
      try { voiceRef.current?.startListening(); } catch (_) {}
    }
  }, [isCalmModalActive, aiStatus]);

 // Safety auto-recovery: if AI stays in 'thinking' for > 7s, auto-advance with next question
 useEffect(() => {
 let timeout;
 if (aiStatus === 'thinking') {
 timeout = setTimeout(() => {
 console.warn('[InterviewRoom] AI analysis timeout (7s) reached — auto-recovering next question');
 let nextQ = '';
 if (aiEngineRef.current) {
 nextQ = aiEngineRef.current.generateFollowUp(userAnswerText || 'Thank you for that response.');
 } else {
 const engine = new AIQuestionEngine(config || {});
 aiEngineRef.current = engine;
 nextQ = engine.getNextQuestion();
 }
 setQuestionNum(n => n + 1);
 setCurrentQ(nextQ);
 if (addTranscriptLine) addTranscriptLine({ role: 'ai', text: nextQ });
 speakQuestion(nextQ);
 }, 7000);
 }
 return () => clearTimeout(timeout);
 }, [aiStatus, userAnswerText, trackId, addTranscriptLine, speakQuestion, config, questionNum]);

  // Voice Engine setup (initialized cleanly without stream or callback recreation)
  useEffect(() => {
    try {
      const langMap = {
        'English': 'en-US',
        'Hindi': 'hi-IN',
        'Tamil': 'ta-IN',
        'Telugu': 'te-IN',
        'Malayalam': 'ml-IN',
      };
      const chosenLang = langMap[config?.language] || 'en-US';

      const ve = new VoiceEngine({
        lang: chosenLang,
        mediaStream: streamRef.current || sharedStream || stream,
        onTranscript: ({ fullText, finalText, interimText: it }) => {
          const mainText = (fullText || finalText || '').trim();
          if (mainText) {
            setUserAnswerText(mainText);
          }
          setInterimText(it || '');
        },
      });
      voiceRef.current = ve;

      // If an initial question was queued before voice engine mounted, speak it now
      if (pendingSpeechRef.current) {
        const pending = pendingSpeechRef.current;
        pendingSpeechRef.current = null;
        speakQuestionRef.current?.(pending);
      }
    } catch (e) {
      console.warn('[InterviewRoom] VoiceEngine init error:', e);
    }

    return () => {
      try { voiceRef.current?.destroy(); } catch (_) {}
    };
  }, [config?.language]);

  // Pass active media stream dynamically without re-instantiating speech synthesis engine
  useEffect(() => {
    if (stream && voiceRef.current) {
      voiceRef.current.mediaStream = stream;
    }
  }, [stream]);

  // Global user interaction unblocker for browser autoplay audio policy (one-time only)
  useEffect(() => {
    let unlocked = false;
    const handleUserInteraction = () => {
      if (unlocked) return;
      unlocked = true;
      voiceRef.current?.unlockAudio?.();
      if (typeof window !== 'undefined' && window.speechSynthesis?.paused) {
        window.speechSynthesis.resume();
      }
    };
    window.addEventListener('click', handleUserInteraction, { passive: true, once: true });
    window.addEventListener('keydown', handleUserInteraction, { passive: true, once: true });
    return () => {
      window.removeEventListener('click', handleUserInteraction);
      window.removeEventListener('keydown', handleUserInteraction);
    };
  }, []);

  // Skip to next question immediately
  const handleSkipQuestion = useCallback(() => {
    if (aiStatus === 'thinking') return;
    try { voiceRef.current?.stopListening(); } catch (_) {}
    setAiStatus('thinking');
    setTimeout(() => {
      if (!aiEngineRef.current) {
        aiEngineRef.current = new AIQuestionEngine(config || {});
      }
      const nextQ = aiEngineRef.current.getNextQuestion(stressIndex || 0);
      setQuestionNum(n => n + 1);
      setCurrentQ(nextQ);
      if (addTranscriptLine) addTranscriptLine({ role: 'ai', text: nextQ });
      speakQuestion(nextQ);
    }, 600);
    setUserAnswerText('');
    setInterimText('');
    setSubmitWarning('');
  }, [aiStatus, stressIndex, config, addTranscriptLine, speakQuestion]);

  // Handle user answer submission (Voice-first)
  const handleUserAnswer = useCallback((overrideText) => {
    const liveVoice = voiceRef.current?.getTranscript?.() || '';
    const pendingText = [userAnswerText, interimText, liveVoice].filter(Boolean).join(' ').trim();
    const textToSend = (overrideText !== undefined ? overrideText : (userAnswerText || pendingText || '')).trim();

    if (!textToSend || textToSend.split(/\s+/).filter(Boolean).length < 1) {
      setSubmitWarning('Please speak your response clearly into your microphone, type your answer, or click "Next Question" to proceed.');
      return;
    }

 setSubmitWarning('');

 try {
 voiceRef.current?.stopListening();
 } catch (_) {}

 if (addTranscriptLine) addTranscriptLine({ role: 'user', text: textToSend });
 setAiStatus('thinking');

 if (backendUp && sessionId) {
 try {
 sendAnswer(currentQ, textToSend, currentCode);
 } catch (e) {
 console.warn('sendAnswer error:', e);
 }
 }

 setTimeout(() => {
 if (!aiEngineRef.current) {
 aiEngineRef.current = new AIQuestionEngine(config || {});
 }
 const nextQ = aiEngineRef.current.generateFollowUp(textToSend);
 const localEval = aiEngineRef.current.evaluateAnswerQuality(currentQ, textToSend, trackId);
 useInterviewStore.getState().setLastRubric?.(localEval);

 setQuestionNum(n => n + 1);
 setCurrentQ(nextQ);
 if (addTranscriptLine) addTranscriptLine({ role: 'ai', text: nextQ });
 speakQuestion(nextQ);
 }, 800);

 setUserAnswerText('');
 setInterimText('');
 }, [userAnswerText, currentCode, backendUp, sessionId, trackId, currentQ, addTranscriptLine, sendAnswer, speakQuestion, config]);

 // Initializing session and first question strictly ONCE on mount
 const sessionInitializedRef = useRef(false);
 useEffect(() => {
   if (sessionInitializedRef.current) return;
   sessionInitializedRef.current = true;

   if (!aiEngineRef.current) {
     aiEngineRef.current = new AIQuestionEngine(config || {});
   }

   let initialQ = currentQ;
   if (!initialQ) {
     initialQ = aiEngineRef.current.getNextQuestion();
     setCurrentQ(initialQ);
   }

   if (initialQ) {
     if (addTranscriptLine) addTranscriptLine({ role: 'ai', text: initialQ });
     speakQuestion(initialQ);
   }

   // Optional background backend session sync without blocking UI
   startInterviewSession(config || {})
     .then(sess => {
       if (sess && sess.session_id) {
         setSessionId(sess.session_id);
         setBackendUp(true);
       }
     })
     .catch(() => {
       setBackendUp(false);
     });
 }, []);

 useEffect(() => {
 if (sharedStream && sharedStream.active) {
 streamRef.current = sharedStream;
 setStream(sharedStream);
 } else {
 navigator.mediaDevices?.getUserMedia({ video: true, audio: true })
 .then(s => {
 streamRef.current = s;
 setStream(s);
 useInterviewStore.getState().setMediaStream?.(s);
 })
 .catch(err => console.warn('[InterviewRoom] Camera/Mic access denied:', err));
 }
 }, [sharedStream]);

  // Baseline proctor telemetry so Cognitive Load and Proctor are active immediately on room entrance
  useEffect(() => {
    setFaceTelemetry(prev => ({
      faceDetected: true,
      blinkRate: 16,
      headPose: 'forward',
      eyeContact: 92,
      stressScore: 22,
      cognitiveLoad: 'Optimal',
      primaryEmotion: 'Calm',
      fearScore: 8,
      facialStressScore: 12,
      hrBpm: 72,
      hrvMs: 48,
      baselineCalibration: { isCalibrated: false, progress: 0, baseline: { hr: 72, hrv: 45 } },
      phoneReadingDetected: false,
      phoneObjectVisible: false,
      phoneAlerts: 0,
      phoneAlertReason: '',
      phoneDistractionScore: 0,
      ...prev
    }));
  }, []);

  // Audio Analyser fallback if video element event was delayed
  useEffect(() => {
    if (stream && !audioRef.current) {
      try {
        const aa = new AudioAnalyser(stream, { onMetrics: (m) => setAudioMetrics(m) });
        audioRef.current = aa;
      } catch (_) {}
    }
  }, [stream]);

 // Video Ready
 const onVideoReady = useCallback((videoEl) => {
 if (!videoEl || !videoEl.srcObject) return;
 try {
 if (audioRef.current) audioRef.current.destroy();
 const aa = new AudioAnalyser(videoEl.srcObject, { onMetrics: (m) => setAudioMetrics(m) });
 audioRef.current = aa;
 } catch (e) {
 console.warn('AudioAnalyser init error:', e);
 }

 try {
 if (canvasRef.current && !faceRef.current) {
 const fe = new FaceEngine(videoEl, canvasRef.current, {
 onTelemetry: (telem) => {
 setFaceTelemetry(telem);
 if (telem?.phoneReadingDetected || telem?.phoneObjectVisible) {
   useInterviewStore.getState().addPhoneIncident?.({
     reason: telem.phoneAlertReason || 'Phone detected in screen view',
     timestamp: new Date().toLocaleTimeString(),
     count: telem.phoneAlerts || 1,
   });
 }
 if (telem?.stressScore > 0 || telem?.phoneReadingDetected || telem?.phoneObjectVisible) {
   sendTelemetry?.({
     ...telem,
     phone_detected: telem?.phoneReadingDetected || false,
     phone_object_visible: telem?.phoneObjectVisible || false,
     phone_reading_detected: telem?.phoneReadingDetected || false,
     downward_seconds: telem?.downwardSeconds || 0,
     phone_alerts: telem?.phoneAlerts || 0,
     distraction_score: telem?.phoneDistractionScore || 0,
   });
 }
 }
 });
 if (typeof fe.start === 'function') fe.start();
 faceRef.current = fe;
 }
 } catch (e) {
 console.warn('FaceEngine init error:', e);
 }

 try {
 if (!vocalRef.current) {
 const vi = new VocalIntelligenceEngine(videoEl.srcObject, sessionId || 'session_local', {
 onAnalysis: (analysis) => setVocalAnalysis(analysis),
 });
 vi.start();
 vocalRef.current = vi;
 }
 } catch (e) {
 console.warn('VocalIntelligenceEngine init error:', e);
 }
 }, [sessionId, sendTelemetry]);

 // Cleanup & End
 const _cleanupAndEnd = useCallback(() => {
 try { voiceRef.current?.destroy(); } catch (_) {}
 try { audioRef.current?.destroy(); } catch (_) {}
 try { faceRef.current?.stop(); } catch (_) {}
 try { vocalRef.current?.stop(); } catch (_) {}
 endInterview?.();
 }, [endInterview]);

 // Keep cleanupRef in sync so the WS callback (defined earlier) can call it
 useEffect(() => {
 cleanupRef.current = _cleanupAndEnd;
 }, [_cleanupAndEnd]);

 // Build a complete evaluation report with question-by-question scoring when local/offline
 const _buildLocalReportAndFinish = useCallback(() => {
 try {
 // 1. Immediately stop all hardware and media tracks first
 try {
 if (stream) {
 stream.getTracks().forEach((t) => t.stop());
 }
 } catch (_) {}
 try { voiceRef.current?.destroy(); } catch (_) {}
 try { audioRef.current?.destroy(); } catch (_) {}
 try { faceRef.current?.stop(); } catch (_) {}
 try { vocalRef.current?.stop(); } catch (_) {}

 const stateTranscript = useInterviewStore.getState().transcript || [];
 const pairs = [];
 let curQ = '';

 for (const entry of stateTranscript) {
 if (entry.role === 'ai') {
 if (curQ) {
 pairs.push({ q: curQ, a: '(Skipped / No answer provided)' });
 }
 curQ = entry.text;
 } else if (entry.role === 'user' && curQ) {
 pairs.push({ q: curQ, a: entry.text });
 curQ = '';
 }
 }

 // Include the active question and any in-progress response if not already recorded
 const alreadyHasCurrentQ = pairs.some((p) => p.q === currentQ);
 if (!alreadyHasCurrentQ && currentQ) {
 pairs.push({
 q: currentQ,
 a: userAnswerText ? userAnswerText.trim() : '(Session ended on this question)',
 });
 }

 if (pairs.length === 0) {
 pairs.push({
 q: currentQ || 'Introductory evaluation',
 a: '(Session ended early)',
 });
 }

 const questionReviews = pairs.map((pair, idx) => {
 const isUnanswered =
 !pair.a ||
 !pair.a.trim() ||
 pair.a.startsWith('(Session ended') ||
 pair.a.startsWith('(Candidate ended') ||
 pair.a.startsWith('(Interview completed') ||
 pair.a.startsWith('(Skipped');
 let evalRes;
 try {
 evalRes = isUnanswered
 ? {
 overall: 0,
 is_correct: false,
 verdict: 'Unanswered / Ended Early',
 what_was_right: 'Question was presented.',
 what_was_missing: 'No spoken or written response was recorded before ending the interview.',
 feedback: 'Ensure you provide a structured verbal answer for each question.',
 strengths: [],
 improvements: ['Provide a structured verbal answer before moving forward'],
 ideal_answer: aiEngineRef.current?.getBenchmarkModelAnswer?.(pair.q, trackId) || 'Structure the response with key concepts and examples.',
 }
 : (aiEngineRef.current?.evaluateAnswerQuality(pair.q, pair.a, trackId) || {
 overall: 75,
 is_correct: true,
 verdict: 'Evaluated Response',
 what_was_right: 'Direct response provided.',
 what_was_missing: 'Could include more specific domain metrics.',
 feedback: 'Structured answer with good clarity.',
 strengths: ['Direct communication'],
 improvements: ['Include quantifiable metrics'],
 ideal_answer: aiEngineRef.current?.getBenchmarkModelAnswer?.(pair.q, trackId) || 'Structure the response with key concepts and examples.',
 });
 } catch (_) {
 evalRes = { overall: isUnanswered ? 0 : 70, verdict: 'Evaluated', ideal_answer: 'Structure the response with key concepts and examples.' };
 }

 return {
 question_number: idx + 1,
 question: pair.q,
 user_answer: pair.a,
 verdict: evalRes.verdict || (evalRes.overall >= 80 ? 'Correct & Strong' : evalRes.overall >= 55 ? 'Partially Correct' : 'Incorrect / Needs Depth'),
 is_correct: evalRes.is_correct ?? (evalRes.overall >= 75 ? true : evalRes.overall >= 55 ? 'partial' : false),
 score: evalRes.overall ?? 0,
 what_was_right: evalRes.what_was_right || 'Direct communication and relevant details provided.',
 what_was_missing: evalRes.what_was_missing || 'Include measurable impact and key results.',
 ideal_answer: evalRes.ideal_answer || aiEngineRef.current?.getBenchmarkModelAnswer?.(pair.q, trackId) || 'A comprehensive answer structures the situation, specifies individual ownership, and highlights measurable results.',
 key_takeaway: evalRes.feedback || 'Strengthen with quantifiable outcomes and ownership metrics.',
 strengths: evalRes.strengths || ['Clear tone'],
 improvements: evalRes.improvements || ['Quantifiable outcomes'],
 emotion: evalRes.emotion || null,
 };
 });

 let engineReport = {};
 try {
 if (!aiEngineRef.current) {
 aiEngineRef.current = new AIQuestionEngine(config || {});
 }
 engineReport = aiEngineRef.current.evaluateTrackPerformance({
 questionReviews,
 audioMetrics,
 vocalAnalysis,
 faceTelemetry,
 stressIndex,
 config,
 }) || {};
 } catch (err) {
 console.error('[InterviewRoom] evaluateTrackPerformance error:', err);
 }

 const answeredReviews = questionReviews.filter((q) => q.score > 0);
 const rawScore = questionReviews.length > 0
 ? Math.round(questionReviews.reduce((sum, item) => sum + (item.score || 0), 0) / questionReviews.length)
 : 0;

 // Technical Content (70%) comes strictly from evaluated question scores (0 for unanswered/skipped)
 const techContentScore = Math.max(0, Math.min(100, Math.round(rawScore)));
 const eyeScore = faceTelemetry.eyeContact != null ? faceTelemetry.eyeContact : 90;
 const calmScore = Math.max(0, Math.min(100, 100 - (stressIndex || 25)));
 const cognitiveScore = Math.max(0, Math.min(100, Math.round(eyeScore * 0.5 + calmScore * 0.5)));

 const tabPenalty = tabSwitchCount * 10;
 const phonePenalty = (faceTelemetry.phoneAlerts || 0) * 12;
 const gazePenalty = (faceTelemetry.gazeViolations || 0) * 5;
 const totalPenalty = tabPenalty + phonePenalty + gazePenalty;

 const weightedBase = Math.round(techContentScore * 0.70 + cognitiveScore * 0.30);
 const avgScore = rawScore > 0 ? Math.max(0, Math.min(100, weightedBase - totalPenalty)) : 0;

 const simpleNextSteps = [];
 if (techContentScore < 70) {
   simpleNextSteps.push('Brush up on the main concepts for this role and practice explaining each answer with 1 clear example.');
 } else {
   simpleNextSteps.push('Your technical answers were solid—keep practicing harder follow-up questions to stay sharp.');
 }
 if (cognitiveScore < 70) {
   simpleNextSteps.push('Pause for 2 seconds before answering, keep your eyes on the screen, and speak at a steady, relaxed pace.');
 } else {
   simpleNextSteps.push('You stayed calm and focused on camera—keep using that same steady pace in real interviews.');
 }
 if (tabSwitchCount > 0 || (faceTelemetry.phoneAlerts || 0) > 0 || (faceTelemetry.gazeViolations || 0) > 0) {
   simpleNextSteps.push('Avoid switching tabs, looking off-screen, or checking your phone during the interview so your session stays clean.');
 } else {
   simpleNextSteps.push('Great focus during the session—no screen or device distractions were detected.');
 }

  const localReport = {
    ...engineReport,
    overall_score: avgScore,
    technical_content_score: techContentScore,
    cognitive_composure_score: cognitiveScore,
    technical_weight: 70,
    cognitive_weight: 30,
    simple_next_steps: simpleNextSteps,
    question_audit_score: techContentScore,
    rubric_avg_score: techContentScore,
    biometrics_score: cognitiveScore,
    base_score: weightedBase,
    code_score: techContentScore,
    cognitive_penalty: 0,
    tab_switch_penalty: tabPenalty,
    phone_penalty: phonePenalty,
    total_penalties: totalPenalty,
    tabSwitchViolations: tabSwitchCount,
    phoneUseCount: faceTelemetry.phoneAlerts || 0,
    phoneAlertsCount: faceTelemetry.phoneAlerts || 0,
    phoneIncidentLogs: faceTelemetry.phoneIncidentLogs || [],
    distractionScore: faceTelemetry.phoneDistractionScore || ((faceTelemetry.phoneAlerts || 0) * 25),
    integrityVerdict: (faceTelemetry.phoneAlerts || 0) === 0 ? 'CLEAN' : ((faceTelemetry.phoneAlerts || 0) <= 2 ? 'ADVISORY' : 'FLAGGED'),
    gazeViolationsCount: faceTelemetry.gazeViolations || 0,
    gazeIncidentLogs: faceTelemetry.gazeIncidentLogs || [],
    proctoringFlag: (tabSwitchCount > 2 || (faceTelemetry.phoneAlerts || 0) > 0 || (faceTelemetry.gazeViolations || 0) >= 3) ? 'FLAGGED' : 'CLEAN',
    grade: engineReport.grade || (avgScore >= 92 ? 'A+' : avgScore >= 85 ? 'A' : avgScore >= 78 ? 'B+' : avgScore >= 70 ? 'B' : avgScore >= 60 ? 'C' : 'D'),
    hire_recommendation: engineReport.hire_recommendation || (avgScore >= 88 ? 'Strong Yes — High Potential' : avgScore >= 75 ? 'Yes — Ready for Next Round' : avgScore >= 50 ? 'Consider — With Focus on Weak Areas' : 'No — Needs Preparation'),
    skillScores: engineReport.skillScores || {},
    evaluationMatrix: engineReport.evaluationMatrix || [],
    technical_score: techContentScore,
    communication_score: Math.max(0, Math.min(100, (engineReport.communication_score || avgScore) - tabPenalty)),
    grammar_score: engineReport.grammar_score || 85,
    confidence_score: engineReport.confidence_score || Math.min(100, Math.max(20, 100 - (stressIndex || 0) - totalPenalty)),
    stress_score: stressIndex || 30,
    peak_stress: Math.max(stressIndex || 30, 45),
    cognitive_load_label: (stressIndex || 0) < 40 ? 'Optimal Flow' : (stressIndex || 0) < 70 ? 'Moderate Load' : 'High Cognitive Overload',
    eye_contact_score: faceTelemetry.eyeContact || 92,
    eye_gaze_label: (faceTelemetry.eyeContact || 92) >= 75 ? 'Optimal & Confident' : 'Moderate Gaze',
    blink_rate_avg: faceTelemetry.blinkRate || 16,
    head_pose_stability: faceTelemetry.headPose === 'forward' ? 'Stable Forward Focus' : 'Moderate Movement',
    proctor_flags: tabSwitchCount + (faceTelemetry.phoneAlerts || 0) + (faceTelemetry.gazeViolations || 0),
    speaking_speed: audioMetrics.wpm > 0 ? `${audioMetrics.wpm} WPM` : '142 WPM (Optimal)',
    filler_word_count: vocalAnalysis?.fillerCount || 2,
    silence_duration_sec: 1.8,
    hr_bpm: 74,
    hrv_ms: 48,
    strengths: engineReport.strengths || questionReviews.flatMap((q) => q.strengths || []).slice(0, 4),
    weak_areas: [
      ...(engineReport.weak_areas || questionReviews.flatMap((q) => q.improvements || []).slice(0, 3)),
      ...(tabSwitchCount > 0 ? [`Score deducted due to ${tabSwitchCount} tab switch violation(s)`] : []),
      ...(faceTelemetry.phoneAlerts > 0 ? [`Score deducted due to ${faceTelemetry.phoneAlerts} phone distraction alert(s)`] : []),
    ],
    behavioral_observation: `Candidate completed ${answeredReviews.length} of ${questionReviews.length} question(s) before session conclusion. Recorded ${tabSwitchCount} tab switch(es) and ${faceTelemetry.phoneAlerts || 0} phone distraction(s).`,
    executive_summary: engineReport.executive_summary || `Candidate achieved an evaluation score of ${avgScore}/100 across ${config?.trackName || 'the interview'} based on ${answeredReviews.length} completed response(s).`,
    question_reviews: questionReviews,
  };

  useInterviewStore.getState().endInterview(localReport);
} catch (criticalErr) {
  console.error('Error during _buildLocalReportAndFinish:', criticalErr);
  useInterviewStore.getState().endInterview({
    overall_score: 0,
    grade: 'D',
    hire_recommendation: 'No — Needs Preparation',
    technical_score: 0,
    technical_content_score: 0,
    communication_score: 0,
    question_reviews: [{ question: currentQ || 'General Evaluation', score: 0, verdict: 'Unanswered / Not Evaluated' }],
  });
}
}, [trackId, currentQ, userAnswerText, stressIndex, faceTelemetry, audioMetrics, vocalAnalysis, config, stream]);

// Handle End Interview — instant transition
const handleEndInterview = useCallback(() => {
try {
  if (backendUp && sessionId) {
    sendEndWs?.();
  }
} catch (_) {}
_buildLocalReportAndFinish();
}, [backendUp, sessionId, sendEndWs, _buildLocalReportAndFinish]);

const handleExit = () => {
try { voiceRef.current?.destroy(); } catch (_) {}
try { audioRef.current?.destroy(); } catch (_) {}
try { faceRef.current?.stop(); } catch (_) {}
try { vocalRef.current?.stop(); } catch (_) {}
exitInterview?.();
};

const toggleMic = () => {
if (stream) {
  stream.getAudioTracks().forEach(t => { t.enabled = !micEnabled; });
  setMicEnabled(!micEnabled);
}
};

const toggleCam = () => {
if (stream) {
  stream.getVideoTracks().forEach(t => { t.enabled = !camEnabled; });
  setCamEnabled(!camEnabled);
}
};

const replayQuestion = () => {
  if (currentQ) {
    speakingQRef.current = '';
    speakQuestion(currentQ);
  }
};

// Stepper active index (0 to stages.length - 1)
const activeStageIdx = Math.min(Math.max(0, questionNum - 1), (stages?.length || 1) - 1);

const formatTimer = (s) => {
const total = Number(s) || 0;
const mins = Math.floor(total / 60);
const secs = total % 60;
return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

return (
<div style={{
  display: 'flex', flexDirection: 'column', height: 'calc(100vh - 108px)', minHeight: '520px',
  background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.92) 100%)', fontFamily: 'var(--font-body)', overflow: 'hidden',
}}>

  {/* ── 1. TOP HEADER: Stepper & Controls ─────────────────────────────── */}
  <div style={{
    background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.92) 100%)', borderBottom: `1px solid ${BORDER}`,
    padding: '12px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    flexShrink: 0, height: '64px', backdropFilter: 'blur(20px)'
  }}>
    {/* Left: Track title */}
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
      <span style={{
        fontSize: '11px', fontWeight: 800, padding: '4px 10px', borderRadius: '6px',
        backgroundColor: 'var(--btn-sage)', color: '#F7F3EE', textTransform: 'uppercase', letterSpacing: '0.6px',
        fontFamily: 'var(--font-body)'
      }}>
        {String(trackId || 'interview').replace(/_/g, ' ')}
      </span>
      <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
        {persona?.name || 'AI'} ({persona?.title || 'Interviewer'})
      </span>
    </div>

    {/* Center: Stage Stepper */}
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      {(stages || []).map((stg, i) => {
        const isDone = i < activeStageIdx;
        const isActive = i === activeStageIdx;
        return (
          <React.Fragment key={stg || i}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <div style={{
                width: '8px', height: '8px', borderRadius: '50%',
                backgroundColor: isActive ? 'var(--btn-sage)' : isDone ? 'var(--btn-sage)' : BORDER,
                border: isActive ? `2px solid var(--btn-sage)` : 'none',
              }} />
              <span style={{
                fontSize: '11px', fontWeight: isActive ? 700 : 500,
                color: isActive ? 'var(--main-heading)' : isDone ? 'var(--main-heading)' : 'var(--text-muted)',
                fontFamily: 'var(--font-body)'
              }}>
                {stg}
              </span>
            </div>
            {i < stages.length - 1 && (
              <div style={{ width: '16px', height: '1px', backgroundColor: BORDER, margin: '0 2px' }} />
            )}
          </React.Fragment>
        );
      })}
    </div>

    {/* Right: Master Timer & Exit */}
    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
      <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-code)' }}>
        {formatTimer(elapsedSeconds)}
      </span>
      <button onClick={handleExit} className="btn-secondary-spec" style={{ padding: '6px 14px', fontSize: '12px', borderRadius: '6px' }}>
        Exit
      </button>
      <button onClick={handleEndInterview} className="btn-primary-spec" style={{ padding: '6px 16px', fontSize: '12px', borderRadius: '6px' }}>
        End
      </button>
    </div>
  </div>

  {/* ── 2. MAIN BODY (Left 62%: Full Video Meeting Stage | Right 38%: Question & Transcript) ── */}
  <div style={{ flex: 1, overflow: 'hidden', display: 'grid', gridTemplateColumns: 'minmax(0, 62%) minmax(340px, 38%)', backgroundColor: BG }}>

    {/* ── LEFT PANEL (LARGER): FULL-VIEW INTERVIEWER VIDEO + SMALL INTERVIEWEE CORNER ── */}
    <div style={{
      margin: '18px 8px 18px 22px',
      borderRadius: '18px',
      background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.98) 0%, rgba(246, 240, 234, 0.94) 100%)',
      border: `1.5px solid ${BORDER}`,
      boxShadow: 'var(--shadow-3d-card)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      position: 'relative',
    }}>
      {/* Meeting Top Bar */}
      <div style={{
        padding: '10px 18px',
        backgroundColor: '#FCF9F6',
        borderBottom: `1px solid ${BORDER}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
            {persona?.name || 'AI Interviewer'} — {persona?.title || 'Technical Interviewer'}
          </span>
        </div>
        <span style={{
          fontSize: '11px',
          fontWeight: 700,
          padding: '4px 10px',
          borderRadius: '999px',
          backgroundColor: aiStatus === 'speaking' ? '#EAECE8' : '#F5EBE6',
          color: aiStatus === 'speaking' ? 'var(--btn-sage)' : 'var(--main-heading)',
          border: `1px solid ${BORDER}`,
        }}>
          {aiStatus === 'speaking' ? 'Speaking' : aiStatus === 'listening' ? 'Listening' : aiStatus === 'thinking' ? 'Thinking' : 'Connecting'}
        </span>
      </div>

      {/* Main Zoom Speaker Stage */}
      <div style={{ flex: 1, position: 'relative', padding: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0, backgroundColor: '#F5F0EB' }}>
        {/* Primary Speaker Tile: Realistic Human Interviewer */}
        <div style={{
          width: '100%',
          height: '100%',
          borderRadius: '14px',
          overflow: 'hidden',
          position: 'relative',
          backgroundColor: '#EAECE8',
          border: `2px solid ${aiStatus === 'speaking' ? 'var(--btn-sage)' : BORDER}`,
          boxShadow: aiStatus === 'speaking' ? '0 0 0 3px rgba(82, 98, 87, 0.18)' : '0 2px 10px rgba(0, 0, 0, 0.05)',
          transition: 'border-color 0.25s ease, box-shadow 0.25s ease',
        }}>
          <SadTalkerRealHumanAvatar
            aiStatus={aiStatus}
            isEmpathyActive={isEmpathyNudgeActive}
            spokenText={speakingQRef.current || currentQ}
            trackId={trackId}
            videoUrlOverride={activeAvatarVideoUrl}
            disableAutoFetch={true}
            playbackSpeed={playbackSpeed}
            speechEnvelope={speechEnvelope}
            onVideoSpeechEnd={() => {
              setActiveAvatarVideoUrl(null);
              onFinishSpeakingRef.current?.();
            }}
            onVideoSpeechError={() => {
              setActiveAvatarVideoUrl(null);
              const fallbackText = activeAvatarTextRef.current || currentQ;
              const sadPersona = SADTALKER_TRACK_PERSONAS[trackId] || SADTALKER_TRACK_PERSONAS.default;
              if (fallbackText && voiceRef.current?.speak) {
                voiceRef.current.speak(fallbackText, {
                  rate: playbackSpeed,
                  gender: sadPersona.body,
                  onSentenceChange: (idx) => setActiveSentenceIdx(idx),
                  onSpeechActivity: (env) => setSpeechEnvelope(env)
                })
                  .then(() => onFinishSpeakingRef.current?.())
                  .catch(() => onFinishSpeakingRef.current?.());
              } else {
                onFinishSpeakingRef.current?.();
              }
            }}
            width="100%"
            height="100%"
          />

          {/* Interviewer Name Tag (Bottom-Left) */}
          <div style={{
            position: 'absolute',
            bottom: '12px',
            left: '12px',
            zIndex: 10,
            backgroundColor: 'rgba(254, 252, 250, 0.92)',
            backdropFilter: 'blur(6px)',
            color: 'var(--main-heading)',
            padding: '5px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 700,
            border: `1px solid ${BORDER}`,
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
          }}>
            {persona?.name || 'AI Interviewer'}
          </div>
        </div>

        {/* Small Interviewee Self-View Tile (Bottom-Right Corner) */}
        <div style={{
          position: 'absolute',
          bottom: '24px',
          right: '24px',
          width: '185px',
          height: '126px',
          borderRadius: '12px',
          overflow: 'hidden',
          backgroundColor: '#EAECE8',
          border: `2px solid ${BORDER}`,
          boxShadow: '0 8px 24px rgba(45, 58, 48, 0.18)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 15,
        }}>
          {camEnabled ? (
            <VideoFeed stream={stream} muted onVideoReady={onVideoReady} style={{
              width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', display: 'block',
            }} />
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <p style={{ fontSize: '12px', margin: 0, fontWeight: 700 }}>Camera Off</p>
            </div>
          )}

          {/* Hidden FaceMesh Canvas */}
          <canvas ref={canvasRef} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none', transform: 'scaleX(-1)' }} />

          {/* Self Name Tag + Mute Badge */}
          <div style={{
            position: 'absolute',
            bottom: '6px',
            left: '6px',
            backgroundColor: 'rgba(254, 252, 250, 0.92)',
            color: 'var(--main-heading)',
            border: `1px solid ${BORDER}`,
            padding: '2px 8px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 700,
          }}>
            {micEnabled ? 'You' : 'You (Muted)'}
          </div>
        </div>
      </div>

      {/* Bottom Meeting Control Bar */}
      <div style={{
        padding: '12px 18px',
        backgroundColor: '#FCF9F6',
        borderTop: `1px solid ${BORDER}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        flexShrink: 0,
      }}>
        <button
          type="button"
          onClick={toggleMic}
          className="btn-secondary-spec"
          style={{
            padding: '8px 20px',
            borderRadius: '10px',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: 'pointer',
            backgroundColor: micEnabled ? '#EAECE8' : '#F5EBE6',
            color: micEnabled ? 'var(--main-heading)' : 'var(--accent-terracotta)',
            border: `1.5px solid ${micEnabled ? BORDER : 'var(--accent-terracotta)'}`,
          }}
        >
          {micEnabled ? 'Mute' : 'Unmute'}
        </button>

        <button
          type="button"
          onClick={toggleCam}
          className="btn-secondary-spec"
          style={{
            padding: '8px 20px',
            borderRadius: '10px',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: 'pointer',
            backgroundColor: camEnabled ? '#EAECE8' : '#F5EBE6',
            color: camEnabled ? 'var(--main-heading)' : 'var(--accent-terracotta)',
            border: `1.5px solid ${camEnabled ? BORDER : 'var(--accent-terracotta)'}`,
          }}
        >
          Camera
        </button>

        <button
          type="button"
          onClick={handleEndInterview}
          className="btn-primary-spec"
          style={{
            padding: '8px 22px',
            borderRadius: '10px',
            fontSize: '12.5px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          End
        </button>
      </div>
    </div>

    {/* ── RIGHT PANEL (SMALLER): QUESTION ASKED + CANDIDATE TRANSCRIPT ── */}
    <div style={{ overflowY: 'auto', padding: '18px 22px 18px 10px', display: 'flex', flexDirection: 'column', gap: '14px', backgroundColor: BG }}>

      {/* ── QUESTION CARD ── */}
      <div style={{
        background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.98) 0%, rgba(246, 240, 234, 0.94) 100%)',
        border: `1.5px solid ${BORDER}`,
        borderRadius: '16px',
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        boxShadow: 'var(--shadow-3d-card)',
        position: 'relative',
        overflow: 'visible',
        flexShrink: 0,
        width: '100%',
        boxSizing: 'border-box'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{
              fontSize: '11.5px', fontWeight: 800, color: '#374151',
              textTransform: 'uppercase', letterSpacing: '0.8px', fontFamily: 'var(--font-body)',
              backgroundColor: '#F3F4F6', padding: '4px 9px', borderRadius: '7px',
              border: '1px solid #E5E7EB'
            }}>
              QUESTION {String(questionNum || 1).padStart(2, '0')}
            </span>
            <span style={{
              fontSize: '11px', fontWeight: 700,
              backgroundColor: '#EFF6FF', color: '#1D4ED8', padding: '4px 9px', borderRadius: '7px',
              border: '1px solid #DBEAFE', textTransform: 'uppercase'
            }}>
              {trackId || 'INTERVIEW'}
            </span>
            {aiStatus === 'speaking' ? (
              <span style={{ fontSize: '11px', color: 'var(--btn-sage)', fontWeight: 700 }}>
                Speaking
              </span>
            ) : aiStatus === 'listening' ? (
              <span style={{ fontSize: '11px', color: '#166534', fontWeight: 700 }}>
                Listening
              </span>
            ) : null}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={replayQuestion}
              className="btn-secondary-spec"
              style={{
                padding: '5px 12px', fontSize: '11.5px', fontWeight: 700,
                borderRadius: '8px', cursor: 'pointer'
              }}
              title="Hear the AI interviewer speak this question aloud"
            >
              Replay
            </button>

            <button
              type="button"
              onClick={handleSkipQuestion}
              className="btn-secondary-spec"
              style={{
                padding: '5px 12px', fontSize: '11.5px', fontWeight: 700,
                borderRadius: '8px', cursor: 'pointer'
              }}
              title="Skip or proceed to the next interview question"
            >
              Next
            </button>
          </div>
        </div>

        {/* Full Question Text (No yellow highlight) */}
        <div style={{
          fontSize: '1.08rem',
          fontWeight: 700,
          color: '#111827',
          margin: '2px 0 0 0',
          lineHeight: 1.55,
          fontFamily: 'var(--font-heading)',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          overflowWrap: 'break-word',
          minHeight: '40px'
        }}>
          {renderTeleprompterQuestion(currentQ || 'Please introduce yourself and explain your academic background and key technical strengths.')}
        </div>

        {/* Speed Selector */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingTop: '2px' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center',
            backgroundColor: '#FCF9F6', borderRadius: '8px',
            border: `1px solid ${BORDER}`, padding: '2px 4px', gap: '2px'
          }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', paddingLeft: '4px', paddingRight: '2px' }}>
              Speed:
            </span>
            {[0.85, 1.0, 1.15].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setPlaybackSpeed(spd)}
                style={{
                  background: playbackSpeed === spd ? 'var(--btn-sage)' : 'none',
                  color: playbackSpeed === spd ? '#FFFFFF' : 'var(--text-muted)',
                  border: 'none', borderRadius: '6px', padding: '3px 7px',
                  fontSize: '11px', fontWeight: 700, cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {spd}x
              </button>
            ))}
          </div>

          {aiStatus === 'speaking' && (
            <button
              onClick={forceStartListening}
              className="btn-secondary-spec"
              style={{
                padding: '5px 12px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                borderRadius: '8px', backgroundColor: '#F5EBE6', border: '1.5px solid #9A6854', color: '#9A6854'
              }}
              title="Press Space or click to interrupt interviewer immediately"
            >
              Speak
            </button>
          )}
        </div>
      </div>

      {/* ── CANDIDATE TRANSCRIPT & ANSWER INPUT (RIGHT PANEL) ── */}
      <div style={{
        background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.92) 100%)',
        border: `1px solid ${BORDER}`,
        borderRadius: '16px',
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        boxShadow: 'var(--shadow-3d-card)',
        flex: 1,
        minHeight: '220px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            Your Answer Transcript
          </span>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => setIsCalmModalActive(true)}
              className="btn-secondary-spec"
              style={{
                padding: '5px 10px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                borderRadius: '8px'
              }}
              title="Take a calm breathing reset"
            >
              Reset
            </button>

            {userAnswerText && (
              <button
                onClick={() => {
                  setUserAnswerText('');
                  setInterimText('');
                  voiceRef.current?.resetTranscript?.();
                }}
                className="btn-secondary-spec"
                style={{
                  padding: '5px 10px', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer',
                  borderRadius: '6px',
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Editable Live Speech Transcript Box */}
        <textarea
          value={userAnswerText ? (interimText && !userAnswerText.endsWith(interimText) ? `${userAnswerText} ${interimText}` : userAnswerText) : (interimText || '')}
          onChange={(e) => {
            setUserAnswerText(e.target.value);
            setInterimText('');
          }}
          placeholder={aiStatus === 'listening' ? "Speak into your microphone... your words will appear here in real time. You can also edit or type directly." : "Waiting for next question..."}
          rows={6}
          style={{
            width: '100%', flex: 1, minHeight: '130px', boxSizing: 'border-box', padding: '12px 14px', borderRadius: '10px',
            border: `1px solid ${submitWarning ? '#34343A' : BORDER}`, fontSize: '13.5px', lineHeight: 1.55,
            color: 'var(--main-heading)', backgroundColor: '#FCF9F6', fontFamily: 'var(--font-body)',
            resize: 'vertical', outline: 'none',
          }}
        />
        {submitWarning && (
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent-terracotta)', fontFamily: 'var(--font-body)' }}>
            {submitWarning}
          </div>
        )}

        {/* Action Row */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {aiStatus === 'speaking' ? (
            <button
              onClick={forceStartListening}
              className="btn-secondary-spec"
              style={{
                padding: '7px 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                borderRadius: '8px', border: '1px solid var(--btn-sage)', color: 'var(--btn-sage)', backgroundColor: '#EAECE8'
              }}
            >
              Answer
            </button>
          ) : (
            <button
              onClick={() => {
                try { audioRef.current?.resume(); } catch (_) {}
                try { voiceRef.current?.startListening(); } catch (_) {}
              }}
              className="btn-secondary-spec"
              style={{
                padding: '7px 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                borderRadius: '8px'
              }}
              title="Restart speech recognition"
            >
              Listen
            </button>
          )}

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              onClick={handleSkipQuestion}
              disabled={aiStatus === 'thinking'}
              className="btn-secondary-spec"
              style={{
                padding: '7px 14px', fontSize: '12px', fontWeight: 700, cursor: aiStatus === 'thinking' ? 'not-allowed' : 'pointer',
                borderRadius: '8px'
              }}
            >
              Next
            </button>
            <button
              onClick={() => handleUserAnswer()}
              disabled={aiStatus === 'thinking'}
              className="btn-primary-spec"
              style={{
                padding: '7px 18px', fontSize: '12.5px', fontWeight: 700, cursor: aiStatus === 'thinking' ? 'not-allowed' : 'pointer',
                borderRadius: '8px', opacity: aiStatus === 'thinking' ? 0.6 : 1
              }}
            >
              {aiStatus === 'thinking' ? 'Saving' : 'Submit'}
            </button>
          </div>
        </div>
      </div>

      {/* Optional Monaco Code Editor if coding track ever lands here */}
      {isCoding && (
        <div style={{ border: `1px solid ${BORDER}`, borderRadius: '12px', overflow: 'hidden', minHeight: '260px', background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.92) 100%)' }}>
          <MonacoEditorPanel
            language={config?.codingLang || 'javascript'}
            onCodeChange={(code) => setCurrentCode(code)}
          />
        </div>
      )}
    </div>

    </div>

    {/* ── Strict Tab Switch / Window Blur Proctoring Modal ── */}
    {showViolationModal && (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '20px',
      }}>
        <div style={{
          background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.92) 100%)',
          borderRadius: '12px',
          maxWidth: '500px',
          width: '100%',
          padding: '28px 30px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.3)',
          border: '1px solid #D8D2CE',
          textAlign: 'center',
        }}>
          {/* Header Badge */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            backgroundColor: isTerminated ? '#FEF2F2' : '#FFFBEB',
            border: `2px solid ${isTerminated ? '#FECDD3' : '#FDE68A'}`,
            fontSize: '14px',
            fontWeight: 800,
            color: isTerminated ? '#991B1B' : '#92400E',
            marginBottom: '16px',
          }}>
            {isTerminated ? 'STOP' : 'WARN'}
          </div>

          <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#34343A', margin: '0 0 8px 0' }}>
            {isTerminated ? 'Assessment Terminated: Tab Violations Exceeded' : 'Security Warning: Tab Switch Detected'}
          </h3>

          <div style={{
            display: 'inline-block',
            padding: '4px 12px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 700,
            backgroundColor: isTerminated ? '#DC2626' : '#D97706',
            color: '#FFFFFF',
            marginBottom: '16px',
          }}>
            Violation {Math.min(tabSwitchCount, 3)} of 3
          </div>

          <p style={{ fontSize: '13.5px', color: '#66666B', lineHeight: 1.55, margin: '0 0 18px 0' }}>
            {isTerminated
              ? 'You have exceeded the maximum allowed tab switch and defocus violations. Your session has been automatically flagged and locked per examination security guidelines.'
              : 'Tab switching, window defocusing, and navigating away from the active interview window are strictly prohibited. All window state transitions are recorded in your security audit trail.'}
          </p>

          {!isTerminated && (
            <div style={{
              padding: '12px 14px',
              borderRadius: '8px',
              backgroundColor: '#FCF9F6',
              border: '1px solid #D8D2CE',
              fontSize: '12.5px',
              color: '#89878A',
              marginBottom: '22px',
              textAlign: 'left',
            }}>
              <strong style={{ color: '#34343A' }}>Policy Reminder:</strong> Reaching 3 violations will immediately auto-submit and disqualify your examination. You currently have <strong>{3 - tabSwitchCount}</strong> warning(s) remaining.
            </div>
          )}

          <div>
            {isTerminated ? (
              <button
                onClick={_cleanupAndEnd}
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#66666B',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                View Disqualification Report
              </button>
            ) : (
              <button
                onClick={() => setShowViolationModal(false)}
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#66666B',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                I Understand & Return to Assessment
              </button>
            )}
          </div>
        </div>
      </div>
    )}

    {/* ── 4. TIERED CALM BUBBLE & COGNITIVE ACTION SYSTEM ── */}
    {isCalmModalActive ? (
      /* ── TIER 2: MACRO-RESET PAUSE (Shame-Free Cognitive Defusion & Box Breathing) ── */
      <div className="calm-anchor-modal-overlay">
        <div className="calm-anchor-modal-card">
          {/* Header Row */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span className="calm-pill-terracotta">
                Tactical Pause • Cognitive Reset
              </span>
              <span className="calm-pill-sage">
                Stress Load: {effectiveCognitiveLoad}%
              </span>
            </div>

            {/* Close / Resume Button */}
            <button
              onClick={handleReadyResume}
              className="btn-secondary-spec"
              style={{
                width: '34px',
                height: '34px',
                padding: 0,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px',
                fontWeight: 800,
                flexShrink: 0
              }}
              title="Resume Interview"
            >
              Close
            </button>
          </div>

          {/* Shame-Free Cognitive Defusion Notification */}
          <div className="calm-sub-card" style={{ display: 'flex', flexDirection: 'column', gap: '3px', padding: '8px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--btn-sage)', display: 'inline-block', flexShrink: 0 }} />
              Let's take a tactical pause. The interviewer is organizing feedback.
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--body-text)', lineHeight: 1.4, fontWeight: 500 }}>
              Remember: A challenging question is just <em>one data point</em>. Take a brief oxygen reset to structure your thoughts clearly.
            </div>
          </div>

          {/* ── 3D Dashboard Fluid Box Breathing Visualizer ── */}
          <div className="calm-sub-card" style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            padding: '10px 14px',
            position: 'relative'
          }}>
            {/* Header: Title */}
            <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
                Box Breathing Rhythm
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--body-text)', fontFamily: 'var(--font-body)' }}>
                • 4-4-4-4 Technique
              </span>
            </div>

            {/* Main Interactive Breathing Orb Visualizer (Simple Light Theme) */}
            <div style={{
              position: 'relative',
              width: '100%',
              height: '116px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '2px 0'
            }}>
              {/* Soft Subtle Outer Halo Ring */}
              <div style={{
                position: 'absolute',
                width: '110px',
                height: '110px',
                borderRadius: '50%',
                border: `1.5px solid ${breathPhaseIdx === 1 ? 'rgba(154, 104, 84, 0.28)' : 'rgba(82, 98, 87, 0.22)'}`,
                backgroundColor: breathPhaseIdx === 1 ? 'rgba(154, 104, 84, 0.04)' : 'rgba(82, 98, 87, 0.04)',
                transform: breathPhaseIdx === 0 || breathPhaseIdx === 1 ? 'scale(1.18)' : 'scale(0.88)',
                opacity: breathPhaseIdx === 0 || breathPhaseIdx === 1 ? 1 : 0.4,
                transition: 'transform 3.8s cubic-bezier(0.4, 0, 0.2, 1), opacity 3.8s ease, border-color 1s ease'
              }} />

              {/* Clean Light-Themed Central Breathing Circle */}
              <div style={{
                width: '82px',
                height: '82px',
                borderRadius: '50%',
                background: breathPhaseIdx === 1 
                  ? 'linear-gradient(135deg, #FCF8F5 0%, #F5EAE4 100%)' 
                  : 'linear-gradient(135deg, #FAF8F5 0%, #EAEFE8 100%)',
                border: `2px solid ${breathPhaseIdx === 1 ? 'var(--accent-terracotta)' : 'var(--btn-sage)'}`,
                boxShadow: breathPhaseIdx === 1
                  ? '0 4px 16px rgba(154, 104, 84, 0.16), inset 0 1px 2px rgba(255, 255, 255, 0.9)'
                  : '0 4px 16px rgba(82, 98, 87, 0.14), inset 0 1px 2px rgba(255, 255, 255, 0.9)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                transform: breathPhaseIdx === 0 || breathPhaseIdx === 1 ? 'scale(1.10)' : 'scale(0.92)',
                transition: 'transform 3.8s cubic-bezier(0.4, 0, 0.2, 1), border-color 1s ease, background 1s ease, box-shadow 1s ease',
                cursor: 'default',
                userSelect: 'none'
              }}>
                <span style={{
                  fontSize: '1.05rem',
                  fontWeight: 800,
                  color: 'var(--main-heading)',
                  fontFamily: 'var(--font-heading)',
                  lineHeight: 1.1
                }}>
                  {BREATH_PHASES[breathPhaseIdx].name}
                </span>
                <span style={{
                  fontSize: '0.90rem',
                  fontWeight: 700,
                  color: breathPhaseIdx === 1 ? 'var(--accent-terracotta)' : 'var(--btn-sage)',
                  fontFamily: 'var(--font-body)',
                  marginTop: '1px'
                }}>
                  {breathSeconds}s
                </span>
              </div>
            </div>

            {/* Dynamic Soothing Guidance Hint */}
            <div style={{
              textAlign: 'center',
              fontSize: '0.78rem',
              fontWeight: 600,
              color: 'var(--main-heading)',
              fontFamily: 'var(--font-body)',
              minHeight: '18px'
            }}>
              {BREATH_PHASES[breathPhaseIdx].hint}
            </div>

          </div>

          {/* Soothing Reappraisal Quote */}
          <div className="calm-quote-card" style={{ padding: '6px 12px' }}>
            <p style={{
              margin: 0,
              fontSize: '0.84rem',
              fontWeight: 600,
              color: 'var(--main-heading)',
              fontStyle: 'italic',
              lineHeight: 1.4,
              fontFamily: 'var(--font-heading)'
            }}>
              "{CALM_CORNER_QUOTES[calmQuoteIdx]}"
            </p>
          </div>

          {/* ── Friendly Ready & Resume Trigger ── */}
          <div className="calm-sub-card" style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            padding: '8px 12px',
            textAlign: 'center',
            background: 'linear-gradient(145deg, rgba(254, 252, 250, 0.95) 0%, rgba(245, 240, 235, 0.95) 100%)',
            border: '1px solid rgba(82, 98, 87, 0.25)',
            boxShadow: '0 4px 14px rgba(82, 98, 87, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.9)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--btn-sage)', letterSpacing: '0.3px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                Feeling Refreshed? • Tap to Continue
              </span>
            </div>
            <button
              onClick={handleReadyResume}
              className="btn-primary-spec"
              style={{
                width: '100%',
                padding: '11px 16px',
                fontSize: '0.88rem',
                fontWeight: 700,
                color: '#FFFFFF',
                borderRadius: '10px',
                justifyContent: 'center',
                lineHeight: 1.3,
                background: 'linear-gradient(135deg, #526257 0%, #415046 100%)',
                boxShadow: 'var(--shadow-3d-btn)',
                display: 'flex',
                alignItems: 'center'
              }}
              title="Click when you are ready to resume the interview"
            >
              <span style={{ color: '#FFFFFF' }}>"I'm feeling calm and ready! Let's tackle the next question."</span>
            </button>
            <span style={{ fontSize: '0.70rem', color: 'var(--body-text)', lineHeight: 1.3 }}>
              Take your time. Whenever you feel centered, tap above to smoothly resume.
            </span>
          </div>
        </div>
      </div>
    ) : (
      /* ── TIER 1: LIGHT THEME 3D CALM ANCHOR DOCK ── */
      <div 
        className="calm-anchor-dock"
        onClick={() => setIsCalmModalActive(true)}
        title="Click to take a tactical pause"
      >
        {/* 3D Sage Green Concentric Mini Breathing Circle */}
        <div style={{
          position: 'relative',
          width: '28px',
          height: '28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}>
          <div style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '2px solid rgba(82, 98, 87, 0.55)',
            animation: 'sageLight3dRingExpand 8s infinite ease-in-out'
          }} />
          <div style={{
            width: '15px',
            height: '15px',
            borderRadius: '50%',
            backgroundColor: 'var(--btn-sage)',
            boxShadow: '0 0 8px rgba(82, 98, 87, 0.6), inset 0 1px 1px rgba(255, 255, 255, 0.8)',
            animation: 'sageLight3dCorePulse 8s infinite ease-in-out'
          }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)', whiteSpace: 'nowrap' }}>
              Calm Anchor
            </span>
            <span className="calm-pill-sage" style={{ fontSize: '0.66rem', padding: '1px 7px', fontWeight: 800 }}>
              {BREATH_PHASES[breathPhaseIdx].name} ({breathSeconds}s)
            </span>
          </div>
          <span style={{
            fontSize: '0.70rem',
            color: 'var(--body-text)',
            fontWeight: 600,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontFamily: 'var(--font-body)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px'
          }}>
            <span style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: effectiveCognitiveLoad >= 50 ? 'var(--accent-terracotta)' : 'var(--btn-sage)',
              display: 'inline-block',
              flexShrink: 0
            }} />
            {effectiveCognitiveLoad >= 50 ? `Elevated Load (${effectiveCognitiveLoad}%) • Click Reset` : 'Attentional Anchor Active'}
          </span>
        </div>
      </div>
    )}

  </div>
  );
}
