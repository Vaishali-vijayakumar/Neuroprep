import React, { useState, useEffect, useRef } from 'react';
import { Mic, Square, ArrowLeft, Clock } from 'lucide-react';
import { SPEAKING_TOPICS, TECH_EXPLANATION_TOPICS, IMPROMPTU_TOPICS } from '../../../data/neurospeakData';
import { VoiceEngine } from '../../neroprep/engines/VoiceEngine';
import { evaluateSpeechAPI, saveNeuroSpeakAttempt } from '../neurospeakApi';

export default function SpeakingChallengeModule({ mode = 'topic_speaking', userEmail, track, onBack, onComplete }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'prep' | 'speak' | 'result'
  const [category, setCategory] = useState('Technology');
  const [topicObj, setTopicObj] = useState(null);
  const [prepLeft, setPrepLeft] = useState(mode === 'impromptu' ? 10 : 15);
  const [speakSeconds, setSpeakSeconds] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [result, setResult] = useState(null);

  const voiceRef = useRef(null);
  const targetMin = mode === 'tech_explain' ? 60 : mode === 'impromptu' ? 60 : 60;
  const targetMax = mode === 'tech_explain' ? 90 : mode === 'impromptu' ? 60 : 120;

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
    if (stage !== 'prep') return;
    if (prepLeft <= 0) {
      beginSpeaking();
      return;
    }
    const t = setTimeout(() => setPrepLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, prepLeft]);

  useEffect(() => {
    if (stage !== 'speak' || !isRecording) return;
    const t = setInterval(() => setSpeakSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [stage, isRecording]);

  const pickTopic = () => {
    if (mode === 'tech_explain') {
      const item = TECH_EXPLANATION_TOPICS[Math.floor(Math.random() * TECH_EXPLANATION_TOPICS.length)];
      return { title: item.topic, prompt: item.prompt };
    }
    if (mode === 'impromptu') {
      const t = IMPROMPTU_TOPICS[Math.floor(Math.random() * IMPROMPTU_TOPICS.length)];
      return { title: t, prompt: `Speak spontaneously on: "${t}". Give a clear stance, 2 reasons, and a brief conclusion.` };
    }
    const list = SPEAKING_TOPICS[category] || SPEAKING_TOPICS.Technology;
    const t = list[Math.floor(Math.random() * list.length)];
    return { title: t, prompt: `Speak for 60–120 seconds on "${t}" (${category}). Structure your response with an introduction, key points, and conclusion.` };
  };

  const startPrep = () => {
    setTopicObj(pickTopic());
    setTranscript('');
    setInterim('');
    setResult(null);
    setSpeakSeconds(0);
    setPrepLeft(mode === 'impromptu' ? 10 : mode === 'tech_explain' ? 10 : 15);
    setStage('prep');
  };

  const beginSpeaking = async () => {
    setStage('speak');
    try {
      await navigator.mediaDevices?.getUserMedia({ audio: true });
      voiceRef.current?.resetTranscript?.();
      voiceRef.current?.startListening?.();
      setIsRecording(true);
    } catch (_) {
      setIsRecording(false);
    }
  };

  const stopSpeaking = () => {
    setIsRecording(false);
    try { voiceRef.current?.stopListening?.(); } catch (_) {}
  };

  const handleSubmit = async () => {
    stopSpeaking();
    setEvaluating(true);
    const spoken = [transcript, interim].filter(Boolean).join(' ').trim();
    const res = await evaluateSpeechAPI({
      mode,
      topic: topicObj?.prompt || topicObj?.title || '',
      transcript: spoken,
      duration_seconds: Math.max(5, speakSeconds),
      difficulty: 'Intermediate',
      track,
    });
    setResult(res);
    setStage('result');
    setEvaluating(false);

    const modTitle = mode === 'tech_explain'
      ? 'Technical Explanation Challenge'
      : mode === 'impromptu'
      ? 'Impromptu Speaking Challenge'
      : 'Topic-Based Speaking';

    await saveNeuroSpeakAttempt({
      user_email: userEmail,
      module_id: mode,
      module_name: modTitle,
      score: res.overall_score,
      difficulty: 'Intermediate',
      track,
      transcript: spoken,
      metrics: res.metrics,
      weaknesses: res.weaknesses || [],
      day_completed: mode === 'topic_speaking' ? 4 : undefined,
    });
    onComplete?.();
  };

  const titleMap = {
    topic_speaking: { tag: 'Part 04 • Topic-Based Speaking', heading: 'Topic-Based Speaking Practice', desc: '15 seconds to prepare followed by 60–120 seconds of structured speaking.' },
    tech_explain: { tag: 'Focused Exercise • Simple Concept Explanation', heading: 'Explain Technical Subjects Simply', desc: 'Explain core academic concepts in clear, everyday English for HR or non-technical interviewers (60–90 seconds).' },
    impromptu: { tag: 'Quick Thinking • Impromptu Speaking', heading: 'Impromptu Speaking Exercise', desc: '10 seconds to prepare and 60 seconds to speak clearly and persuasively.' },
  }[mode] || { tag: 'Speaking', heading: 'Speaking Practice', desc: '' };

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '860px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">{titleMap.tag}</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>{titleMap.heading}</h2>
          <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>{titleMap.desc}</p>

          {mode === 'topic_speaking' && (
            <div>
              <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '8px' }}>Select Topic Category</label>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {Object.keys(SPEAKING_TOPICS).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    style={{
                      padding: '8px 16px', borderRadius: '10px', fontWeight: 700, fontSize: '13px', cursor: 'pointer',
                      border: `1.5px solid ${category === cat ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                      backgroundColor: category === cat ? 'var(--btn-sage)' : '#FCF9F6',
                      color: category === cat ? '#FFFFFF' : 'var(--main-heading)',
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button type="button" onClick={startPrep} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '11px 24px' }}>
            Generate Topic & Start Timer
          </button>
        </div>
      )}

      {stage === 'prep' && topicObj && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ padding: '14px 18px', borderRadius: '12px', backgroundColor: '#FDF6F2', border: '1px solid var(--accent-terracotta)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, color: 'var(--accent-terracotta)' }}>Preparation Countdown</span>
            <span style={{ fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-code)', color: 'var(--accent-terracotta)' }}>{prepLeft}s</span>
          </div>
          <div style={{ padding: '20px', borderRadius: '14px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--main-heading)', marginBottom: '6px' }}>{topicObj.title}</div>
            <div style={{ fontSize: '14px', color: 'var(--body-text)' }}>{topicObj.prompt}</div>
          </div>
          <button type="button" onClick={beginSpeaking} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '10px 20px' }}>
            Start Speaking Now
          </button>
        </div>
      )}

      {stage === 'speak' && topicObj && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontSize: '15px', fontWeight: 700 }}>{topicObj.title}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 12px', borderRadius: '999px', backgroundColor: '#EAECE8', color: 'var(--btn-sage)', fontWeight: 700, fontSize: '13px' }}>
              <Clock size={14} /> {speakSeconds}s / {targetMin}–{targetMax}s target
            </span>
          </div>

          <textarea
            value={[transcript, interim].filter(Boolean).join(' ')}
            onChange={(e) => { setTranscript(e.target.value); setInterim(''); }}
            placeholder="Speak into your microphone... live transcription appears here."
            rows={5}
            style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6', fontSize: '14px' }}
          />

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {!isRecording ? (
              <button type="button" onClick={beginSpeaking} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 18px' }}>
                <Mic size={14} /> Resume Mic
              </button>
            ) : (
              <button type="button" onClick={stopSpeaking} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 18px', color: 'var(--accent-terracotta)' }}>
                <Square size={14} /> Pause Mic
              </button>
            )}
            <button type="button" onClick={handleSubmit} disabled={evaluating} className="btn-primary-spec" style={{ padding: '9px 22px' }}>
              {evaluating ? 'Evaluating...' : 'Finish & Evaluate'}
            </button>
          </div>
        </div>
      )}

      {stage === 'result' && result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '16px', borderRadius: '14px', backgroundColor: '#EAECE8', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>Overall Speaking Score</div>
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--main-heading)' }}>{result.overall_score}/100</div>
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>
              Pace: {result.wpm >= 110 && result.wpm <= 160 ? 'Steady' : result.wpm > 160 ? 'Fast' : 'Measured'} • Hesitation Words: {result.filler_count} • {speakSeconds}s
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px' }}>
            {Object.entries(result.metrics || {}).map(([k, v]) => (
              <div key={k} style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '11px', textTransform: 'capitalize', color: 'var(--text-muted)', fontWeight: 700 }}>{k}</div>
                <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--main-heading)' }}>{v}%</div>
              </div>
            ))}
          </div>

          <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '13.5px' }}>
            <strong>Personalized Suggestions:</strong>
            <ul style={{ margin: '6px 0 0 0', paddingLeft: '18px' }}>
              {(result.suggestions || []).map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" onClick={startPrep} className="btn-primary-spec" style={{ padding: '10px 20px' }}>New Topic</button>
            <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ padding: '10px 20px' }}>Back to Dashboard</button>
          </div>
        </div>
      )}
    </div>
  );
}
