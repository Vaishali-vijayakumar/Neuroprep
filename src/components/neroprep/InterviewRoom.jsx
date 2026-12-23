import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Mic, MicOff, Video, VideoOff, Volume2, RotateCcw, Captions,
  Pause, Play, CheckCircle2, HelpCircle, AlertTriangle, Clock,
  Sparkles, RefreshCw, ChevronLeft, ShieldAlert, X
} from 'lucide-react';
import useInterviewStore from '../../store/interviewStore';
import VideoFeed from './VideoFeed';
import MonacoEditorPanel from './MonacoEditorPanel';
import CircularVoiceVisualizer from './CircularVoiceVisualizer';
import CalmAnchorFloating from './CalmAnchorFloating';
import MotivationRelaxPanel from './MotivationRelaxPanel';

import { VoiceEngine } from './engines/VoiceEngine';
import { AudioAnalyser } from './engines/AudioAnalyser';
import { FaceEngine } from './engines/FaceEngine';
import { VocalIntelligenceEngine } from './engines/VocalIntelligenceEngine';
import { AIQuestionEngine } from './engines/AIQuestionEngine';
import { useInterviewSocket, startInterviewSession } from './useInterviewSocket';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// ── Design tokens (Warm Ivory / Dark Forest Green / Muted Sage) ───────────────
const BORDER = 'var(--border-color, #D8D2CE)';
const BG = 'var(--bg-page, #FAF3F6)';

// ── Distinct Interviewer Personas, Voices & Tone Modulation per track ────────
const TRACK_PERSONAS = {
  hr:            { name: 'MAYA',   title: 'HR Talent Lead',            gender: 'F', voice: 'en-US-AriaNeural',        pitchHz: '+2Hz', pitch: 1.04, rateMod: 0.98 },
  tech:          { name: 'ALEX',   title: 'Senior Systems Engineer',   gender: 'M', voice: 'en-US-GuyNeural',         pitchHz: '-2Hz', pitch: 0.96, rateMod: 1.02 },
  dsa:           { name: 'ARIA',   title: 'Algorithms Specialist',     gender: 'F', voice: 'en-US-JennyNeural',       pitchHz: '+3Hz', pitch: 1.06, rateMod: 1.03 },
  coding:        { name: 'ROHAN',  title: 'Live Coding Lead',          gender: 'M', voice: 'en-IN-PrabhatNeural',     pitchHz: '-1Hz', pitch: 0.98, rateMod: 1.00 },
  system_design: { name: 'DANIEL', title: 'Principal System Architect',gender: 'M', voice: 'en-GB-RyanNeural',        pitchHz: '-5Hz', pitch: 0.90, rateMod: 0.95 },
  lld:           { name: 'ETHAN',  title: 'Object Design Lead',        gender: 'M', voice: 'en-US-ChristopherNeural', pitchHz: '-3Hz', pitch: 0.94, rateMod: 0.98 },
  behavioral:    { name: 'CLARA',  title: 'Behavioral Evaluator',      gender: 'F', voice: 'en-GB-SoniaNeural',       pitchHz: '+1Hz', pitch: 1.02, rateMod: 0.96 },
  managerial:    { name: 'SARAH',  title: 'Engineering Manager',       gender: 'F', voice: 'en-US-MichelleNeural',    pitchHz: '-2Hz', pitch: 0.97, rateMod: 0.97 },
  project:       { name: 'VIKRAM', title: 'Project Viva Examiner',     gender: 'M', voice: 'en-IN-PrabhatNeural',     pitchHz: '-2Hz', pitch: 0.96, rateMod: 1.00 },
  resume:        { name: 'PRIYA',  title: 'Senior Talent Partner',     gender: 'F', voice: 'en-IN-NeerjaNeural',      pitchHz: '+2Hz', pitch: 1.05, rateMod: 0.99 },
  stress:        { name: 'VICTOR', title: 'Pressure Round Lead',       gender: 'M', voice: 'en-GB-ThomasNeural',      pitchHz: '-6Hz', pitch: 0.88, rateMod: 1.06 },
  ai_ml:         { name: 'NOVA',   title: 'AI / ML Research Lead',     gender: 'F', voice: 'en-US-AmberNeural',       pitchHz: '+1Hz', pitch: 1.03, rateMod: 1.02 },
  cybersecurity: { name: 'CIPHER', title: 'Security Architect',        gender: 'M', voice: 'en-US-EricNeural',        pitchHz: '-4Hz', pitch: 0.92, rateMod: 0.96 },
  cybersec:      { name: 'CIPHER', title: 'Security Architect',        gender: 'M', voice: 'en-US-EricNeural',        pitchHz: '-4Hz', pitch: 0.92, rateMod: 0.96 },
  cloud:         { name: 'MARCUS', title: 'Cloud Architect',           gender: 'M', voice: 'en-US-DavisNeural',       pitchHz: '-3Hz', pitch: 0.95, rateMod: 0.99 },
  devops:        { name: 'SOREN',  title: 'Site Reliability Lead',     gender: 'M', voice: 'en-AU-WilliamNeural',     pitchHz: '-3Hz', pitch: 0.94, rateMod: 1.01 },
  qa:            { name: 'ANANYA', title: 'QA & Automation Lead',      gender: 'F', voice: 'en-IN-NeerjaNeural',      pitchHz: '+1Hz', pitch: 1.02, rateMod: 0.98 },
  communication: { name: 'ELENA',  title: 'Communication Evaluator',   gender: 'F', voice: 'en-AU-NatashaNeural',     pitchHz: '+2Hz', pitch: 1.05, rateMod: 0.97 },
  gd:            { name: 'ELENA',  title: 'Discussion Moderator',      gender: 'F', voice: 'en-AU-NatashaNeural',     pitchHz: '+2Hz', pitch: 1.05, rateMod: 0.97 },
  default:       { name: 'MORGAN', title: 'Technical Interviewer',     gender: 'M', voice: 'en-US-AndrewNeural',      pitchHz: '+0Hz', pitch: 1.00, rateMod: 1.00 },
};

const TRACK_STAGES = {
  hr: ['Introduction', 'Background', 'Experience', 'Behavioral', 'Career Goals', 'Company Fit', 'Final'],
  dsa: ['Warm-up', 'Concept', 'Problem', 'Optimization', 'Complexity', 'Follow-up'],
  coding: ['Warm-up', 'Concept', 'Problem', 'Optimization', 'Complexity', 'Follow-up'],
  system_design: ['Requirements', 'Scale', 'API Design', 'Database', 'Bottlenecks', 'Trade-offs', 'Failure Handling'],
  lld: ['Overview', 'Classes & Design', 'SOLID Principles', 'Design Patterns', 'Relationships', 'Wrap-up'],
  behavioral: ['Situation', 'Task', 'Action', 'Result', 'Leadership', 'Reflection'],
  project: ['Overview', 'Architecture', 'Technology', 'Database', 'API', 'Deployment', 'Challenges'],
  resume: ['Introduction', 'Resume Deep Dive', 'Project Ownership', 'Skills Verification', 'Final'],
  managerial: ['Team Context', 'Delegation', 'Conflict Resolution', 'Prioritization', 'Risk Management', 'Wrap-up'],
  ai_ml: ['Fundamentals', 'Model Architecture', 'Training & Tuning', 'Vector DB & RAG', 'Evaluation', 'Wrap-up'],
  cloud: ['Architecture', 'Services', 'Scalability', 'Fault Tolerance', 'Security', 'Wrap-up'],
  devops: ['CI/CD Pipeline', 'Containers', 'Kubernetes', 'Monitoring', 'Disaster Recovery', 'Wrap-up'],
  default: ['Introduction', 'Background', 'Experience', 'Behavioral', 'Career Goals', 'Company Fit', 'Final'],
};

const BREATH_PHASES = [
  { key: 'inhale', name: 'Inhale', hint: 'Slowly breathe in fresh oxygen & confidence' },
  { key: 'hold1', name: 'Hold', hint: 'Pause with calm, steady composure' },
  { key: 'exhale', name: 'Exhale', hint: 'Slowly release all tension & pressure' },
  { key: 'hold2', name: 'Hold', hint: 'Rest in quiet clarity and stillness' },
];

const DRAFT_STORAGE_KEY = 'neuroprep_interview_draft';

export default function InterviewRoom() {
  const config = useInterviewStore((s) => s.config);
  const elapsedSeconds = useInterviewStore((s) => s.elapsedSeconds) || 0;
  const tickTimer = useInterviewStore((s) => s.tickTimer);
  const endInterview = useInterviewStore((s) => s.endInterview);
  const exitInterview = useInterviewStore((s) => s.exitInterview);
  const addTranscriptLine = useInterviewStore((s) => s.addTranscriptLine);
  const setStressIndex = useInterviewStore((s) => s.setStressIndex);
  const sharedStream = useInterviewStore((s) => s.mediaStream);

  const trackId = String(config?.trackId || 'hr').toLowerCase();
  const personality = String(config?.personality || 'professional').toLowerCase();
  const persona = TRACK_PERSONAS[trackId] || TRACK_PERSONAS.default;
  const stages = TRACK_STAGES[trackId] || TRACK_STAGES.default;
  const isCoding = trackId === 'coding' || trackId === 'dsa' || trackId === 'system_design' || trackId === 'lld';

  // Engine refs
  const voiceRef = useRef(null);
  const audioRef = useRef(null);
  const faceRef = useRef(null);
  const vocalRef = useRef(null);
  const canvasRef = useRef(null);
  const aiEngineRef = useRef(null);
  const cleanupRef = useRef(null);
  const streamRef = useRef(null);

  if (!aiEngineRef.current) {
    try {
      aiEngineRef.current = new AIQuestionEngine(config || {});
    } catch (_) {}
  }

  // Session & Audio State
  const [stream, setStream] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [backendUp, setBackendUp] = useState(false);

  // 5 Explicit Interviewer States: 'speaking' | 'listening' | 'thinking' | 'evaluating' | 'waiting'
  const [aiStatus, setAiStatus] = useState('waiting');
  const [isPaused, setIsPaused] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [micPermissionError, setMicPermissionError] = useState('');
  const [camEnabled, setCamEnabled] = useState(true);
  const [showWebcamPreview, setShowWebcamPreview] = useState(true);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [ttsProvider, setTtsProvider] = useState('neural');

  // Audio-reactive visualizer metrics
  const [aiAudioLevel, setAiAudioLevel] = useState(0);
  const [aiSpectrum, setAiSpectrum] = useState(null);
  const [audioMetrics, setAudioMetrics] = useState({ volume: 0, wpm: 0, isVoice: false, silenceDuration: 0 });

  // Question & Cognitive State
  const [currentQ, setCurrentQ] = useState(() => {
    try {
      const q = aiEngineRef.current?.getNextQuestion?.();
      return (typeof q === 'string' && q.trim())
        ? q
        : 'Please tell me about yourself and your background for this role.';
    } catch (_) {
      return 'Please tell me about yourself and your background for this role.';
    }
  });
  const [questionNum, setQuestionNum] = useState(1);
  const [questionMeta, setQuestionMeta] = useState({
    questionType: 'standard', // 'standard' | 'followup' | 'clarification' | 'scenario' | 'quick_thinking'
    prepSeconds: 0,
    responseSeconds: 0,
    difficultyLevel: config?.difficulty || 'Intermediate',
  });
  const [questionHistory, setQuestionHistory] = useState([]);
  const [prepCountdown, setPrepCountdown] = useState(0);
  const [quickResponseCountdown, setQuickResponseCountdown] = useState(0);

  // Candidate Response & Transcription State
  const [interimText, setInterimText] = useState('');
  const [userAnswerText, setUserAnswerText] = useState(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed?.draft || '';
      }
    } catch (_) {}
    return '';
  });
  const [autoSaveStatus, setAutoSaveStatus] = useState('Saved');
  const [submitWarning, setSubmitWarning] = useState('');
  const [currentCode, setCurrentCode] = useState('');
  const [responseTimer, setResponseTimer] = useState(0);
  const [recoveryHint, setRecoveryHint] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);

  // Behavioral Telemetry for Post-Interview Cognitive Analytics
  const questionReadyAtRef = useRef(Date.now());
  const firstSpeechAtRef = useRef(null);
  const behaviorStatsRef = useRef({
    initiationTimesMs: [],
    speakingDurationsSec: [],
    longPausesCount: 0,
    recoveryUsedCount: 0,
  });

  // Modals & Calm Anchor State
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const [isCalmActive, setIsCalmActive] = useState(false);
  const [breathPhaseIdx, setBreathPhaseIdx] = useState(0);
  const [breathSeconds, setBreathSeconds] = useState(4);

  // Proctoring & Face Telemetry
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
    phoneAlerts: 0,
    phoneDistractionScore: 0,
  });
  const [vocalAnalysis, setVocalAnalysis] = useState(null);
  const [stressIndex, setLocalStressIdx] = useState(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [isTerminated, setIsTerminated] = useState(false);
  const [showViolationModal, setShowViolationModal] = useState(false);

  // Refs for async speech & WS coordination
  const speechSeqRef = useRef(0);
  const safetyTimerRef = useRef(null);
  const pendingSpeechRef = useRef(null);
  const speakQuestionRef = useRef(null);
  const awaitingBackendQRef = useRef(false);
  const backendTimeoutRef = useRef(null);

  const activeStageIdx = Math.min(Math.max(0, questionNum - 1), (stages?.length || 1) - 1);
  const currentStageName = stages[activeStageIdx] || 'Interview';

  const effectiveCognitiveLoad = faceTelemetry?.stressScore != null
    ? faceTelemetry.stressScore
    : (stressIndex || 0);

  // Auto-save draft answer to localStorage
  useEffect(() => {
    setAutoSaveStatus('Saving...');
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ questionNum, question: currentQ, draft: userAnswerText, updatedAt: Date.now() })
        );
        setAutoSaveStatus('Auto-saved');
      } catch (_) {
        setAutoSaveStatus('Saved locally');
      }
    }, 350);
    return () => clearTimeout(t);
  }, [userAnswerText, questionNum, currentQ]);

  // Warn before accidental browser tab close/refresh during live interview
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Live playback rate updates when Maya is speaking
  useEffect(() => {
    voiceRef.current?.setPlaybackRate?.(playbackSpeed);
  }, [playbackSpeed]);

  // Calm Anchor 4-4-4-4 breathing timer (never interrupts interviewer audio)
  useEffect(() => {
    if (!isCalmActive) {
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
  }, [isCalmActive]);

  // Quick Thinking Round countdowns (15s prep -> 60s response)
  useEffect(() => {
    if (isPaused || aiStatus === 'speaking' || aiStatus === 'thinking' || aiStatus === 'evaluating') return;
    if (prepCountdown > 0) {
      const t = setTimeout(() => setPrepCountdown((c) => c - 1), 1000);
      return () => clearTimeout(t);
    }
    if (quickResponseCountdown > 0 && aiStatus === 'listening') {
      const t = setTimeout(() => setQuickResponseCountdown((c) => c - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [prepCountdown, quickResponseCountdown, isPaused, aiStatus]);

  // Track candidate speech initiation & long pauses
  useEffect(() => {
    if (aiStatus === 'listening' && !isPaused) {
      if (audioMetrics.isVoice && !firstSpeechAtRef.current) {
        firstSpeechAtRef.current = Date.now();
        const initMs = Math.max(0, firstSpeechAtRef.current - questionReadyAtRef.current);
        behaviorStatsRef.current.initiationTimesMs.push(initMs);
      }
      if (audioMetrics.silenceDuration > 5500 && audioMetrics.silenceDuration < 6500) {
        behaviorStatsRef.current.longPausesCount += 1;
      }
    }
  }, [audioMetrics.isVoice, audioMetrics.silenceDuration, aiStatus, isPaused]);

  // Tab switch / window blur proctoring
  useEffect(() => {
    let lastAlertTime = 0;
    const triggerViolation = (reason = 'Tab switch or window defocus detected') => {
      const now = Date.now();
      if (now - lastAlertTime < 800) return;
      lastAlertTime = now;
      setTabSwitchCount((prev) => {
        const nextCount = prev + 1;
        if (nextCount >= 3) setIsTerminated(true);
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
      if (document.hidden) triggerViolation('Tab switch detected (navigated away)');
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

  // Interrupt Maya & start listening immediately (Barge-In)
  const forceStartListening = useCallback(() => {
    if (isPaused) return;
    speechSeqRef.current += 1;
    clearTimeout(safetyTimerRef.current);
    try { voiceRef.current?.stopSpeaking?.(); } catch (_) {}
    setAiAudioLevel(0);
    setAiSpectrum(null);
    questionReadyAtRef.current = Date.now();
    firstSpeechAtRef.current = null;
    setAiStatus(micEnabled ? 'listening' : 'waiting');
    setResponseTimer(0);
    try { audioRef.current?.resume(); } catch (_) {}
    if (micEnabled) {
      try { voiceRef.current?.startListening(); } catch (_) {}
    }
  }, [isPaused, micEnabled]);

  // Spacebar barge-in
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

  // Speak question using Neural TTS (with browser fallback) + real AudioAnalyser levels
  const speakQuestion = useCallback((text, metaOverride = null) => {
    if (!text) return;
    const seq = ++speechSeqRef.current;
    clearTimeout(safetyTimerRef.current);

    try { voiceRef.current?.stopSpeaking?.(); } catch (_) {}
    try {
      voiceRef.current?.resetTranscript?.();
      voiceRef.current?.stopListening();
    } catch (_) {}

    setAiStatus('speaking');
    setIsPaused(false);
    setSubmitWarning('');
    setRecoveryHint('');
    setUserAnswerText('');
    setInterimText('');
    setAiAudioLevel(0);
    setAiSpectrum(null);

    if (metaOverride?.prepSeconds > 0) {
      setPrepCountdown(metaOverride.prepSeconds);
      setQuickResponseCountdown(metaOverride.responseSeconds || 60);
    } else {
      setPrepCountdown(0);
      setQuickResponseCountdown(0);
    }

    const onFinishSpeaking = () => {
      if (speechSeqRef.current !== seq) return;
      clearTimeout(safetyTimerRef.current);
      setAiAudioLevel(0);
      setAiSpectrum(null);
      questionReadyAtRef.current = Date.now();
      firstSpeechAtRef.current = null;
      setResponseTimer(0);
      setAiStatus(micEnabled ? 'listening' : 'waiting');
      if (micEnabled) {
        setTimeout(() => {
          if (speechSeqRef.current === seq) {
            try { voiceRef.current?.startListening(); } catch (_) {}
          }
        }, 120);
      }
    };

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const safetyTimeoutMs = Math.max(25000, wordCount * 1400);
    safetyTimerRef.current = setTimeout(onFinishSpeaking, safetyTimeoutMs);

    if (voiceRef.current?.speak) {
      voiceRef.current.speak(text, {
        rate: Number((playbackSpeed * (persona.rateMod || 1.0)).toFixed(2)),
        pitch: persona.pitch || 1.0,
        pitchHz: persona.pitchHz || '+0Hz',
        voice: persona.voice || '',
        gender: persona.gender || 'F',
        personality,
        onAudioLevel: (lvl, spec) => {
          if (speechSeqRef.current !== seq) return;
          setAiAudioLevel(lvl || 0);
          setAiSpectrum(spec || null);
          setTtsProvider(voiceRef.current?.ttsProvider || 'neural');
        },
      })
        .then(onFinishSpeaking)
        .catch(onFinishSpeaking);
    } else {
      pendingSpeechRef.current = text;
      setTimeout(() => {
        if (speechSeqRef.current === seq && pendingSpeechRef.current === text && !voiceRef.current?.speak) {
          onFinishSpeaking();
        }
      }, 3000);
    }
  }, [playbackSpeed, persona.gender, personality, micEnabled]);
  speakQuestionRef.current = speakQuestion;

  // Helper to deliver a new question and record it in history
  const deliverQuestion = useCallback((nextText, nextNum, meta = {}) => {
    awaitingBackendQRef.current = false;
    clearTimeout(backendTimeoutRef.current);
    const cleanQ = (nextText || '').trim();
    if (!cleanQ) return;

    setQuestionHistory((prev) => [
      ...prev,
      { num: nextNum, text: cleanQ, stage: stages[Math.min(nextNum - 1, stages.length - 1)] || 'Interview', type: meta.questionType || 'standard' },
    ]);
    setQuestionNum(nextNum);
    setCurrentQ(cleanQ);
    setQuestionMeta({
      questionType: meta.questionType || 'standard',
      prepSeconds: meta.prepSeconds || 0,
      responseSeconds: meta.responseSeconds || 0,
      difficultyLevel: meta.difficultyLevel || config?.difficulty || 'Intermediate',
    });
    if (addTranscriptLine) addTranscriptLine({ role: 'ai', text: cleanQ });
    speakQuestion(cleanQ, meta);
  }, [stages, config?.difficulty, addTranscriptLine, speakQuestion]);

  // WebSocket Connection to Backend AI Engine
  const { status: wsStatus, sendAnswer, sendTelemetry, endInterview: sendEndWs } = useInterviewSocket({
    sessionId,
    onEvaluating: () => {
      setAiStatus('evaluating');
    },
    onThinking: () => {
      setAiStatus('thinking');
    },
    onQuestion: (text, qNum, meta) => {
      if (text === '...') {
        setAiStatus('thinking');
        return;
      }
      if (!awaitingBackendQRef.current && qNum == null) return;
      const nextNum = qNum || (questionNum + 1);
      deliverQuestion(text, nextNum, meta || {});
    },
    onEval: (rubric) => {
      useInterviewStore.getState().setLastRubric?.(rubric);
    },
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

  // Master elapsed timer & response timer
  useEffect(() => {
    if (!tickTimer || isPaused) return;
    const t = setInterval(tickTimer, 1000);
    return () => clearInterval(t);
  }, [tickTimer, isPaused]);

  useEffect(() => {
    if (aiStatus === 'listening' && !isPaused) {
      const rt = setInterval(() => setResponseTimer((s) => s + 1), 1000);
      return () => clearInterval(rt);
    }
  }, [aiStatus, isPaused]);

  // VoiceEngine initialization
  useEffect(() => {
    try {
      const langMap = {
        English: 'en-US',
        Hindi: 'hi-IN',
        Tamil: 'ta-IN',
        Telugu: 'te-IN',
        Malayalam: 'ml-IN',
      };
      const chosenLang = langMap[config?.language] || 'en-US';

      const ve = new VoiceEngine({
        lang: chosenLang,
        mediaStream: streamRef.current || sharedStream || stream,
        onTranscript: ({ fullText, finalText, interimText: it }) => {
          const mainText = (fullText || finalText || '').trim();
          if (mainText) setUserAnswerText(mainText);
          setInterimText(it || '');
        },
      });
      voiceRef.current = ve;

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

  useEffect(() => {
    if (stream && voiceRef.current) {
      voiceRef.current.mediaStream = stream;
    }
  }, [stream]);

  // Autoplay audio unblocker
  useEffect(() => {
    const handleUnlock = () => {
      voiceRef.current?.unlockAudio?.();
    };
    window.addEventListener('click', handleUnlock, { passive: true, once: true });
    window.addEventListener('keydown', handleUnlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('click', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // Initialize session & first question once on mount
  const sessionInitializedRef = useRef(false);
  useEffect(() => {
    if (sessionInitializedRef.current) return;
    sessionInitializedRef.current = true;

    const initialQ = currentQ || 'Please tell me about yourself and your background for this role.';
    setQuestionHistory([{ num: 1, text: initialQ, stage: stages[0] || 'Introduction', type: 'standard' }]);
    if (addTranscriptLine) addTranscriptLine({ role: 'ai', text: initialQ });
    speakQuestion(initialQ);

    startInterviewSession(config || {})
      .then((sess) => {
        if (sess && sess.session_id) {
          setSessionId(sess.session_id);
          setBackendUp(true);
        }
      })
      .catch(() => setBackendUp(false));
  }, []);

  // Request microphone & optional camera
  useEffect(() => {
    if (sharedStream && sharedStream.active) {
      streamRef.current = sharedStream;
      setStream(sharedStream);
      setMicPermissionError('');
      return;
    }
    navigator.mediaDevices?.getUserMedia({ video: true, audio: true })
      .then((s) => {
        streamRef.current = s;
        setStream(s);
        setMicPermissionError('');
        useInterviewStore.getState().setMediaStream?.(s);
      })
      .catch(() => {
        // Retry audio-only if camera is unavailable or denied
        navigator.mediaDevices?.getUserMedia({ audio: true })
          .then((audioOnly) => {
            streamRef.current = audioOnly;
            setStream(audioOnly);
            setCamEnabled(false);
            setMicPermissionError('');
            useInterviewStore.getState().setMediaStream?.(audioOnly);
          })
          .catch((err) => {
            setMicEnabled(false);
            setCamEnabled(false);
            setMicPermissionError(
              err?.name === 'NotAllowedError'
                ? 'Microphone permission was denied. Allow mic access in your browser address bar or type your answer below.'
                : 'No microphone detected. Check your audio device or type your response below.'
            );
          });
      });
  }, [sharedStream]);

  // AudioAnalyser fallback
  useEffect(() => {
    if (stream && !audioRef.current) {
      try {
        audioRef.current = new AudioAnalyser(stream, { onMetrics: (m) => setAudioMetrics(m) });
      } catch (_) {}
    }
  }, [stream]);

  // Video ready handler for FaceEngine + VocalIntelligenceEngine
  const onVideoReady = useCallback((videoEl) => {
    if (!videoEl || !videoEl.srcObject) return;
    try {
      if (audioRef.current) audioRef.current.destroy();
      audioRef.current = new AudioAnalyser(videoEl.srcObject, { onMetrics: (m) => setAudioMetrics(m) });
    } catch (_) {}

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
              });
            }
          },
        });
        if (typeof fe.start === 'function') fe.start();
        faceRef.current = fe;
      }
    } catch (_) {}

    try {
      if (!vocalRef.current) {
        const vi = new VocalIntelligenceEngine(videoEl.srcObject, sessionId || 'session_local', {
          onAnalysis: (analysis) => setVocalAnalysis(analysis),
        });
        vi.start();
        vocalRef.current = vi;
      }
    } catch (_) {}
  }, [sessionId, sendTelemetry]);

  // Submit Answer (Backend WebSocket primary, local AIQuestionEngine fallback)
  const handleUserAnswer = useCallback((overrideText) => {
    if (aiStatus === 'thinking' || aiStatus === 'evaluating') return;

    const liveVoice = voiceRef.current?.getTranscript?.() || '';
    const pendingText = [userAnswerText, interimText, liveVoice].filter(Boolean).join(' ').trim();
    const textToSend = (overrideText !== undefined ? overrideText : (userAnswerText || pendingText || '')).trim();

    if (!textToSend || textToSend.split(/\s+/).filter(Boolean).length < 1) {
      setSubmitWarning('Please speak your response into the microphone or type your answer before finishing.');
      return;
    }

    setSubmitWarning('');
    behaviorStatsRef.current.speakingDurationsSec.push(responseTimer);
    try { voiceRef.current?.stopListening(); } catch (_) {}
    try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch (_) {}

    if (addTranscriptLine) addTranscriptLine({ role: 'user', text: textToSend });
    setAiStatus('evaluating');

    // Update current question in history with user's answer
    setQuestionHistory((prev) =>
      prev.map((item) => (item.num === questionNum ? { ...item, userAnswer: textToSend } : item))
    );

    setUserAnswerText('');
    setInterimText('');

    const runLocalFallback = () => {
      if (!aiEngineRef.current) aiEngineRef.current = new AIQuestionEngine(config || {});
      const localEval = aiEngineRef.current.evaluateAnswerQuality(currentQ, textToSend, trackId);
      useInterviewStore.getState().setLastRubric?.(localEval);
      setAiStatus('thinking');

      setTimeout(() => {
        const nextQ = aiEngineRef.current.generateFollowUp(textToSend);
        const nextNum = questionNum + 1;
        const isQuick = nextNum % 4 === 3;
        const qType = textToSend.split(/\s+/).length < 12
          ? 'clarification'
          : isQuick
          ? 'quick_thinking'
          : 'followup';
        deliverQuestion(nextQ, nextNum, {
          questionType: qType,
          prepSeconds: isQuick ? 15 : 0,
          responseSeconds: isQuick ? 60 : 0,
          difficultyLevel: localEval?.overall >= 80 ? 'Advanced' : (config?.difficulty || 'Intermediate'),
        });
      }, 650);
    };

    if (backendUp && sessionId && wsStatus === 'connected') {
      awaitingBackendQRef.current = true;
      try {
        sendAnswer(currentQ, textToSend, currentCode);
        clearTimeout(backendTimeoutRef.current);
        backendTimeoutRef.current = setTimeout(() => {
          if (awaitingBackendQRef.current) {
            awaitingBackendQRef.current = false;
            runLocalFallback();
          }
        }, 12000);
      } catch (_) {
        awaitingBackendQRef.current = false;
        runLocalFallback();
      }
    } else {
      runLocalFallback();
    }
  }, [
    aiStatus, userAnswerText, interimText, responseTimer, addTranscriptLine,
    questionNum, backendUp, sessionId, wsStatus, sendAnswer, currentQ,
    currentCode, config, trackId, deliverQuestion
  ]);

  // Skip to next question
  const handleSkipQuestion = useCallback(() => {
    if (aiStatus === 'thinking' || aiStatus === 'evaluating') return;
    try { voiceRef.current?.stopListening(); } catch (_) {}
    setAiStatus('thinking');
    setTimeout(() => {
      if (!aiEngineRef.current) aiEngineRef.current = new AIQuestionEngine(config || {});
      const nextQ = aiEngineRef.current.getNextQuestion(stressIndex || 0);
      deliverQuestion(nextQ, questionNum + 1, { questionType: 'standard' });
    }, 500);
    setUserAnswerText('');
    setInterimText('');
    setSubmitWarning('');
  }, [aiStatus, config, stressIndex, questionNum, deliverQuestion]);

  // Answer Recovery: Restart explanation + optional gentle prompt
  const handleAnswerRecovery = async () => {
    behaviorStatsRef.current.recoveryUsedCount += 1;
    setIsRecovering(true);
    try {
      const res = await fetch(`${API_BASE}/api/interview/recovery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: currentQ,
          partial_answer: userAnswerText,
          personality,
          track_id: trackId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setRecoveryHint(data.prompt || 'Take a breath and structure your answer around one concrete example.');
      } else {
        setRecoveryHint('Take a brief moment to reorganize your thoughts. Focus on the core concept, then share one example.');
      }
    } catch (_) {
      setRecoveryHint('Take a brief moment to reorganize your thoughts. Focus on the core concept, then share one example.');
    } finally {
      setIsRecovering(false);
    }
  };

  // Pause / Resume Interview
  const togglePause = () => {
    if (!isPaused) {
      setIsPaused(true);
      try { voiceRef.current?.pauseSpeaking?.(); } catch (_) {}
      try { voiceRef.current?.stopListening?.(); } catch (_) {}
    } else {
      setIsPaused(false);
      if (aiStatus === 'speaking') {
        try { voiceRef.current?.resumeSpeaking?.(); } catch (_) {}
      } else if (aiStatus === 'listening' && micEnabled) {
        try { voiceRef.current?.startListening?.(); } catch (_) {}
      }
    }
  };

  const toggleMic = () => {
    const next = !micEnabled;
    if (stream) {
      stream.getAudioTracks().forEach((t) => { t.enabled = next; });
    }
    setMicEnabled(next);
    if (!next) {
      try { voiceRef.current?.stopListening(); } catch (_) {}
      if (aiStatus === 'listening') setAiStatus('waiting');
    } else if (aiStatus === 'waiting' && !isPaused) {
      setAiStatus('listening');
      try { voiceRef.current?.startListening(); } catch (_) {}
    }
  };

  const toggleCam = () => {
    if (stream) {
      stream.getVideoTracks().forEach((t) => { t.enabled = !camEnabled; });
      setCamEnabled(!camEnabled);
    }
  };

  const replayQuestion = (qText = currentQ) => {
    if (qText) speakQuestion(qText);
  };

  // Cleanup & Local Report Builder
  const _cleanupAndEnd = useCallback(() => {
    clearTimeout(backendTimeoutRef.current);
    clearTimeout(safetyTimerRef.current);
    try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch (_) {}
    try { voiceRef.current?.destroy(); } catch (_) {}
    try { audioRef.current?.destroy(); } catch (_) {}
    try { faceRef.current?.stop(); } catch (_) {}
    try { vocalRef.current?.stop(); } catch (_) {}
    endInterview?.();
  }, [endInterview]);

  useEffect(() => {
    cleanupRef.current = _cleanupAndEnd;
  }, [_cleanupAndEnd]);

  const _buildLocalReportAndFinish = useCallback(() => {
    try {
      try { stream?.getTracks().forEach((t) => t.stop()); } catch (_) {}
      try { voiceRef.current?.destroy(); } catch (_) {}
      try { audioRef.current?.destroy(); } catch (_) {}
      try { faceRef.current?.stop(); } catch (_) {}
      try { vocalRef.current?.stop(); } catch (_) {}
      try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch (_) {}

      const stateTranscript = useInterviewStore.getState().transcript || [];
      const pairs = [];
      let curQ = '';
      for (const entry of stateTranscript) {
        if (entry.role === 'ai') {
          if (curQ) pairs.push({ q: curQ, a: '(Skipped / No answer provided)' });
          curQ = entry.text;
        } else if (entry.role === 'user' && curQ) {
          pairs.push({ q: curQ, a: entry.text });
          curQ = '';
        }
      }
      if (curQ && !pairs.some((p) => p.q === curQ)) {
        pairs.push({ q: curQ, a: userAnswerText ? userAnswerText.trim() : '(Session ended on this question)' });
      }
      if (pairs.length === 0) {
        pairs.push({ q: currentQ || 'Introductory evaluation', a: '(Session ended early)' });
      }

      const questionReviews = pairs.map((pair, idx) => {
        const isUnanswered = !pair.a || !pair.a.trim() || pair.a.startsWith('(Session ended') || pair.a.startsWith('(Skipped');
        let evalRes;
        try {
          evalRes = isUnanswered
            ? {
                overall: 0,
                is_correct: false,
                verdict: 'Unanswered / Ended Early',
                what_was_right: 'Question was presented.',
                what_was_missing: 'No response was recorded before ending.',
                feedback: 'Provide a structured verbal response for each question.',
                strengths: [],
                improvements: ['Provide a structured answer before moving forward'],
                ideal_answer: aiEngineRef.current?.getBenchmarkModelAnswer?.(pair.q, trackId) || 'Structure your answer with key concepts and a concrete example.',
              }
            : (aiEngineRef.current?.evaluateAnswerQuality(pair.q, pair.a, trackId) || { overall: 75, verdict: 'Evaluated Response' });
        } catch (_) {
          evalRes = { overall: isUnanswered ? 0 : 72, verdict: 'Evaluated' };
        }
        return {
          question_number: idx + 1,
          question: pair.q,
          user_answer: pair.a,
          verdict: evalRes.verdict || (evalRes.overall >= 80 ? 'Strong & Clear' : evalRes.overall >= 55 ? 'Partially Complete' : 'Needs Depth'),
          is_correct: evalRes.is_correct ?? (evalRes.overall >= 75 ? true : evalRes.overall >= 55 ? 'partial' : false),
          score: evalRes.overall ?? 0,
          what_was_right: evalRes.what_was_right || 'Clear communication.',
          what_was_missing: evalRes.what_was_missing || 'Could include more specific metrics or examples.',
          ideal_answer: evalRes.ideal_answer || aiEngineRef.current?.getBenchmarkModelAnswer?.(pair.q, trackId) || 'Structure the response clearly with ownership and measurable outcomes.',
          key_takeaway: evalRes.feedback || 'Keep refining clarity and depth.',
          strengths: evalRes.strengths || ['Clear communication'],
          improvements: evalRes.improvements || ['Include concrete examples'],
        };
      });

      let engineReport = {};
      try {
        engineReport = aiEngineRef.current?.evaluateTrackPerformance?.({
          questionReviews, audioMetrics, vocalAnalysis, faceTelemetry, stressIndex, config,
        }) || {};
      } catch (_) {}

      const rawScore = questionReviews.length > 0
        ? Math.round(questionReviews.reduce((s, q) => s + (q.score || 0), 0) / questionReviews.length)
        : 0;
      const techContentScore = Math.max(0, Math.min(100, rawScore));
      const calmScore = Math.max(0, Math.min(100, 100 - (stressIndex || 25)));
      const eyeScore = faceTelemetry.eyeContact ?? 90;
      const cognitiveScore = Math.max(0, Math.min(100, Math.round(eyeScore * 0.5 + calmScore * 0.5)));
      const totalPenalty = tabSwitchCount * 10 + (faceTelemetry.phoneAlerts || 0) * 12;
      const avgScore = rawScore > 0 ? Math.max(0, Math.min(100, Math.round(techContentScore * 0.7 + cognitiveScore * 0.3) - totalPenalty)) : 0;

      const bStats = behaviorStatsRef.current;
      const avgInitSec = bStats.initiationTimesMs.length
        ? +(bStats.initiationTimesMs.reduce((a, b) => a + b, 0) / bStats.initiationTimesMs.length / 1000).toFixed(1)
        : 2.4;
      const avgSpeakSec = bStats.speakingDurationsSec.length
        ? Math.round(bStats.speakingDurationsSec.reduce((a, b) => a + b, 0) / bStats.speakingDurationsSec.length)
        : responseTimer;

      const localReport = {
        ...engineReport,
        overall_score: avgScore,
        technical_content_score: techContentScore,
        cognitive_composure_score: cognitiveScore,
        technical_score: techContentScore,
        communication_score: Math.max(0, Math.min(100, (engineReport.communication_score || avgScore) - tabSwitchCount * 10)),
        confidence_score: engineReport.confidence_score || Math.max(20, 100 - (stressIndex || 0)),
        stress_score: stressIndex || 28,
        eye_contact_score: eyeScore,
        speaking_speed: audioMetrics.wpm > 0 ? `${audioMetrics.wpm} WPM` : '138 WPM (Steady)',
        filler_word_count: vocalAnalysis?.fillerCount || 0,
        tabSwitchViolations: tabSwitchCount,
        phoneUseCount: faceTelemetry.phoneAlerts || 0,
        behavior_metrics: {
          avg_initiation_sec: avgInitSec,
          avg_speaking_duration_sec: avgSpeakSec,
          long_pauses: bStats.longPausesCount,
          answer_recoveries: bStats.recoveryUsedCount,
        },
        strengths: engineReport.strengths || questionReviews.flatMap((q) => q.strengths || []).slice(0, 4),
        weak_areas: engineReport.weak_areas || questionReviews.flatMap((q) => q.improvements || []).slice(0, 3),
        question_reviews: questionReviews,
      };

      useInterviewStore.getState().endInterview(localReport);
    } catch (_) {
      useInterviewStore.getState().endInterview({ overall_score: 0, question_reviews: [] });
    }
  }, [stream, userAnswerText, currentQ, trackId, audioMetrics, vocalAnalysis, faceTelemetry, stressIndex, config, tabSwitchCount, responseTimer]);

  const handleConfirmEnd = () => {
    setShowEndConfirm(false);
    try {
      if (backendUp && sessionId) sendEndWs?.();
    } catch (_) {}
    _buildLocalReportAndFinish();
  };

  const handleExit = () => {
    clearTimeout(backendTimeoutRef.current);
    clearTimeout(safetyTimerRef.current);
    try { voiceRef.current?.destroy(); } catch (_) {}
    try { audioRef.current?.destroy(); } catch (_) {}
    try { faceRef.current?.stop(); } catch (_) {}
    try { vocalRef.current?.stop(); } catch (_) {}
    exitInterview?.();
  };

  const formatTimer = (s) => {
    const total = Number(s) || 0;
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const questionTypeLabel = {
    standard: 'Core Question',
    followup: 'Contextual Follow-Up',
    clarification: 'Clarification Probe',
    scenario: 'Workplace Scenario',
    quick_thinking: 'Quick Thinking Round',
  }[questionMeta.questionType] || 'Core Question';

  return (
    <div style={{ flex: 1, padding: '36px 32px', maxWidth: '1280px', margin: '0 auto', width: '100%', fontFamily: 'var(--font-main)' }}>

      {/* ── 1. HEADER BANNER & ACTIONS (Matches Exam Patterns) ──────────────── */}
      <section style={{ marginBottom: '28px' }}>
        <div className="saas-card-spec" style={{ padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
            <div>
              <span className="pill-tag" style={{ marginBottom: '10px', display: 'inline-block', textTransform: 'uppercase' }}>
                {String(trackId).replace(/_/g, ' ')} • Live Voice Interview
              </span>
              <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--main-heading)', margin: 0, letterSpacing: '-0.3px', fontFamily: 'var(--font-heading)' }}>
                {persona.name} — {persona.title}
              </h1>
              <p style={{ fontSize: '0.94rem', color: 'var(--body-text)', margin: '6px 0 0 0', lineHeight: 1.55, maxWidth: '840px' }}>
                Stage: <strong style={{ color: 'var(--main-heading)' }}>{currentStageName}</strong> • Speak naturally or type your response at your own pace.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                backgroundColor: '#FCF9F6',
                border: `1px solid ${BORDER}`,
                fontSize: '13px',
                fontWeight: 700,
                color: 'var(--main-heading)',
                fontFamily: 'var(--font-code)',
              }}>
                <Clock size={14} color="var(--btn-sage)" />
                {formatTimer(elapsedSeconds)}
              </div>
              <button
                type="button"
                onClick={handleExit}
                className="btn-back-dashboard"
                style={{ padding: '9px 18px', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer' }}
              >
                Exit Interview
              </button>
              <button
                type="button"
                onClick={() => setShowEndConfirm(true)}
                className="btn-primary-spec"
                style={{ padding: '9px 20px', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer' }}
              >
                End Interview
              </button>
            </div>
          </div>

          {/* Stage Progress Stepper */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', paddingTop: '6px', borderTop: `1px solid ${BORDER}` }}>
            {(stages || []).map((stg, i) => {
              const isDone = i < activeStageIdx;
              const isActive = i === activeStageIdx;
              return (
                <React.Fragment key={stg || i}>
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: isActive ? '4px 11px' : '4px 6px',
                    borderRadius: '999px',
                    backgroundColor: isActive ? '#EAECE8' : 'transparent',
                    border: isActive ? '1px solid var(--btn-sage)' : '1px solid transparent',
                  }}>
                    <div style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: isActive || isDone ? 'var(--btn-sage)' : BORDER,
                    }} />
                    <span style={{
                      fontSize: '12px',
                      fontWeight: isActive ? 700 : isDone ? 600 : 500,
                      color: isActive ? 'var(--btn-sage)' : isDone ? 'var(--main-heading)' : 'var(--text-muted)',
                      fontFamily: 'var(--font-body)',
                    }}>
                      {stg}
                    </span>
                  </div>
                  {i < stages.length - 1 && (
                    <div style={{ width: '14px', height: '1px', backgroundColor: isDone ? 'var(--btn-sage)' : BORDER }} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 2. MAIN WORKSPACE ───────────────────────────────────────────────── */}
      <section style={{ marginBottom: '48px' }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        gap: '20px',
        alignItems: 'stretch',
      }}>

        {/* ── LEFT COLUMN: VOICE INTERVIEWER INTERFACE ── */}
        <div className="saas-card-spec" style={{
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          minHeight: '480px',
          padding: 0,
        }}>
          {/* Top Audio Status Bar */}
          <div style={{
            padding: '12px 18px',
            backgroundColor: '#FCF9F6',
            borderBottom: `1px solid ${BORDER}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 600 }}>
              <span style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: micEnabled && !micPermissionError ? '#2E7D32' : '#9A6854',
              }} />
              <span style={{ color: 'var(--main-heading)' }}>
                {micPermissionError ? 'Mic Unavailable' : micEnabled ? 'Mic & Speaker Ready' : 'Mic Muted'}
              </span>
              <button
                type="button"
                onClick={() => setShowTroubleshoot((v) => !v)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '11.5px',
                }}
                title="Audio troubleshooting"
              >
                <HelpCircle size={13} /> Audio Help
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: '999px',
                backgroundColor: '#EAECE8',
                color: 'var(--btn-sage)',
                textTransform: 'capitalize',
              }}>
                {personality} Mode
              </span>
              <button
                type="button"
                onClick={() => setShowWebcamPreview((v) => !v)}
                style={{
                  background: '#FCF9F6',
                  border: `1px solid ${BORDER}`,
                  borderRadius: '8px',
                  padding: '3px 9px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  color: 'var(--body-text)',
                }}
              >
                {showWebcamPreview ? 'Hide Self-View' : 'Show Self-View'}
              </button>
            </div>
          </div>

          {/* Audio Troubleshooting Banner */}
          {(showTroubleshoot || micPermissionError) && (
            <div style={{
              margin: '10px 16px 0 16px',
              padding: '10px 14px',
              borderRadius: '10px',
              backgroundColor: '#FDF6F2',
              border: '1px solid #E6C7BA',
              fontSize: '12px',
              color: 'var(--main-heading)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: '10px',
            }}>
              <div>
                <strong>Audio Check:</strong> {micPermissionError || 'Ensure your browser has microphone permission, speakers are unmuted, and no other call app is locking your mic. You can also type your answer directly at any time.'}
              </div>
              {showTroubleshoot && (
                <button type="button" onClick={() => setShowTroubleshoot(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {/* Center Circular Voice Visualizer */}
          <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px' }}>
            <CircularVoiceVisualizer
              personaName={persona.name}
              personaTitle={persona.title}
              currentStage={currentStageName}
              aiStatus={aiStatus}
              isPaused={isPaused}
              aiAudioLevel={aiAudioLevel}
              aiSpectrum={aiSpectrum}
              userMicLevel={audioMetrics.volume || 0}
              micEnabled={micEnabled}
              ttsProvider={ttsProvider}
            />

            {/* Optional Compact Self-View Webcam Tile */}
            {showWebcamPreview && (
              <div style={{
                position: 'absolute',
                bottom: '14px',
                right: '14px',
                width: '132px',
                height: '92px',
                borderRadius: '12px',
                overflow: 'hidden',
                backgroundColor: '#EAECE8',
                border: `1.5px solid ${BORDER}`,
                boxShadow: '0 6px 18px rgba(45, 58, 48, 0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                {camEnabled ? (
                  <VideoFeed
                    stream={stream}
                    muted
                    onVideoReady={onVideoReady}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', display: 'block' }}
                  />
                ) : (
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Camera Off</span>
                )}
                <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', transform: 'scaleX(-1)' }} />
              </div>
            )}
          </div>

          {/* Voice Controls Bar */}
          <div style={{
            padding: '12px 18px',
            backgroundColor: '#FCF9F6',
            borderTop: `1px solid ${BORDER}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: '8px',
          }}>
            <button
              type="button"
              onClick={() => replayQuestion(currentQ)}
              className="btn-secondary-spec"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '9px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
              title="Replay current question"
            >
              <Volume2 size={14} /> Replay
            </button>

            <button
              type="button"
              onClick={() => setCaptionsEnabled((c) => !c)}
              className="btn-secondary-spec"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px',
                borderRadius: '9px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                backgroundColor: captionsEnabled ? '#EAECE8' : '#FCF9F6',
              }}
              title="Toggle question captions"
            >
              <Captions size={14} /> {captionsEnabled ? 'Captions On' : 'Captions Off'}
            </button>

            <button
              type="button"
              onClick={toggleMic}
              className="btn-secondary-spec"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px',
                borderRadius: '9px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                backgroundColor: micEnabled ? '#EAECE8' : '#F5EBE6',
                color: micEnabled ? 'var(--main-heading)' : 'var(--accent-terracotta)',
                borderColor: micEnabled ? BORDER : 'var(--accent-terracotta)',
              }}
            >
              {micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
              {micEnabled ? 'Mic On' : 'Muted'}
            </button>

            <button
              type="button"
              onClick={toggleCam}
              className="btn-secondary-spec"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '9px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              {camEnabled ? <Video size={14} /> : <VideoOff size={14} />}
              {camEnabled ? 'Cam On' : 'Cam Off'}
            </button>

            <button
              type="button"
              onClick={togglePause}
              className="btn-secondary-spec"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '9px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
              {isPaused ? 'Resume' : 'Pause'}
            </button>
          </div>
        </div>

        {/* ── RIGHT COLUMN: QUESTION CARD & CANDIDATE RESPONSE CARD ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* ── QUESTION CARD ── */}
          <div className="saas-card-spec" style={{
            padding: '22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}>
            {/* Top Metadata Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{
                  fontSize: '11.5px',
                  fontWeight: 800,
                  color: 'var(--main-heading)',
                  backgroundColor: '#EAECE8',
                  padding: '4px 10px',
                  borderRadius: '7px',
                  border: `1px solid ${BORDER}`,
                  letterSpacing: '0.6px',
                }}>
                  QUESTION {String(questionNum).padStart(2, '0')} | {String(trackId).toUpperCase()}
                </span>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '4px 9px',
                  borderRadius: '7px',
                  backgroundColor: questionMeta.questionType === 'quick_thinking' ? '#FDF2EB' : '#FCF9F6',
                  color: questionMeta.questionType === 'quick_thinking' ? 'var(--accent-terracotta)' : 'var(--btn-sage)',
                  border: `1px solid ${BORDER}`,
                }}>
                  {questionTypeLabel} • {currentStageName}
                </span>
              </div>

              {/* Speed Selector */}
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                backgroundColor: '#FCF9F6',
                borderRadius: '8px',
                border: `1px solid ${BORDER}`,
                padding: '2px 4px',
                gap: '2px',
              }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', padding: '0 4px' }}>Speed:</span>
                {[0.85, 1.0, 1.15].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackSpeed(spd)}
                    style={{
                      background: playbackSpeed === spd ? 'var(--btn-sage)' : 'transparent',
                      color: playbackSpeed === spd ? '#FFFFFF' : 'var(--text-muted)',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '3px 8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Thinking Round Countdown Banner */}
            {(prepCountdown > 0 || quickResponseCountdown > 0) && (
              <div style={{
                padding: '8px 12px',
                borderRadius: '10px',
                backgroundColor: prepCountdown > 0 ? '#FDF6F2' : '#EAECE8',
                border: `1px solid ${prepCountdown > 0 ? 'var(--accent-terracotta)' : 'var(--btn-sage)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '12.5px',
                fontWeight: 700,
                color: 'var(--main-heading)',
              }}>
                <span>
                  {prepCountdown > 0
                    ? 'Quick Thinking Prep Time — Organize your thoughts'
                    : 'Quick Thinking Response Window'}
                </span>
                <span style={{ fontFamily: 'var(--font-code)', fontSize: '13.5px', color: prepCountdown > 0 ? 'var(--accent-terracotta)' : 'var(--btn-sage)' }}>
                  {prepCountdown > 0 ? `${prepCountdown}s prep` : `${quickResponseCountdown}s left`}
                </span>
              </div>
            )}

            {/* Question Text (Respects Captions Toggle) */}
            {captionsEnabled ? (
              <div style={{
                fontSize: '1.12rem',
                fontWeight: 600,
                color: 'var(--main-heading)',
                lineHeight: 1.55,
                fontFamily: 'var(--font-heading)',
                padding: '4px 0',
              }}>
                "{currentQ}"
              </div>
            ) : (
              <div style={{
                padding: '12px',
                borderRadius: '10px',
                backgroundColor: '#FCF9F6',
                border: `1px dashed ${BORDER}`,
                fontSize: '13px',
                color: 'var(--text-muted)',
                fontStyle: 'italic',
              }}>
                Captions are hidden for audio-only practice. Click "Captions On" or "Replay" anytime.
              </div>
            )}

            {/* Question Footer Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingTop: '2px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => replayQuestion(currentQ)}
                  className="btn-secondary-spec"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 12px', fontSize: '11.5px', fontWeight: 700, borderRadius: '8px', cursor: 'pointer' }}
                >
                  <RotateCcw size={12} /> Replay Question
                </button>
                {questionHistory.length > 1 && (
                  <button
                    type="button"
                    onClick={() => replayQuestion(questionHistory[questionHistory.length - 2]?.text)}
                    className="btn-secondary-spec"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 11px', fontSize: '11.5px', fontWeight: 600, borderRadius: '8px', cursor: 'pointer' }}
                    title="Replay previous question"
                  >
                    <ChevronLeft size={12} /> Replay Previous
                  </button>
                )}
              </div>

              {aiStatus === 'speaking' && (
                <button
                  type="button"
                  onClick={forceStartListening}
                  style={{
                    padding: '5px 12px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    borderRadius: '8px',
                    backgroundColor: '#F5EBE6',
                    border: '1px solid var(--accent-terracotta)',
                    color: 'var(--accent-terracotta)',
                  }}
                >
                  Interrupt & Speak (Space)
                </button>
              )}
            </div>
          </div>

          {/* ── CANDIDATE RESPONSE & LIVE TRANSCRIPTION CARD ── */}
          <div className="saas-card-spec" style={{
            padding: '22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            flex: 1,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{
                  fontSize: '16px',
                  fontWeight: 700,
                  color: 'var(--main-heading)',
                  fontFamily: 'var(--font-heading)',
                  margin: 0,
                }}>
                  Your Response
                </h3>
                {aiStatus === 'listening' && !isPaused && (
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor: '#E6F0EA',
                    color: '#2F523B',
                  }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#2E7D32' }} />
                    Listening • {formatTimer(responseTimer)}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                <span>{autoSaveStatus}</span>
                {userAnswerText && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserAnswerText('');
                      setInterimText('');
                      voiceRef.current?.resetTranscript?.();
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-terracotta)',
                      fontWeight: 700,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Clear & Restart
                  </button>
                )}
              </div>
            </div>

            {/* Gentle Answer Recovery Prompt */}
            {recoveryHint && (
              <div style={{
                padding: '10px 12px',
                borderRadius: '10px',
                backgroundColor: '#EAECE8',
                border: '1px solid var(--btn-sage)',
                fontSize: '12.5px',
                color: 'var(--main-heading)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
              }}>
                <Sparkles size={15} color="var(--btn-sage)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>{persona.name.charAt(0) + persona.name.slice(1).toLowerCase()}'s Gentle Prompt:</strong> {recoveryHint}
                </div>
              </div>
            )}

            {/* Live Transcription Box */}
            <textarea
              value={
                userAnswerText
                  ? (interimText && !userAnswerText.endsWith(interimText) ? `${userAnswerText} ${interimText}` : userAnswerText)
                  : (interimText || '')
              }
              onChange={(e) => {
                setUserAnswerText(e.target.value);
                setInterimText('');
              }}
              placeholder={
                aiStatus === 'listening'
                  ? 'Listening to your answer... Speak naturally, or edit/type your response here.'
                  : aiStatus === 'speaking'
                  ? `${persona.name.charAt(0) + persona.name.slice(1).toLowerCase()} is speaking... Press Space or interrupt to begin your answer.`
                  : `${persona.name.charAt(0) + persona.name.slice(1).toLowerCase()} is processing...`
              }
              rows={6}
              style={{
                width: '100%',
                flex: 1,
                minHeight: '140px',
                padding: '12px 14px',
                borderRadius: '12px',
                border: `1px solid ${submitWarning ? 'var(--accent-terracotta)' : BORDER}`,
                fontSize: '14px',
                lineHeight: 1.6,
                color: 'var(--main-heading)',
                backgroundColor: '#FCF9F6',
                fontFamily: 'var(--font-body)',
                resize: 'vertical',
                outline: 'none',
              }}
            />

            {submitWarning && (
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent-terracotta)' }}>
                {submitWarning}
              </div>
            )}

            {/* Candidate Action Row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleAnswerRecovery}
                  disabled={isRecovering || aiStatus === 'thinking' || aiStatus === 'evaluating'}
                  className="btn-secondary-spec"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '7px 12px', fontSize: '12px', fontWeight: 600, borderRadius: '9px', cursor: 'pointer',
                  }}
                  title="Get a gentle prompt to reorganize your thoughts without revealing the answer"
                >
                  <RefreshCw size={13} /> {isRecovering ? 'Thinking...' : 'Reorganize Thoughts'}
                </button>

                <button
                  type="button"
                  onClick={togglePause}
                  className="btn-secondary-spec"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '7px 12px', fontSize: '12px', fontWeight: 600, borderRadius: '9px', cursor: 'pointer',
                  }}
                >
                  {isPaused ? <Play size={13} /> : <Pause size={13} />}
                  {isPaused ? 'Resume' : 'Pause'}
                </button>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={handleSkipQuestion}
                  disabled={aiStatus === 'thinking' || aiStatus === 'evaluating'}
                  className="btn-secondary-spec"
                  style={{ padding: '8px 14px', fontSize: '12px', fontWeight: 700, borderRadius: '9px', cursor: 'pointer' }}
                >
                  Skip
                </button>
                <button
                  type="button"
                  onClick={() => handleUserAnswer()}
                  disabled={aiStatus === 'thinking' || aiStatus === 'evaluating'}
                  className="btn-primary-spec"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    padding: '8px 18px', fontSize: '12.5px', fontWeight: 700, borderRadius: '9px',
                    cursor: (aiStatus === 'thinking' || aiStatus === 'evaluating') ? 'not-allowed' : 'pointer',
                    opacity: (aiStatus === 'thinking' || aiStatus === 'evaluating') ? 0.65 : 1,
                  }}
                >
                  <CheckCircle2 size={14} />
                  {aiStatus === 'evaluating' ? 'Evaluating...' : aiStatus === 'thinking' ? 'Thinking...' : 'Finish Answer'}
                </button>
              </div>
            </div>
          </div>

          {/* Optional Monaco Editor for coding tracks */}
          {isCoding && (
            <div style={{ border: `1px solid ${BORDER}`, borderRadius: '14px', overflow: 'hidden', minHeight: '240px' }}>
              <MonacoEditorPanel language={config?.codingLang || 'javascript'} onCodeChange={(code) => setCurrentCode(code)} />
            </div>
          )}

          {/* Side Motivation & Relaxation Support Card (Eyebrow, Eye & Expression Driven) */}
          <MotivationRelaxPanel faceTelemetry={faceTelemetry} />
        </div>
      </div>
      </section>

      {/* ── 3. COLLAPSIBLE FLOATING CALM ANCHOR ─────────────────────────────── */}
      <CalmAnchorFloating
        isActive={isCalmActive}
        onToggleActive={() => setIsCalmActive((a) => !a)}
        breathPhase={BREATH_PHASES[breathPhaseIdx]}
        breathSeconds={breathSeconds}
        stressLoad={effectiveCognitiveLoad}
      />

      {/* ── 4. END INTERVIEW CONFIRMATION MODAL ─────────────────────────────── */}
      {showEndConfirm && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(30, 32, 30, 0.55)',
          backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9998, padding: '20px',
        }}>
          <div style={{
            background: '#FCF9F6', border: `1.5px solid ${BORDER}`, borderRadius: '18px',
            maxWidth: '420px', width: '100%', padding: '24px', boxShadow: '0 20px 44px rgba(0,0,0,0.2)',
          }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)', marginBottom: '8px' }}>
              End Interview & Generate Report?
            </h3>
            <p style={{ fontSize: '13.5px', color: 'var(--body-text)', lineHeight: 1.55, marginBottom: '20px' }}>
              You have completed {questionHistory.filter((q) => q.userAnswer).length} response(s) so far. Ending now will finalize your transcript and generate your detailed performance analytics.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowEndConfirm(false)}
                className="btn-secondary-spec"
                style={{ padding: '8px 16px', borderRadius: '9px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Continue Interview
              </button>
              <button
                type="button"
                onClick={handleConfirmEnd}
                className="btn-primary-spec"
                style={{ padding: '8px 18px', borderRadius: '9px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Yes, Finish & Evaluate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. TAB SWITCH PROCTORING MODAL ──────────────────────────────────── */}
      {showViolationModal && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px',
        }}>
          <div style={{
            background: '#FCF9F6', borderRadius: '14px', maxWidth: '480px', width: '100%',
            padding: '26px', border: `1px solid ${BORDER}`, textAlign: 'center',
          }}>
            <ShieldAlert size={36} color={isTerminated ? '#991B1B' : '#92400E'} style={{ marginBottom: '12px' }} />
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#34343A', marginBottom: '8px' }}>
              {isTerminated ? 'Assessment Terminated: Tab Violations Exceeded' : 'Focus Warning: Tab Switch Detected'}
            </h3>
            <p style={{ fontSize: '13.5px', color: '#66666B', lineHeight: 1.55, marginBottom: '18px' }}>
              {isTerminated
                ? 'Maximum tab switch violations reached. Your session has been concluded.'
                : `Please stay on the interview tab. Violation ${Math.min(tabSwitchCount, 3)} of 3 recorded.`}
            </p>
            <button
              type="button"
              onClick={isTerminated ? _buildLocalReportAndFinish : () => setShowViolationModal(false)}
              className="btn-primary-spec"
              style={{ width: '100%', padding: '11px', borderRadius: '9px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              {isTerminated ? 'View Report' : 'Return to Interview'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
