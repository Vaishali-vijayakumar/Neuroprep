import React, { useState, useEffect, useRef } from 'react';
import { Mic, Square, Volume2, ArrowLeft, Sparkles } from 'lucide-react';
import { HR_QUESTIONS, HR_SCENARIOS, RECOVERY_SCENARIOS } from '../../../data/neurospeakData';
import { VoiceEngine } from '../../neroprep/engines/VoiceEngine';
import { sendHRTurnAPI, saveNeuroSpeakAttempt } from '../neurospeakApi';

export default function HRCommunicationModule({ mode = 'hr_sim', userEmail, track, onBack, onComplete }) {
  const isRecovery = mode === 'comm_recovery';
  const [stage, setStage] = useState('intro'); // 'intro' | 'live' | 'result'
  const [qIdx, setQIdx] = useState(0);
  const [currentPrompt, setCurrentPrompt] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [turns, setTurns] = useState([]);
  const [busy, setBusy] = useState(false);

  const voiceRef = useRef(null);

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

  const startSession = () => {
    const first = isRecovery
      ? `${RECOVERY_SCENARIOS[0].situation} (Goal: ${RECOVERY_SCENARIOS[0].goal})`
      : HR_QUESTIONS[0];
    setCurrentPrompt(first);
    setTurns([]);
    setTranscript('');
    setInterim('');
    setQIdx(0);
    setStage('live');
    voiceRef.current?.speak?.(first, { rate: 1.0, gender: 'F' });
  };

  const toggleMic = async () => {
    if (isRecording) {
      setIsRecording(false);
      try { voiceRef.current?.stopListening?.(); } catch (_) {}
    } else {
      try {
        await navigator.mediaDevices?.getUserMedia({ audio: true });
        voiceRef.current?.resetTranscript?.();
        voiceRef.current?.startListening?.();
        setIsRecording(true);
      } catch (_) {}
    }
  };

  const submitAnswer = async () => {
    const ans = [transcript, interim].filter(Boolean).join(' ').trim();
    if (!ans || busy) return;
    if (isRecording) {
      setIsRecording(false);
      try { voiceRef.current?.stopListening?.(); } catch (_) {}
    }
    setBusy(true);
    const res = await sendHRTurnAPI({
      question: currentPrompt,
      answer: ans,
      history: turns,
      track,
      is_recovery: isRecovery,
    });
    const nextTurns = [...turns, { question: currentPrompt, answer: ans, ...res }];
    setTurns(nextTurns);
    setTranscript('');
    setInterim('');
    setBusy(false);

    if (nextTurns.length >= 3) {
      const avg = Math.round(nextTurns.reduce((s, t) => s + (t.score || 75), 0) / nextTurns.length);
      setStage('result');
      await saveNeuroSpeakAttempt({
        user_email: userEmail,
        module_id: mode,
        module_name: isRecovery ? 'Interview Communication Recovery' : 'HR Communication Simulator',
        score: avg,
        difficulty: 'Intermediate',
        track,
        metrics: { turns: nextTurns.length },
        day_completed: isRecovery ? undefined : 6,
      });
      onComplete?.();
    } else {
      const nextQ = isRecovery
        ? `${RECOVERY_SCENARIOS[(qIdx + 1) % RECOVERY_SCENARIOS.length].situation} (Goal: ${RECOVERY_SCENARIOS[(qIdx + 1) % RECOVERY_SCENARIOS.length].goal})`
        : (res.follow_up_question || HR_QUESTIONS[(qIdx + 1) % HR_QUESTIONS.length]);
      setQIdx((i) => i + 1);
      setCurrentPrompt(nextQ);
      voiceRef.current?.speak?.(nextQ, { rate: 1.0, gender: 'F' });
    }
  };

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '880px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">{isRecovery ? 'Special • Interview Communication Recovery' : 'Module 07 • HR Communication Simulator'}</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>
            {isRecovery ? 'Interview Communication Recovery' : 'HR Communication Simulator'}
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>
            {isRecovery
              ? 'Train to handle tricky moments: asking for clarification politely, admitting knowledge gaps constructively, and recovering smoothly after losing your train of thought.'
              : 'Practice core HR & behavioral questions with voice responses, adaptive follow-ups, live transcription, and improved answer suggestions.'}
          </p>
          {!isRecovery && (
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Includes core HR questions & scenarios: {HR_SCENARIOS.slice(0, 3).join(' • ')}
            </div>
          )}
          <button type="button" onClick={startSession} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '11px 24px' }}>
            Start 3-Turn Voice Session
          </button>
        </div>
      )}

      {stage === 'live' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#FCF9F6', border: '1.5px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--btn-sage)' }}>Turn {turns.length + 1} of 3 • Maya (HR Coach)</span>
              <button type="button" onClick={() => voiceRef.current?.speak?.(currentPrompt, { rate: 1.0, gender: 'F' })} className="btn-secondary-spec" style={{ padding: '4px 10px', fontSize: '11.5px' }}>
                <Volume2 size={12} style={{ verticalAlign: 'middle' }} /> Replay
              </button>
            </div>
            <div style={{ fontSize: '16.5px', fontWeight: 600, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
              "{currentPrompt}"
            </div>
          </div>

          {turns.length > 0 && (
            <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: '#EAECE8', fontSize: '13px' }}>
              <div><strong>Previous Feedback:</strong> {turns[turns.length - 1].feedback}</div>
              <div style={{ marginTop: '4px', color: 'var(--btn-sage)' }}>
                <Sparkles size={12} style={{ verticalAlign: 'middle' }} /> <strong>Suggested Polish:</strong> {turns[turns.length - 1].improved_answer}
              </div>
            </div>
          )}

          <textarea
            value={[transcript, interim].filter(Boolean).join(' ')}
            onChange={(e) => { setTranscript(e.target.value); setInterim(''); }}
            placeholder="Speak your response or type here..."
            rows={4}
            style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6', fontSize: '14px' }}
          />

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <button type="button" onClick={toggleMic} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 18px' }}>
              {isRecording ? <Square size={14} color="var(--accent-terracotta)" /> : <Mic size={14} />}
              {isRecording ? 'Stop Mic' : 'Start Mic'}
            </button>
            <button type="button" onClick={submitAnswer} disabled={busy} className="btn-primary-spec" style={{ padding: '9px 22px' }}>
              {busy ? 'Evaluating...' : 'Submit & Continue'}
            </button>
          </div>
        </div>
      )}

      {stage === 'result' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '16px', borderRadius: '14px', backgroundColor: '#EAECE8' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>Session Average Score</div>
            <div style={{ fontSize: '28px', fontWeight: 800 }}>
              {Math.round(turns.reduce((s, t) => s + (t.score || 75), 0) / Math.max(1, turns.length))}/100
            </div>
          </div>
          {turns.map((t, i) => (
            <div key={i} style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '13px' }}>
              <div style={{ fontWeight: 700 }}>Q{i + 1}: {t.question}</div>
              <div style={{ marginTop: '4px' }}><strong>Your Answer:</strong> {t.answer}</div>
              <div style={{ marginTop: '4px', color: 'var(--btn-sage)' }}><strong>Improved Suggestion:</strong> {t.improved_answer}</div>
            </div>
          ))}
          <button type="button" onClick={onBack} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '10px 22px' }}>
            Back to Dashboard
          </button>
        </div>
      )}
    </div>
  );
}
