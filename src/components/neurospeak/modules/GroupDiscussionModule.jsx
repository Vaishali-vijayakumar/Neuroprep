import React, { useState, useEffect, useRef } from 'react';
import { Mic, Square, Send, ArrowLeft, Users, Volume2 } from 'lucide-react';
import { GD_TOPICS, GD_PARTICIPANTS } from '../../../data/neurospeakData';
import { VoiceEngine } from '../../neroprep/engines/VoiceEngine';
import { sendGDTurnAPI, saveNeuroSpeakAttempt } from '../neurospeakApi';

export default function GroupDiscussionModule({ userEmail, track, onBack, onComplete }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'live' | 'result'
  const [topic, setTopic] = useState(GD_TOPICS[0]);
  const [history, setHistory] = useState([]);
  const [roundNum, setRoundNum] = useState(1);
  const [input, setInput] = useState('');
  const [interim, setInterim] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState(null);
  const [candidateSpeakSec, setCandidateSpeakSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [evalResult, setEvalResult] = useState(null);

  const voiceRef = useRef(null);

  useEffect(() => {
    voiceRef.current = new VoiceEngine({
      lang: 'en-US',
      onTranscript: ({ fullText, finalText, interimText }) => {
        const t = (fullText || finalText || '').trim();
        if (t) setInput(t);
        setInterim(interimText || '');
      },
    });
    return () => { try { voiceRef.current?.destroy(); } catch (_) {} };
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setCandidateSpeakSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  const startGD = () => {
    setHistory([
      {
        speaker: 'Moderator',
        role: 'GD Facilitator',
        text: `Welcome everyone. Today's topic is: "${topic}". Candidate, you may initiate the discussion.`,
      },
    ]);
    setRoundNum(1);
    setCandidateSpeakSec(0);
    setEvalResult(null);
    setStage('live');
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

  // Sequential AI participant speech — never simultaneous
  const speakSequentialTurns = async (turns) => {
    for (const t of turns) {
      setActiveSpeaker(t.speaker);
      setHistory((prev) => [...prev, t]);
      const gender = ['Priya', 'Meera'].includes(t.speaker) ? 'F' : 'M';
      await voiceRef.current?.speak?.(t.text, { rate: 1.05, gender });
    }
    setActiveSpeaker(null);
  };

  const handleSendContribution = async () => {
    const text = [input, interim].filter(Boolean).join(' ').trim();
    if (!text || busy) return;
    if (isRecording) {
      setIsRecording(false);
      try { voiceRef.current?.stopListening?.(); } catch (_) {}
    }

    const updated = [...history, { speaker: 'You', role: 'Candidate', text }];
    setHistory(updated);
    setInput('');
    setInterim('');
    setBusy(true);

    const res = await sendGDTurnAPI({
      topic,
      history: updated,
      candidate_text: text,
      round_num: roundNum,
      finalize: false,
    });
    setRoundNum((r) => r + 1);
    setBusy(false);

    if (res?.turns?.length) {
      await speakSequentialTurns(res.turns);
    }
  };

  const handleConclude = async () => {
    setBusy(true);
    try { voiceRef.current?.stopSpeaking?.(); } catch (_) {}
    const res = await sendGDTurnAPI({
      topic,
      history,
      candidate_text: input.trim(),
      round_num: roundNum,
      finalize: true,
    });
    const ev = res?.evaluation || { overall_score: 75, strengths: ['Active participation'], improvements: ['Summarize key consensus points.'] };
    setEvalResult(ev);
    setStage('result');
    setBusy(false);

    await saveNeuroSpeakAttempt({
      user_email: userEmail,
      module_id: 'group_discussion',
      module_name: 'Group Discussion Simulator',
      score: ev.overall_score,
      difficulty: 'Intermediate',
      track,
      metrics: { speaking_seconds: candidateSpeakSec, turns: history.filter((h) => h.speaker === 'You').length },
      weaknesses: ev.improvements || [],
      day_completed: 6,
    });
    onComplete?.();
  };

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '920px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">Module 05 • Group Discussion Simulator</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>AI Group Discussion Room</h2>
          <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>
            Practice campus placement GD rounds with 5 distinct AI participants. Participants speak sequentially, challenge viewpoints, and evaluate your contribution quality rather than raw speaking time.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
            {GD_PARTICIPANTS.map((p) => (
              <div key={p.name} style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--main-heading)' }}>{p.name}</div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--btn-sage)' }}>{p.personality}</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>{p.style}</div>
              </div>
            ))}
          </div>

          <div>
            <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>Select Discussion Topic</label>
            <select value={topic} onChange={(e) => setTopic(e.target.value)} style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6' }}>
              {GD_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          <button type="button" onClick={startGD} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '11px 24px' }}>
            Enter GD Room
          </button>
        </div>
      )}

      {stage === 'live' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '10px 14px', borderRadius: '10px', backgroundColor: '#EAECE8' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--main-heading)' }}><Users size={14} style={{ verticalAlign: 'middle' }} /> Topic: {topic}</span>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>
              {activeSpeaker ? `${activeSpeaker} is speaking...` : `Your Speaking Time: ${candidateSpeakSec}s`}
            </span>
          </div>

          <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
            {history.map((m, i) => (
              <div key={i} style={{
                padding: '10px 12px',
                borderRadius: '10px',
                backgroundColor: m.speaker === 'You' ? '#EAECE8' : '#FFFFFF',
                border: '1px solid var(--border-color)',
              }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: m.speaker === 'You' ? 'var(--btn-sage)' : 'var(--accent-terracotta)' }}>
                  {m.speaker} • {m.role} {activeSpeaker === m.speaker && <Volume2 size={12} style={{ verticalAlign: 'middle' }} />}
                </div>
                <div style={{ fontSize: '13.5px', marginTop: '3px', color: 'var(--main-heading)' }}>{m.text}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" onClick={toggleMic} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 14px' }}>
              {isRecording ? <Square size={14} color="var(--accent-terracotta)" /> : <Mic size={14} />}
              {isRecording ? 'Stop Mic' : 'Speak'}
            </button>
            <input
              value={[input, interim].filter(Boolean).join(' ')}
              onChange={(e) => { setInput(e.target.value); setInterim(''); }}
              placeholder="Speak or type your GD contribution..."
              style={{ flex: 1, minWidth: '220px', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6' }}
            />
            <button type="button" onClick={handleSendContribution} disabled={busy || !!activeSpeaker} className="btn-primary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 16px' }}>
              <Send size={14} /> {busy ? 'Responding...' : 'Contribute'}
            </button>
            <button type="button" onClick={handleConclude} disabled={busy} className="btn-secondary-spec" style={{ padding: '9px 16px' }}>
              Conclude & Evaluate
            </button>
          </div>
        </div>
      )}

      {stage === 'result' && evalResult && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '16px', borderRadius: '14px', backgroundColor: '#EAECE8' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>Group Discussion Score</div>
            <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--main-heading)' }}>{evalResult.overall_score}/100</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
            {['relevance', 'clarity', 'logical_reasoning', 'respectful_disagreement', 'initiation', 'summarization'].map((k) => (
              <div key={k} style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '11px', textTransform: 'capitalize', color: 'var(--text-muted)', fontWeight: 700 }}>{k.replace('_', ' ')}</div>
                <div style={{ fontSize: '16px', fontWeight: 800 }}>{evalResult[k] ?? 75}%</div>
              </div>
            ))}
          </div>
          <button type="button" onClick={onBack} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '10px 22px' }}>
            Back to Dashboard
          </button>
        </div>
      )}
    </div>
  );
}
