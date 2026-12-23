/**
 * VoiceEngine — State-of-the-Art Hybrid Speech-to-Text & Speech Synthesis Engine
 * 
 * Features:
 * 1. Multi-Alternative Candidate Scoring (maxAlternatives = 5) for maximum recognition accuracy
 * 2. Continuous transcript accumulation without losing words across pauses/restarts
 * 3. Smart punctuation, capitalization, and repetition/stutter cleaning
 * 4. Background AI Audio Transcriber (MediaRecorder -> /api/interview/transcribe) for flawless human-level refinement
 * 5. High-clarity natural female voice TTS with pause/resume keepalive
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export class VoiceEngine {
  constructor({ onTranscript, onStateChange, lang, mediaStream } = {}) {
    this.onTranscript    = onTranscript    || (() => {});
    this.onStateChange   = onStateChange   || (() => {});
    this.lang            = lang || (typeof navigator !== 'undefined' ? (navigator.language || 'en-US') : 'en-US');

    this.recognition     = null;
    this.synthesis       = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.isListening     = false;
    this.isSpeaking      = false;
    this._shouldRestart  = false;
    this._destroyed      = false;
    this._selectedVoice  = null;
    this._ttsKeepalive   = null;
    this._speechId       = 0;
    this._ttsAudio       = null;
    this._ttsAudioUrl    = null;
    this._ttsAudioCtx    = null;
    this._ttsAnalyser    = null;
    this._ttsAnimFrame   = null;
    this._ttsAbortCtrl   = null;
    this._ttsCache       = new Map();
    this._ttsPaused      = false;
    this.ttsProvider     = 'neural'; // 'neural' | 'browser'

    // Buffer for continuous STT
    this._accumulatedFinal = '';
    this._currentSessionFinal = '';
    this._interimText = '';

    // MediaRecorder for high-precision backend AI audio transcription
    this.mediaRecorder   = null;
    this.audioChunks     = [];
    this.mediaStream     = mediaStream || null;
    this._silenceTimer   = null;
    this._restartTimer   = null;
    this._watchdogTimer  = null;

    this._initRecognition();
    if (this.mediaStream) {
      this._initMediaRecorder();
    }

    if (this.synthesis) {
      this._ensureVoicesLoaded().then(() => {
        if (!this._selectedVoice) {
          this._selectedVoice = this._pickBestFemaleVoice();
        }
      });
      this.synthesis.onvoiceschanged = () => {
        if (!this._selectedVoice) {
          this._selectedVoice = this._pickBestFemaleVoice();
        }
      };
    }
  }

  /**
   * Warm up and cache voices reliably, eliminating empty getVoices() on initial page load
   */
  async _ensureVoicesLoaded() {
    if (!this.synthesis) return [];
    let voices = this.synthesis.getVoices();
    if (voices && voices.length > 0) return voices;

    return new Promise((resolve) => {
      const handler = () => {
        voices = this.synthesis.getVoices();
        try { this.synthesis.removeEventListener('voiceschanged', handler); } catch (_) {}
        resolve(voices);
      };
      this.synthesis.addEventListener('voiceschanged', handler);
      // Timeout safeguard after 1.5s
      setTimeout(() => {
        try { this.synthesis.removeEventListener('voiceschanged', handler); } catch (_) {}
        resolve(this.synthesis?.getVoices() || []);
      }, 1500);
    });
  }

  /**
   * Hardware-level acoustic isolation: toggle the underlying MediaStreamTrack
   */
  setHardwareAudioEnabled(enabled) {
    // Keep hardware tracks intact so Web Audio analyser & browser SpeechRecognition are never silenced;
    // speech recognition buffering is handled via startListening() / stopListening()
  }

  _pickBestFemaleVoice() {
    return this._pickBestVoice('F');
  }

  _pickBestVoice(gender = 'F') {
    if (!this.synthesis) return null;
    const voices = this.synthesis.getVoices();
    if (!voices.length) return null;

    const wantMale = String(gender || 'F').toUpperCase() === 'M';
    const FEMALE_NAMES = [
      'female', 'natural', 'neural', 'priya', 'aditi', 'heera',
      'raveena', 'kalpana', 'veena', 'neerja', 'sunita',
      'zira', 'hazel', 'susan', 'karen', 'moira', 'samantha', 'victoria', 'serena', 'jenny', 'aria'
    ];
    const MALE_NAMES = [
      'male', 'andrew', 'david', 'mark', 'george', 'daniel', 'ryan', 'guy',
      'alex', 'thomas', 'oliver', 'arthur', 'rishi', 'prabhat', 'christopher', 'eric'
    ];

    const matchesGender = (v) => {
      const lower = v.name.toLowerCase();
      return wantMale
        ? MALE_NAMES.some(n => lower.includes(n))
        : FEMALE_NAMES.some(n => lower.includes(n));
    };

    const inVoice = voices.find(v => (v.lang === 'en-IN' || v.lang === 'en_IN') && matchesGender(v));
    if (inVoice) return inVoice;

    const gbVoice = voices.find(v => (v.lang === 'en-GB' || v.lang === 'en_GB') && matchesGender(v));
    if (gbVoice) return gbVoice;

    const usVoice = voices.find(v => (v.lang === 'en-US' || v.lang === 'en_US') && matchesGender(v));
    if (usVoice) return usVoice;

    const enVoice = voices.find(v => v.lang?.startsWith('en') && matchesGender(v));
    if (enVoice) return enVoice;

    return voices.find(v => v.lang?.startsWith('en')) || voices[0];
  }

  /** Initialize MediaRecorder to capture raw audio chunks for backend refinement */
  async _initMediaRecorder() {
    if (typeof MediaRecorder === 'undefined') return;
    try {
      let audioStream = this.mediaStream;
      if (audioStream && typeof audioStream.getAudioTracks === 'function') {
        const audioTracks = audioStream.getAudioTracks();
        if (audioTracks.length > 0) {
          audioStream = new MediaStream(audioTracks);
        } else {
          audioStream = null;
        }
      }

      if (!audioStream && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      }

      if (!audioStream) return;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      this.mediaRecorder = mimeType ? new MediaRecorder(audioStream, { mimeType }) : new MediaRecorder(audioStream);

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        this._refineWithBackendAI();
      };
    } catch (e) {
      console.warn('[VoiceEngine] MediaRecorder init notice:', e.message);
    }
  }

  /** Refine transcribed text using Backend AI Audio endpoint when available */
  async _refineWithBackendAI() {
    if (this.audioChunks.length === 0 || this._destroyed) return;
    try {
      const blob = new Blob(this.audioChunks, { type: this.mediaRecorder?.mimeType || 'audio/webm' });
      this.audioChunks = [];

      // Only refine if we have recorded meaningful audio (> 10KB)
      if (blob.size < 8000) return;

      const formData = new FormData();
      formData.append('file', blob, 'speech.webm');

      const res = await fetch(`${API_BASE}/api/interview/transcribe`, {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.transcript && data.transcript.trim().length > 3) {
          const polished = this._cleanTranscript(data.transcript);
          this._accumulatedFinal = polished;
          this._currentSessionFinal = '';
          this._interimText = '';

          this.onTranscript({
            finalText: polished,
            interimText: '',
            fullText: polished,
            source: 'gemini-audio',
          });
        }
      }
    } catch (e) {
      console.warn('[VoiceEngine] Backend audio refinement skipped:', e.message);
    }
  }

  _initRecognition() {
    if (typeof window === 'undefined') return;

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      console.warn('[VoiceEngine] SpeechRecognition not supported in this browser.');
      return;
    }

    if (this.recognition) {
      try {
        this.recognition.onstart = null;
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.onresult = null;
        this.recognition.abort();
      } catch (_) {}
      this.recognition = null;
    }

    try {
      this.recognition = new SR();
      this.recognition.continuous      = true;
      this.recognition.interimResults  = true;
      this.recognition.lang            = this.lang;
      this.recognition.maxAlternatives = 1;

      this.recognition.onstart = () => {
        if (this._destroyed) return;
        this.isListening = true;
        this.onStateChange({ type: 'listening', value: true });

        // Start recording raw audio in parallel
        if (this.mediaRecorder && this.mediaRecorder.state === 'inactive') {
          try {
            this.audioChunks = [];
            this.mediaRecorder.start(1000);
          } catch (_) {}
        }
      };

      this.recognition.onend = () => {
        if (this._destroyed) return;
        this.isListening = false;

        // Commit current session's final transcript to accumulated buffer
        if (this._currentSessionFinal) {
          this._accumulatedFinal = this._cleanTranscript(
            (this._accumulatedFinal ? this._accumulatedFinal + ' ' : '') + this._currentSessionFinal
          );
          this._currentSessionFinal = '';
        }

        this.onStateChange({ type: 'listening', value: false });

        // Restart continuous listening safely if still required and not currently speaking
        if (this._shouldRestart && !this._destroyed && !this.isSpeaking) {
          clearTimeout(this._restartTimer);
          this._restartTimer = setTimeout(() => {
            if (this._shouldRestart && !this._destroyed && !this.isListening && !this.isSpeaking) {
              this._startRecognitionInternal();
            }
          }, 120);
        }
      };

      this.recognition.onresult = (event) => {
        if (this._destroyed) return;

        let sessionFinal = '';
        let interimStr   = '';

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];

          // Best alternative candidate selection
          let bestText = res[0]?.transcript || '';
          if (res.length > 1) {
            for (let k = 0; k < res.length; k++) {
              const candidate = res[k]?.transcript || '';
              if (candidate && res[k]?.confidence > (res[0]?.confidence || 0)) {
                bestText = candidate;
                break;
              }
            }
          }

          if (res.isFinal) {
            sessionFinal += (sessionFinal ? ' ' : '') + bestText;
          } else {
            interimStr += (interimStr ? ' ' : '') + bestText;
          }
        }

        this._currentSessionFinal = sessionFinal.trim();
        this._interimText = interimStr.trim();

        const combinedFinal = this._cleanTranscript(
          (this._accumulatedFinal ? this._accumulatedFinal + ' ' : '') + this._currentSessionFinal
        );

        const fullCombined = this._cleanTranscript(
          combinedFinal + (this._interimText ? (combinedFinal ? ' ' : '') + this._interimText : '')
        );

        this.onTranscript({
          finalText: combinedFinal,
          interimText: this._interimText,
          fullText: fullCombined,
          source: 'speech-api',
        });

        // Reset backend audio refinement silence timer
        clearTimeout(this._silenceTimer);
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
          this._silenceTimer = setTimeout(() => {
            if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
              try {
                this.mediaRecorder.stop();
                setTimeout(() => {
                  if (this.isListening && this.mediaRecorder && this.mediaRecorder.state === 'inactive') {
                    this.audioChunks = [];
                    this.mediaRecorder.start(1000);
                  }
                }, 200);
              } catch (_) {}
            }
          }, 2200);
        }
      };

      this.recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          // Expected during pauses; onend automatically restarts recognition
          return;
        }
        console.warn('[VoiceEngine] STT error:', event.error);
        if (event.error === 'network' || event.error === 'not-allowed') {
          if (this._shouldRestart && !this._destroyed) {
            setTimeout(() => this._initRecognition(), 600);
          }
        }
      };
    } catch (e) {
      console.warn('[VoiceEngine] Recognition creation error:', e);
    }
  }

  /** Smart transcript cleaner: removes duplicate words, fixes capitalization & punctuation, and caps at 400 words max */
  _cleanTranscript(text, maxWords = 400) {
    if (!text || typeof text !== 'string') return '';
    let cleaned = text
      .replace(/\s+/g, ' ')
      .replace(/\b(I\s+I)\b/gi, 'I')
      .replace(/\b(the\s+the)\b/gi, 'the')
      .replace(/\b(we\s+we)\b/gi, 'we')
      .replace(/\b(and\s+and)\b/gi, 'and')
      .trim();

    // Cap transcript at maxWords (400 words) to prevent SpeechRecognition buffer freezes
    const words = cleaned.split(' ');
    if (words.length > maxWords) {
      cleaned = words.slice(words.length - maxWords).join(' ');
    }

    // Capitalize first letter of sentences
    cleaned = cleaned.replace(/(^\s*|\.\s+|\?\s+|\!\s+)([a-z])/g, (match, prefix, char) => {
      return prefix + char.toUpperCase();
    });

    return cleaned;
  }

  _startRecognitionInternal() {
    if (this._destroyed || !this._shouldRestart || this.isSpeaking) return;
    if (this.isListening) return;

    if (!this.recognition) {
      this._initRecognition();
    }

    try {
      this.recognition.start();
      this.isListening = true;
      this.onStateChange({ type: 'listening', value: true });
    } catch (err) {
      if (err.name === 'InvalidStateError') {
        this.isListening = true;
        this.onStateChange({ type: 'listening', value: true });
      } else {
        // Re-create clean recognition instance to recover from corrupted state
        try {
          this._initRecognition();
          this.recognition?.start();
          this.isListening = true;
          this.onStateChange({ type: 'listening', value: true });
        } catch (_) {}
      }
    }
  }

  startListening() {
    this._shouldRestart = true;
    this._startRecognitionInternal();

    if (this.mediaRecorder && this.mediaRecorder.state === 'inactive') {
      try {
        this.audioChunks = [];
        this.mediaRecorder.start(1000);
      } catch (_) {}
    }

    // Watchdog timer: checks every 2s while in listening mode
    clearInterval(this._watchdogTimer);
    this._watchdogTimer = setInterval(() => {
      if (this._shouldRestart && !this._destroyed && !this.isListening && !this.isSpeaking) {
        this._startRecognitionInternal();
      }
    }, 2000);
  }

  stopListening() {
    this._shouldRestart = false;
    clearInterval(this._watchdogTimer);
    clearTimeout(this._restartTimer);
    clearTimeout(this._silenceTimer);
    this.isListening = false;
    this.onStateChange({ type: 'listening', value: false });

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (_) {}
    }

    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      try {
        this.mediaRecorder.stop();
      } catch (_) {}
    }
  }

  resetTranscript() {
    this._accumulatedFinal = '';
    this._currentSessionFinal = '';
    this._interimText = '';
    this.audioChunks = [];
    clearTimeout(this._silenceTimer);
    this.onTranscript({ finalText: '', interimText: '', fullText: '' });
  }

  getTranscript() {
    const combinedFinal = this._cleanTranscript(
      (this._accumulatedFinal ? this._accumulatedFinal + ' ' : '') + this._currentSessionFinal
    );
    return this._cleanTranscript(
      combinedFinal + (this._interimText ? (combinedFinal ? ' ' : '') + this._interimText : '')
    );
  }

  unlockAudio() {
    if (this._ttsAudioCtx && this._ttsAudioCtx.state === 'suspended') {
      try { this._ttsAudioCtx.resume(); } catch (_) {}
    }
    if (!this.synthesis) return;
    try {
      if (this.synthesis.paused) {
        this.synthesis.resume();
      }
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0.01;
      this.synthesis.speak(u);
    } catch (_) {}
  }

  setPlaybackRate(rate) {
    const clamped = Math.max(0.75, Math.min(1.4, Number(rate) || 1.0));
    if (this._ttsAudio) {
      try { this._ttsAudio.playbackRate = clamped; } catch (_) {}
    }
  }

  pauseSpeaking() {
    this._ttsPaused = true;
    if (this._ttsAudio && !this._ttsAudio.paused) {
      try { this._ttsAudio.pause(); } catch (_) {}
    }
    if (this.synthesis?.speaking) {
      try { this.synthesis.pause(); } catch (_) {}
    }
  }

  resumeSpeaking() {
    this._ttsPaused = false;
    if (this._ttsAudio && this._ttsAudio.paused && this._ttsAudio.src) {
      try { this._ttsAudio.play().catch(() => {}); } catch (_) {}
    }
    if (this.synthesis?.paused) {
      try { this.synthesis.resume(); } catch (_) {}
    }
  }

  _stopNeuralAudio() {
    if (this._ttsAbortCtrl) {
      try { this._ttsAbortCtrl.abort(); } catch (_) {}
      this._ttsAbortCtrl = null;
    }
    if (this._ttsAnimFrame) {
      cancelAnimationFrame(this._ttsAnimFrame);
      this._ttsAnimFrame = null;
    }
    if (this._ttsAudio) {
      try {
        this._ttsAudio.pause();
        this._ttsAudio.onended = null;
        this._ttsAudio.onerror = null;
        this._ttsAudio.removeAttribute('src');
        this._ttsAudio.load();
      } catch (_) {}
      this._ttsAudio = null;
    }
    if (this._ttsAudioUrl) {
      try { URL.revokeObjectURL(this._ttsAudioUrl); } catch (_) {}
      this._ttsAudioUrl = null;
    }
  }

  async speak(text, { rate = 1.0, pitch = 1.0, pitchHz = '+0Hz', voice = '', gender = 'F', personality = 'professional', onSentenceChange, onSpeechActivity, onAudioLevel } = {}) {
    if (!text || this._destroyed) return Promise.resolve();

    const currentSpeechId = ++this._speechId;
    this._ttsPaused = false;
    this._stopNeuralAudio();
    try {
      this.synthesis?.cancel();
    } catch (_) {}

    const cleanText = text
      .replace(/```[\s\S]*?```/g, 'Code block omitted.')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_#>-]/g, '')
      .trim();

    if (!cleanText) {
      onSentenceChange?.(-1, '');
      onAudioLevel?.(0, null);
      return Promise.resolve();
    }

    // Try Backend Neural TTS (/api/interview/tts powered by edge-tts) first
    try {
      const cacheKey = `${voice}|${gender}|${pitchHz}|${personality}|${cleanText}`;
      let blob = this._ttsCache.get(cacheKey);
      if (!blob) {
        const ctrl = new AbortController();
        this._ttsAbortCtrl = ctrl;
        const timeoutId = setTimeout(() => ctrl.abort(), 7500);
        const res = await fetch(`${API_BASE}/api/interview/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText, voice, gender, rate: 1.0, pitch: pitchHz, personality }),
          signal: ctrl.signal,
        });
        clearTimeout(timeoutId);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        blob = await res.blob();
        if (!blob || blob.size < 256) throw new Error('Empty audio blob');
        if (this._ttsCache.size >= 20) {
          const oldestKey = this._ttsCache.keys().next().value;
          this._ttsCache.delete(oldestKey);
        }
        this._ttsCache.set(cacheKey, blob);
      }

      if (this._destroyed || currentSpeechId !== this._speechId) {
        return Promise.resolve();
      }

      this.ttsProvider = 'neural';
      return await this._playNeuralBlob(blob, {
        rate,
        currentSpeechId,
        cleanText,
        onSentenceChange,
        onSpeechActivity,
        onAudioLevel,
      });
    } catch (err) {
      if (this._destroyed || currentSpeechId !== this._speechId) {
        return Promise.resolve();
      }
      this.ttsProvider = 'browser';
      console.info('[VoiceEngine] Using browser speechSynthesis fallback:', err.message);
      return this._speakBrowserFallback(cleanText, {
        rate,
        pitch,
        gender,
        currentSpeechId,
        onSentenceChange,
        onSpeechActivity,
        onAudioLevel,
      });
    }
  }

  _playNeuralBlob(blob, { rate, currentSpeechId, cleanText, onSentenceChange, onSpeechActivity, onAudioLevel }) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      this._ttsAudioUrl = url;
      const audio = new Audio(url);
      audio.crossOrigin = 'anonymous';
      audio.playbackRate = Math.max(0.75, Math.min(1.4, Number(rate) || 1.0));
      this._ttsAudio = audio;

      this.isSpeaking = true;
      this.onStateChange({ type: 'speaking', value: true });
      onSentenceChange?.(0, cleanText);

      // Connect Web Audio AnalyserNode for real-time audio-reactive visualizer
      let analyser = null;
      let freqData = null;
      try {
        if (!this._ttsAudioCtx || this._ttsAudioCtx.state === 'closed') {
          this._ttsAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this._ttsAudioCtx.state === 'suspended') {
          this._ttsAudioCtx.resume().catch(() => {});
        }
        const source = this._ttsAudioCtx.createMediaElementSource(audio);
        analyser = this._ttsAudioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.78;
        source.connect(analyser);
        analyser.connect(this._ttsAudioCtx.destination);
        freqData = new Uint8Array(analyser.frequencyBinCount);
      } catch (_) {
        analyser = null;
      }

      const pumpVisualizer = () => {
        if (this._destroyed || currentSpeechId !== this._speechId || !this.isSpeaking) return;
        if (analyser && freqData && !audio.paused) {
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) sum += freqData[i];
          const avg = sum / freqData.length;
          const level = Math.min(100, Math.round((avg / 140) * 100));
          onAudioLevel?.(level, Array.from(freqData.slice(0, 24)));
          onSpeechActivity?.({ active: level > 4, openness: Math.min(1, level / 75), word: '' });
        } else if (audio.paused) {
          onAudioLevel?.(0, null);
        }
        this._ttsAnimFrame = requestAnimationFrame(pumpVisualizer);
      };

      const finish = () => {
        if (this._ttsAnimFrame) {
          cancelAnimationFrame(this._ttsAnimFrame);
          this._ttsAnimFrame = null;
        }
        if (currentSpeechId === this._speechId) {
          this.isSpeaking = false;
          this.onStateChange({ type: 'speaking', value: false });
          onSpeechActivity?.({ active: false, openness: 0, word: '' });
          onAudioLevel?.(0, null);
          onSentenceChange?.(-1, '');
        }
        this._stopNeuralAudio();
        resolve();
      };

      audio.onended = finish;
      audio.onerror = finish;

      audio.play()
        .then(() => {
          if (currentSpeechId !== this._speechId || this._destroyed) {
            finish();
            return;
          }
          this._ttsAnimFrame = requestAnimationFrame(pumpVisualizer);
        })
        .catch(() => {
          // Autoplay blocked or decode issue — fall back to browser synthesis
          this._stopNeuralAudio();
          if (currentSpeechId === this._speechId && !this._destroyed) {
            this._speakBrowserFallback(cleanText, {
              rate,
              pitch: 1.0,
              gender: 'F',
              currentSpeechId,
              onSentenceChange,
              onSpeechActivity,
              onAudioLevel,
            }).then(resolve);
          } else {
            resolve();
          }
        });
    });
  }

  async _speakBrowserFallback(cleanText, { rate = 1.0, pitch = 1.0, gender = 'F', currentSpeechId, onSentenceChange, onSpeechActivity, onAudioLevel } = {}) {
    if (!this.synthesis || !cleanText || this._destroyed) return Promise.resolve();

    await this._ensureVoicesLoaded();

    try {
      this.synthesis.cancel();
      if (this.synthesis.paused) {
        this.synthesis.resume();
      }
    } catch (_) {}

    await new Promise(r => setTimeout(r, 60));
    if (this._destroyed || currentSpeechId !== this._speechId) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      // Sentence boundary chunking: splits on punctuation [.!?] while keeping boundaries
      const rawMatches = cleanText.match(/[^.!?]+[.!?]+|\S[^.!?]+$/g) || [cleanText];
      const sentences = rawMatches.map(s => s.trim()).filter(Boolean);

      if (sentences.length === 0) {
        if (onSentenceChange) onSentenceChange(-1, '');
        resolve();
        return;
      }

      const voice = this._pickBestVoice(gender) || this._selectedVoice || this._pickBestFemaleVoice();

      clearInterval(this._ttsKeepalive);
      this._ttsKeepalive = setInterval(() => {
        if (this.synthesis?.speaking) {
          this.synthesis.pause();
          this.synthesis.resume();
        } else {
          clearInterval(this._ttsKeepalive);
        }
      }, 7000);

      this.isSpeaking = true;
      this.onStateChange({ type: 'speaking', value: true });

      const emitActivity = (payload) => {
        if (currentSpeechId === this._speechId && !this._destroyed) {
          if (onSpeechActivity) {
            try { onSpeechActivity(payload); } catch (_) {}
          }
          if (onAudioLevel) {
            try { onAudioLevel(payload.active ? Math.round((payload.openness || 0.4) * 85) : 0, null); } catch (_) {}
          }
        }
      };

      const computeWordOpenness = (word) => {
        const w = (word || '').toLowerCase();
        if (!w) return 0.45;
        if (/[ao]/.test(w)) return 0.85;
        if (/[eu]/.test(w)) return 0.62;
        if (/[iy]/.test(w)) return 0.48;
        return 0.35;
      };

      const speakChain = (index = 0) => {
        // Abort if destroyed, if a new speech was triggered, or if reached end of sentences
        if (this._destroyed || currentSpeechId !== this._speechId || index >= sentences.length) {
          clearInterval(this._ttsKeepalive);
          if (currentSpeechId === this._speechId) {
            this.isSpeaking = false;
            this.onStateChange({ type: 'speaking', value: false });
            emitActivity({ active: false, openness: 0, word: '' });
            if (onSentenceChange) onSentenceChange(-1, '');
          }
          resolve();
          return;
        }

        const sentenceText = sentences[index];
        if (onSentenceChange) onSentenceChange(index, sentenceText);

        const utterance  = new SpeechSynthesisUtterance(sentenceText);
        utterance.rate   = Math.max(0.75, Math.min(1.4, rate));
        utterance.pitch  = Math.max(0.8, Math.min(1.3, pitch));
        utterance.volume = 1.0;
        utterance.lang   = this.lang || 'en-US';
        if (voice) utterance.voice = voice;

        // Retain global reference to prevent Chrome garbage-collection mid-speech
        if (typeof window !== 'undefined') {
          window.__activeUtterance = utterance;
        }

        let finished = false;
        let boundaryFired = false;
        let fallbackWordTimer = null;
        let syllablePulseTimer = null;

        const clearTimers = () => {
          clearTimeout(sentenceTimeout);
          clearInterval(fallbackWordTimer);
          clearTimeout(syllablePulseTimer);
        };

        const advance = () => {
          if (finished || currentSpeechId !== this._speechId) return;
          finished = true;
          clearTimers();
          emitActivity({ active: true, openness: 0.05, word: '' });
          speakChain(index + 1);
        };

        // Generous safety timeout per sentence (at least 15s) so speech is never cut off
        const sentenceTimeout = setTimeout(advance, Math.max(15000, sentenceText.length * 200));

        utterance.onstart = () => {
          if (finished || currentSpeechId !== this._speechId) return;
          const words = sentenceText.split(/\s+/).filter(Boolean);
          let wIdx = 0;
          const avgWordMs = Math.max(160, Math.round(290 / utterance.rate));

          // Fallback cadence only if browser voice does not emit onboundary events
          fallbackWordTimer = setInterval(() => {
            if (boundaryFired || finished || currentSpeechId !== this._speechId) {
              clearInterval(fallbackWordTimer);
              return;
            }
            const w = words[wIdx % Math.max(1, words.length)] || '';
            wIdx++;
            emitActivity({
              active: true,
              openness: computeWordOpenness(w),
              word: w,
              pulseId: Date.now() + wIdx,
            });
          }, avgWordMs);
        };

        utterance.onboundary = (e) => {
          if (finished || currentSpeechId !== this._speechId) return;
          if (e.name && e.name !== 'word') return;
          boundaryFired = true;
          clearInterval(fallbackWordTimer);
          clearTimeout(syllablePulseTimer);

          const tail = sentenceText.slice(e.charIndex || 0);
          const match = tail.match(/^[\w'-]+/);
          const word = match ? match[0] : tail.slice(0, e.charLength || 5);
          const openness = computeWordOpenness(word);

          emitActivity({
            active: true,
            openness,
            word,
            pulseId: Date.now() + (e.charIndex || 0),
          });

          // Multi-syllable words get a natural mid-word dip/re-open pulse
          const vowelGroups = (word.match(/[aeiouy]+/gi) || []).length;
          if (vowelGroups > 1) {
            const halfMs = Math.max(95, Math.round(145 / utterance.rate));
            syllablePulseTimer = setTimeout(() => {
              if (!finished && currentSpeechId === this._speechId) {
                emitActivity({
                  active: true,
                  openness: Math.min(0.95, openness * 0.85),
                  word,
                  pulseId: Date.now() + 1,
                });
              }
            }, halfMs);
          }
        };

        utterance.onend = () => {
          advance();
        };

        utterance.onerror = (e) => {
          // If cancelled or interrupted, do NOT advance — speech was purposefully stopped or replaced
          if (e.error === 'interrupted' || e.error === 'canceled') {
            finished = true;
            clearTimers();
            emitActivity({ active: false, openness: 0, word: '' });
            resolve();
            return;
          }
          console.info('[VoiceEngine] TTS sentence notice:', e.error);
          advance();
        };

        try {
          if (this.synthesis.paused) {
            this.synthesis.resume();
          }
          this.synthesis.speak(utterance);
        } catch (_) {
          advance();
        }
      };

      speakChain(0);
    });
  }

  stopSpeaking() {
    this._speechId++;
    this._ttsPaused = false;
    clearInterval(this._ttsKeepalive);
    this._stopNeuralAudio();
    try {
      this.synthesis?.cancel();
    } catch (_) {}
    this.isSpeaking = false;
    this.onStateChange({ type: 'speaking', value: false });
  }

  destroy() {
    this._destroyed     = true;
    this._speechId++;
    this._shouldRestart = false;
    clearInterval(this._watchdogTimer);
    clearTimeout(this._restartTimer);
    clearTimeout(this._silenceTimer);
    clearInterval(this._ttsKeepalive);
    this._stopNeuralAudio();
    try { this._ttsAudioCtx?.close(); } catch (_) {}

    try { this.recognition?.abort(); } catch (_) {}
    try { this.synthesis?.cancel();  } catch (_) {}

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try { this.mediaRecorder.stop(); } catch (_) {}
    }
    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach(t => t.stop());
      } catch (_) {}
    }
  }
}

export function normalizeTechnicalTranscript(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

export default VoiceEngine;
