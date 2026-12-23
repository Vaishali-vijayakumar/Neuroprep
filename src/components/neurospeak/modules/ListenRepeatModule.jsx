import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Mic, Square, ArrowLeft, Lock } from 'lucide-react';
import { LISTEN_REPEAT_SENTENCES } from '../../../data/neurospeakData';
import { VoiceEngine } from '../../neroprep/engines/VoiceEngine';
import { evaluateSpeechAPI, saveNeuroSpeakAttempt } from '../neurospeakApi';

export default function ListenRepeatModule({ userEmail, track, onBack, onComplete }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'practice' | 'result'
  const [difficulty, setDifficulty] = useState('Beginner');
  const [strictMode, setStrictMode] = useState(false);
  const [idx, setIdx] = useState(0);
  const [playCount, setPlayCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null);
  const [evaluating, setEvaluating] = useState(false);

  const voiceRef = useRef(null);
  const sentences = LISTEN_REPEAT_SENTENCES[difficulty] || LISTEN_REPEAT_SENTENCES.Beginner;
  const sentence = sentences[idx % sentences.length];

  useEffect(() => {
    voiceRef.current = new VoiceEngine({
      lang: 'en-US',
      onTranscript: ({ fullText, finalText, interimText }) => {
        const t = (fullText || finalText || '').trim();
        if (t) setTranscript(t);
        setInterim(interimText || '');
      },
    });
    return () => { try { voiceRef.current?.destroy(); } catch (_) {} };
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  const playSentence = async () => {
    if (strictMode && playCount >= 1) return;
    setIsPlaying(true);
    setPlayCount((c) => c + 1);
    await voiceRef.current?.speak?.(sentence, { rate: 1.0, gender: 'F' });
    setIsPlaying(false);
  };

  const startExercise = () => {
    setTranscript('');
    setInterim('');
    setResult(null);
    setPlayCount(0);
    setElapsed(0);
    setStage('practice');
  };

  const startMic = async () => {
    try {
      await navigator.mediaDevices?.getUserMedia({ audio: true });
      voiceRef.current?.resetTranscript?.();
      voiceRef.current?.startListening?.();
      setIsRecording(true);
    } catch (_) {}
  };

  const stopMic = () => {
    setIsRecording(false);
    try { voiceRef.current?.stopListening?.(); } catch (_) {}
  };

  const handleSubmit = async () => {
    stopMic();
    setEvaluating(true);
    const spoken = [transcript, interim].filter(Boolean).join(' ').trim();
    const res = await evaluateSpeechAPI({
      mode: 'listen_repeat',
      reference_text: sentence,
      transcript: spoken,
      duration_seconds: Math.max(3, elapsed),
      difficulty,
      track,
    });
    setResult(res);
    setStage('result');
    setEvaluating(false);

    await saveNeuroSpeakAttempt({
      user_email: userEmail,
      module_id: 'listen_repeat',
      module_name: 'Listen & Repeat',
      score: res.overall_score,
      difficulty,
      track,
      transcript: spoken,
      metrics: res.metrics,
      weaknesses: res.weaknesses || [],
      day_completed: 3,
    });
    onComplete?.();
  };

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '840px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">Module 02 • Listen & Repeat</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--main-heading)', margin: 0 }}>
            Listen & Repeat Test
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>
            Listen carefully to the AI audio sentence and repeat it verbatim. Evaluates auditory memory, missing/extra words, and word order.
          </p>

          <div>
            <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '8px' }}>Difficulty</label>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {['Beginner', 'Intermediate', 'Advanced'].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => { setDifficulty(lvl); setIdx(0); }}
                  style={{
                    padding: '9px 16px', borderRadius: '10px', fontWeight: 700, fontSize: '13px', cursor: 'pointer',
                    border: `1.5px solid ${difficulty === lvl ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                    backgroundColor: difficulty === lvl ? 'var(--btn-sage)' : '#FCF9F6',
                    color: difficulty === lvl ? '#FFFFFF' : 'var(--main-heading)',
                  }}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 600, cursor: 'pointer' }}>
            <input type="checkbox" checked={strictMode} onChange={(e) => setStrictMode(e.target.checked)} />
            Strict Assessment Mode (Single audio playback only, no replay)
          </label>

          <button type="button" onClick={startExercise} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '11px 24px' }}>
            Begin Listening Test
          </button>
        </div>
      )}

      {stage === 'practice' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--main-heading)' }}>
                Sentence {idx + 1} ({difficulty})
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {strictMode ? 'Strict Mode: 1 playback allowed' : 'Practice Mode: Replay allowed'}
              </div>
            </div>
            <button
              type="button"
              onClick={playSentence}
              disabled={isPlaying || (strictMode && playCount >= 1)}
              className="btn-primary-spec"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 18px', opacity: (strictMode && playCount >= 1) ? 0.55 : 1 }}
            >
              {strictMode && playCount >= 1 ? <Lock size={14} /> : <Volume2 size={15} />}
              {isPlaying ? 'Playing...' : strictMode && playCount >= 1 ? 'Replay Locked' : playCount === 0 ? 'Play Sentence' : 'Replay Sentence'}
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {!isRecording ? (
              <button type="button" onClick={startMic} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 18px' }}>
                <Mic size={14} /> Record Repetition
              </button>
            ) : (
              <button type="button" onClick={stopMic} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 18px', color: 'var(--accent-terracotta)', borderColor: 'var(--accent-terracotta)' }}>
                <Square size={14} /> Stop ({elapsed}s)
              </button>
            )}
            <button type="button" onClick={handleSubmit} disabled={evaluating} className="btn-primary-spec" style={{ padding: '9px 20px' }}>
              {evaluating ? 'Checking...' : 'Submit Repetition'}
            </button>
          </div>

          <textarea
            value={[transcript, interim].filter(Boolean).join(' ')}
            onChange={(e) => { setTranscript(e.target.value); setInterim(''); }}
            placeholder="Your spoken repetition will appear here..."
            rows={3}
            style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6', fontSize: '14px' }}
          />
        </div>
      )}

      {stage === 'result' && result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '16px', borderRadius: '14px', backgroundColor: '#EAECE8', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>Repetition Accuracy</div>
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--main-heading)' }}>{result.overall_score}%</div>
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>
              Word Order Match: {result.diff?.order_score ?? result.overall_score}%
            </div>
          </div>

          <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '13.5px' }}>
            <div><strong>Original Sentence:</strong> "{sentence}"</div>
            <div style={{ marginTop: '6px' }}><strong>Your Repetition:</strong> "{transcript || '(None)'}"</div>
            {result.diff?.skipped?.length > 0 && <div style={{ marginTop: '6px', color: 'var(--accent-terracotta)' }}><strong>Missing Words:</strong> {result.diff.skipped.join(', ')}</div>}
            {result.diff?.extra?.length > 0 && <div style={{ marginTop: '4px', color: 'var(--accent-terracotta)' }}><strong>Extra Words:</strong> {result.diff.extra.join(', ')}</div>}
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" onClick={() => { setIdx((i) => i + 1); startExercise(); }} className="btn-primary-spec" style={{ padding: '10px 20px' }}>
              Next Sentence
            </button>
            <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ padding: '10px 20px' }}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
