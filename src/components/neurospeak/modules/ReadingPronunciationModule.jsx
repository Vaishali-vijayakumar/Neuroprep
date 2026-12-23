import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Play, Square, Volume2, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { READING_PASSAGES } from '../../../data/neurospeakData';
import { VoiceEngine } from '../../neroprep/engines/VoiceEngine';
import { evaluateSpeechAPI, saveNeuroSpeakAttempt } from '../neurospeakApi';

export default function ReadingPronunciationModule({ userEmail, track, onBack, onComplete }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'prep' | 'practice' | 'result'
  const [difficulty, setDifficulty] = useState('Beginner');
  const [passageIdx, setPassageIdx] = useState(0);
  const [prepLeft, setPrepLeft] = useState(10);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [evaluating, setEvaluating] = useState(false);
  const [result, setResult] = useState(null);
  const [micError, setMicError] = useState('');

  const voiceRef = useRef(null);
  const passages = READING_PASSAGES[difficulty] || READING_PASSAGES.Beginner;
  const passage = passages[passageIdx % passages.length];

  useEffect(() => {
    voiceRef.current = new VoiceEngine({
      lang: 'en-US',
      onTranscript: ({ fullText, finalText, interimText }) => {
        const t = (fullText || finalText || '').trim();
        if (t) setTranscript(t);
        setInterim(interimText || '');
      },
    });
    return () => {
      try { voiceRef.current?.destroy(); } catch (_) {}
    };
  }, []);

  useEffect(() => {
    if (stage !== 'prep') return;
    if (prepLeft <= 0) {
      setStage('practice');
      return;
    }
    const t = setTimeout(() => setPrepLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, prepLeft]);

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  const startPrep = () => {
    setTranscript('');
    setInterim('');
    setResult(null);
    setElapsed(0);
    setPrepLeft(10);
    setMicError('');
    setStage('prep');
  };

  const startRecording = async () => {
    setMicError('');
    try {
      await navigator.mediaDevices?.getUserMedia({ audio: true });
      voiceRef.current?.resetTranscript?.();
      voiceRef.current?.startListening?.();
      setIsRecording(true);
    } catch (_) {
      setMicError('Microphone permission denied or unavailable. You can also type or edit your reading transcript below.');
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    try { voiceRef.current?.stopListening?.(); } catch (_) {}
  };

  const handleSubmit = async () => {
    stopRecording();
    setEvaluating(true);
    const finalSpoken = [transcript, interim].filter(Boolean).join(' ').trim();
    const evalRes = await evaluateSpeechAPI({
      mode: 'reading',
      reference_text: passage.text,
      transcript: finalSpoken,
      duration_seconds: Math.max(5, elapsed),
      difficulty,
      track,
    });
    setResult(evalRes);
    setStage('result');
    setEvaluating(false);

    await saveNeuroSpeakAttempt({
      user_email: userEmail,
      module_id: 'reading',
      module_name: 'Reading & Pronunciation',
      score: evalRes.overall_score,
      difficulty,
      track,
      transcript: finalSpoken,
      metrics: evalRes.metrics,
      weaknesses: evalRes.weaknesses || [],
      day_completed: 2,
    });
    onComplete?.();
  };

  const speakWord = (word) => {
    voiceRef.current?.speak?.(word, { rate: 0.85, gender: 'F' });
  };

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '880px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to Overview
        </button>
        <span className="pill-tag">Part 01 • Reading & Pronunciation</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <h2 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--main-heading)', margin: '0 0 6px 0' }}>
              Reading & Pronunciation Test
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>
              Prepare for IT placement spoken English tests. Read passages clearly at a steady pace (120–150 WPM). Regional accents are never penalized—we evaluate intelligibility, word accuracy, and completeness.
            </p>
          </div>

          <div>
            <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--main-heading)', display: 'block', marginBottom: '8px' }}>
              Select Difficulty Level
            </label>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {['Beginner', 'Intermediate', 'Advanced'].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => { setDifficulty(lvl); setPassageIdx(0); }}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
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

          <button type="button" onClick={startPrep} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '11px 24px', fontSize: '14px' }}>
            Start Reading Exercise
          </button>
        </div>
      )}

      {(stage === 'prep' || stage === 'practice') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--btn-sage)' }}>
              {stage === 'prep' ? `Preparation Time: ${prepLeft}s` : `Recording Time: ${elapsed}s`}
            </span>
            {stage === 'prep' && (
              <button type="button" onClick={() => setStage('practice')} className="btn-secondary-spec" style={{ padding: '5px 12px', fontSize: '12px' }}>
                Skip Prep
              </button>
            )}
          </div>

          <div style={{ padding: '20px', borderRadius: '14px', backgroundColor: '#FCF9F6', border: '1.5px solid var(--border-color)', fontSize: '17px', lineHeight: 1.7, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
            "{passage.text}"
          </div>

          {/* Vocabulary Pronunciation Guide */}
          {passage.vocab?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>Key Vocabulary:</span>
              {passage.vocab.map((v) => (
                <button
                  key={v.word}
                  type="button"
                  onClick={() => speakWord(v.word)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px',
                    borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: '#EAECE8',
                    fontSize: '12px', fontWeight: 600, color: 'var(--main-heading)', cursor: 'pointer',
                  }}
                  title="Listen to pronunciation"
                >
                  <Volume2 size={12} color="var(--btn-sage)" /> {v.word} <span style={{ color: 'var(--text-muted)' }}>({v.guide})</span>
                </button>
              ))}
            </div>
          )}

          {micError && (
            <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FDF6F2', border: '1px solid var(--accent-terracotta)', fontSize: '12.5px', color: 'var(--main-heading)' }}>
              {micError}
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {!isRecording ? (
              <button type="button" onClick={startRecording} className="btn-primary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 20px' }}>
                <Mic size={15} /> Start Reading Aloud
              </button>
            ) : (
              <button type="button" onClick={stopRecording} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 20px', borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}>
                <Square size={14} /> Stop Recording
              </button>
            )}
            <button type="button" onClick={handleSubmit} disabled={evaluating} className="btn-primary-spec" style={{ padding: '10px 22px' }}>
              {evaluating ? 'Reviewing...' : 'Submit Response'}
            </button>
          </div>

          <textarea
            value={[transcript, interim].filter(Boolean).join(' ')}
            onChange={(e) => { setTranscript(e.target.value); setInterim(''); }}
            placeholder="Your spoken response will appear here as text..."
            rows={4}
            style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6', fontSize: '14px' }}
          />
        </div>
      )}

      {stage === 'result' && result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '16px', borderRadius: '14px', backgroundColor: '#EAECE8' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)', textTransform: 'uppercase' }}>Reading Readiness Score</div>
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--main-heading)' }}>{result.overall_score}/100</div>
            </div>
            <div style={{ display: 'flex', gap: '16px', fontSize: '13px', fontWeight: 700 }}>
              <span>Word Accuracy: {result.diff?.accuracy ?? result.metrics?.clarity}%</span>
              <span>Speaking Pace: {result.wpm >= 110 && result.wpm <= 160 ? 'Steady' : result.wpm > 160 ? 'Fast' : 'Measured'}</span>
            </div>
          </div>

          {result.diff?.skipped?.length > 0 && (
            <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: '#FDF6F2', border: '1px solid #E6C7BA', fontSize: '13px' }}>
              <strong>Skipped / Misrecognized Words:</strong> {result.diff.skipped.join(', ')}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--btn-sage)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <CheckCircle2 size={14} /> Strengths
              </div>
              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px' }}>
                {(result.strengths || []).map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--accent-terracotta)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <AlertCircle size={14} /> Actionable Tips
              </div>
              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px' }}>
                {(result.suggestions || []).map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" onClick={() => { setPassageIdx((i) => i + 1); startPrep(); }} className="btn-primary-spec" style={{ padding: '10px 20px' }}>
              Try Next Passage
            </button>
            <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ padding: '10px 20px' }}>
              Return to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
