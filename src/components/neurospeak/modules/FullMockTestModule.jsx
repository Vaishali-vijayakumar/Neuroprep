import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Clock, Mic, Square, Volume2, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  READING_PASSAGES, LISTEN_REPEAT_SENTENCES, GRAMMAR_QUESTIONS,
  SPEAKING_TOPICS, EMAIL_TASKS, HR_QUESTIONS, DEFAULT_SCORING_WEIGHTS
} from '../../../data/neurospeakData';
import { VoiceEngine } from '../../neroprep/engines/VoiceEngine';
import { evaluateSpeechAPI, evaluateEmailAPI, sendHRTurnAPI, saveNeuroSpeakAttempt } from '../neurospeakApi';

const SECTIONS = [
  { id: 'reading', title: 'Section 1: Reading & Pronunciation', minutes: 5 },
  { id: 'listen_repeat', title: 'Section 2: Listen & Repeat', minutes: 5 },
  { id: 'grammar', title: 'Section 3: Grammar & Sentence Formation', minutes: 7 },
  { id: 'topic_speaking', title: 'Section 4: Topic-Based Speaking', minutes: 5 },
  { id: 'corporate_email', title: 'Section 5: Corporate Email Writing', minutes: 8 },
  { id: 'hr_sim', title: 'Section 6: HR Communication', minutes: 10 },
];

export default function FullMockTestModule({ userEmail, track, weights = DEFAULT_SCORING_WEIGHTS, onBack, onComplete }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'active' | 'result'
  const [secIdx, setSecIdx] = useState(0);
  const [totalLeft, setTotalLeft] = useState(40 * 60);
  const [secLeft, setSecLeft] = useState(SECTIONS[0].minutes * 60);
  const [completedSections, setCompletedSections] = useState({});
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [report, setReport] = useState(null);

  // Answers per section (auto-saved)
  const [readingText, setReadingText] = useState('');
  const [listenText, setListenText] = useState('');
  const [grammarAnswers, setGrammarAnswers] = useState({});
  const [speakingText, setSpeakingText] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [hrText, setHrText] = useState('');
  const [isRecording, setIsRecording] = useState(false);

  const voiceRef = useRef(null);
  const readingRef = READING_PASSAGES.Intermediate[0].text;
  const listenRef = LISTEN_REPEAT_SENTENCES.Intermediate[0];
  const grammarSet = GRAMMAR_QUESTIONS.slice(0, 4);
  const speakingTopic = SPEAKING_TOPICS.Workplace[0];
  const emailTask = EMAIL_TASKS[1];
  const hrQuestion = HR_QUESTIONS[0];

  useEffect(() => {
    voiceRef.current = new VoiceEngine({
      lang: 'en-US',
      onTranscript: ({ fullText, finalText }) => {
        const t = (fullText || finalText || '').trim();
        if (!t) return;
        const cur = SECTIONS[secIdx]?.id;
        if (cur === 'reading') setReadingText(t);
        else if (cur === 'listen_repeat') setListenText(t);
        else if (cur === 'topic_speaking') setSpeakingText(t);
        else if (cur === 'hr_sim') setHrText(t);
      },
    });
    return () => { try { voiceRef.current?.destroy(); } catch (_) {} };
  }, [secIdx]);

  useEffect(() => {
    if (stage !== 'active') return;
    const t = setInterval(() => {
      setTotalLeft((s) => (s > 0 ? s - 1 : 0));
      setSecLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [stage]);

  // Auto-save mock draft
  useEffect(() => {
    if (stage !== 'active') return;
    try {
      localStorage.setItem('neurospeak_mock_draft', JSON.stringify({
        readingText, listenText, grammarAnswers, speakingText, emailSubject, emailBody, hrText,
      }));
    } catch (_) {}
  }, [stage, readingText, listenText, grammarAnswers, speakingText, emailSubject, emailBody, hrText]);

  const startMock = () => {
    setSecIdx(0);
    setTotalLeft(40 * 60);
    setSecLeft(SECTIONS[0].minutes * 60);
    setCompletedSections({});
    setStage('active');
  };

  const goToSection = (nextIdx) => {
    if (isRecording) {
      setIsRecording(false);
      try { voiceRef.current?.stopListening?.(); } catch (_) {}
    }
    setCompletedSections((prev) => ({ ...prev, [SECTIONS[secIdx].id]: true }));
    setSecIdx(nextIdx);
    setSecLeft(SECTIONS[nextIdx].minutes * 60);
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

  const finalizeAssessment = async () => {
    setShowConfirm(false);
    setSubmitting(true);
    if (isRecording) {
      setIsRecording(false);
      try { voiceRef.current?.stopListening?.(); } catch (_) {}
    }

    const [rEval, lEval, sEval, eEval, hEval] = await Promise.all([
      evaluateSpeechAPI({ mode: 'reading', reference_text: readingRef, transcript: readingText, duration_seconds: 35, track }),
      evaluateSpeechAPI({ mode: 'listen_repeat', reference_text: listenRef, transcript: listenText, duration_seconds: 12, track }),
      evaluateSpeechAPI({ mode: 'topic_speaking', topic: speakingTopic, transcript: speakingText, duration_seconds: 60, track }),
      evaluateEmailAPI({ category: emailTask.category, prompt: emailTask.prompt, subject: emailSubject, body: emailBody }),
      sendHRTurnAPI({ question: hrQuestion, answer: hrText, track }),
    ]);

    const gCorrect = grammarSet.filter((q) => grammarAnswers[q.id] === q.answer).length;
    const gScore = Math.round((gCorrect / grammarSet.length) * 100);

    const wSum = Object.values(weights).reduce((a, b) => a + b, 0) || 100;
    const overall = Math.round((
      gScore * (weights.grammar || 15) +
      (rEval.overall_score || 0) * (weights.pronunciation_clarity || 20) +
      (sEval.metrics?.fluency || sEval.overall_score || 0) * (weights.fluency || 20) +
      (sEval.metrics?.vocabulary || sEval.overall_score || 0) * (weights.vocabulary || 10) +
      (lEval.overall_score || 0) * (weights.listening || 15) +
      (sEval.metrics?.organization || sEval.overall_score || 0) * (weights.organization || 10) +
      (((eEval.overall_score || 0) + (hEval.score || 0)) / 2) * (weights.professional || 10)
    ) / wSum);

    const finalReport = {
      overall_score: overall,
      section_scores: {
        'Reading & Pronunciation': rEval.overall_score,
        'Listen & Repeat': lEval.overall_score,
        'Grammar & Sentence Formation': gScore,
        'Topic-Based Speaking': sEval.overall_score,
        'Corporate Email Writing': eEval.overall_score,
        'HR Communication': hEval.score,
      },
      wpm: sEval.wpm || rEval.wpm || 0,
      filler_count: (sEval.filler_count || 0) + (rEval.filler_count || 0),
      grammar_correct: `${gCorrect}/${grammarSet.length}`,
      strengths: [...(rEval.strengths || []), ...(sEval.strengths || [])].slice(0, 4),
      weaknesses: [...(rEval.weaknesses || []), ...(sEval.weaknesses || [])].slice(0, 4),
      recommendations: [...(sEval.suggestions || []), eEval.tone_feedback].filter(Boolean).slice(0, 3),
    };

    setReport(finalReport);
    setStage('result');
    setSubmitting(false);

    try { localStorage.removeItem('neurospeak_mock_draft'); } catch (_) {}
    await saveNeuroSpeakAttempt({
      user_email: userEmail,
      module_id: 'mock_test',
      module_name: 'Full Placement Communication Assessment',
      score: overall,
      difficulty: 'Comprehensive',
      track,
      metrics: finalReport.section_scores,
      weaknesses: finalReport.weaknesses,
      day_completed: 7,
    });
    onComplete?.();
  };

  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const currentSec = SECTIONS[secIdx];

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '940px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">Full Placement Communication Assessment • 40 Minutes</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>Full Placement Communication Assessment</h2>
          <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>
            A 40-minute timed assessment covering all 6 placement communication pillars. Answers auto-save as you progress.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            {SECTIONS.map((s) => (
              <div key={s.id} style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '13px', fontWeight: 700 }}>{s.title}</div>
                <div style={{ fontSize: '12px', color: 'var(--btn-sage)', fontWeight: 600 }}>{s.minutes} minutes</div>
              </div>
            ))}
          </div>
          <button type="button" onClick={startMock} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '12px 26px', fontSize: '14px' }}>
            Start 40-Minute Assessment
          </button>
        </div>
      )}

      {stage === 'active' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Timers & Section Nav */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '12px 16px', borderRadius: '12px', backgroundColor: '#EAECE8' }}>
            <span style={{ fontWeight: 800, fontSize: '14px' }}>{currentSec.title}</span>
            <div style={{ display: 'flex', gap: '14px', fontSize: '13px', fontWeight: 700, fontFamily: 'var(--font-code)' }}>
              <span>Section: {fmt(secLeft)}</span>
              <span>Total: {fmt(totalLeft)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {SECTIONS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToSection(i)}
                style={{
                  padding: '5px 10px', borderRadius: '8px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                  border: `1px solid ${i === secIdx ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                  backgroundColor: i === secIdx ? 'var(--btn-sage)' : completedSections[s.id] ? '#E6F0EA' : '#FCF9F6',
                  color: i === secIdx ? '#FFFFFF' : 'var(--main-heading)',
                }}
              >
                {i + 1}. {s.id.replace('_', ' ')} {completedSections[s.id] ? '✓' : ''}
              </button>
            ))}
          </div>

          {/* Section Body */}
          {currentSec.id === 'reading' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '16px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '16px' }}>"{readingRef}"</div>
              <button type="button" onClick={toggleMic} className="btn-secondary-spec" style={{ alignSelf: 'flex-start', padding: '8px 16px' }}>
                {isRecording ? <><Square size={13} /> Stop Mic</> : <><Mic size={13} /> Record Reading</>}
              </button>
              <textarea value={readingText} onChange={(e) => setReadingText(e.target.value)} rows={3} placeholder="Reading transcript..." style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
          )}

          {currentSec.id === 'listen_repeat' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button type="button" onClick={() => voiceRef.current?.speak?.(listenRef, { rate: 1.0, gender: 'F' })} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '9px 18px' }}>
                <Volume2 size={14} style={{ verticalAlign: 'middle' }} /> Play Audio Sentence
              </button>
              <button type="button" onClick={toggleMic} className="btn-secondary-spec" style={{ alignSelf: 'flex-start', padding: '8px 16px' }}>
                {isRecording ? <><Square size={13} /> Stop Mic</> : <><Mic size={13} /> Repeat Sentence</>}
              </button>
              <textarea value={listenText} onChange={(e) => setListenText(e.target.value)} rows={3} placeholder="Repeated sentence transcript..." style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
          )}

          {currentSec.id === 'grammar' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {grammarSet.map((q, qi) => (
                <div key={q.id} style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '8px' }}>{qi + 1}. {q.question}</div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {q.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setGrammarAnswers((p) => ({ ...p, [q.id]: opt }))}
                        style={{
                          padding: '6px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer',
                          border: `1px solid ${grammarAnswers[q.id] === opt ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                          backgroundColor: grammarAnswers[q.id] === opt ? 'var(--btn-sage)' : '#FFFFFF',
                          color: grammarAnswers[q.id] === opt ? '#FFFFFF' : 'var(--main-heading)',
                        }}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {currentSec.id === 'topic_speaking' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '14px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontWeight: 700 }}>
                Topic: {speakingTopic} — Speak for 60 seconds with clear examples.
              </div>
              <button type="button" onClick={toggleMic} className="btn-secondary-spec" style={{ alignSelf: 'flex-start', padding: '8px 16px' }}>
                {isRecording ? <><Square size={13} /> Stop Mic</> : <><Mic size={13} /> Start Speaking</>}
              </button>
              <textarea value={speakingText} onChange={(e) => setSpeakingText(e.target.value)} rows={4} placeholder="Spoken response transcript..." style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
          )}

          {currentSec.id === 'corporate_email' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '13.5px' }}>{emailTask.prompt}</div>
              <input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="Subject..." style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
              <textarea value={emailBody} onChange={(e) => setEmailBody(e.target.value)} rows={6} placeholder="Email body..." style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
          )}

          {currentSec.id === 'hr_sim' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '14px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontWeight: 700 }}>HR Question: "{hrQuestion}"</div>
              <button type="button" onClick={toggleMic} className="btn-secondary-spec" style={{ alignSelf: 'flex-start', padding: '8px 16px' }}>
                {isRecording ? <><Square size={13} /> Stop Mic</> : <><Mic size={13} /> Record HR Answer</>}
              </button>
              <textarea value={hrText} onChange={(e) => setHrText(e.target.value)} rows={4} placeholder="HR response transcript..." style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
            {secIdx + 1 < SECTIONS.length ? (
              <button type="button" onClick={() => goToSection(secIdx + 1)} className="btn-primary-spec" style={{ padding: '9px 20px' }}>
                Save & Next Section
              </button>
            ) : <div />}
            <button type="button" onClick={() => setShowConfirm(true)} disabled={submitting} className="btn-primary-spec" style={{ padding: '9px 22px' }}>
              {submitting ? 'Generating Report...' : 'Submit Full Assessment'}
            </button>
          </div>
        </div>
      )}

      {showConfirm && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: '#FCF9F6', padding: '24px', borderRadius: '16px', maxWidth: '400px', width: '90%', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '16px', marginBottom: '8px' }}>
              <AlertTriangle size={18} color="var(--accent-terracotta)" /> Confirm Submission
            </div>
            <p style={{ fontSize: '13.5px', color: 'var(--body-text)', marginBottom: '18px' }}>
              Are you sure you want to submit your Full Placement Communication Assessment now?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setShowConfirm(false)} className="btn-secondary-spec" style={{ padding: '8px 14px' }}>Cancel</button>
              <button type="button" onClick={finalizeAssessment} className="btn-primary-spec" style={{ padding: '8px 16px' }}>Yes, Submit</button>
            </div>
          </div>
        </div>
      )}

      {stage === 'result' && report && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#EAECE8', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>Communication Assessment Report</div>
              <div style={{ fontSize: '30px', fontWeight: 800 }}>{report.overall_score}/100</div>
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>
              Grammar: {report.grammar_correct} • Pace: {report.wpm >= 110 && report.wpm <= 160 ? 'Steady' : report.wpm > 160 ? 'Fast' : 'Measured'} • Hesitation Words: {report.filler_count}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
            {Object.entries(report.section_scores || {}).map(([sec, sc]) => (
              <div key={sec} style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 700 }}>{sec}</div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--main-heading)' }}>{sc}/100</div>
              </div>
            ))}
          </div>

          <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '13.5px' }}>
            <strong>Personalized Recommendations:</strong>
            <ul style={{ margin: '6px 0 0 0', paddingLeft: '18px' }}>
              {(report.recommendations || []).map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>

          <button type="button" onClick={onBack} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '10px 22px' }}>
            Return to NeuroSpeak Dashboard
          </button>
        </div>
      )}
    </div>
  );
}
