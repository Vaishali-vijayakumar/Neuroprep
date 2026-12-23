import React, { useState, useEffect } from 'react';
import { ArrowLeft, Clock, Mail } from 'lucide-react';
import { EMAIL_TASKS } from '../../../data/neurospeakData';
import { evaluateEmailAPI, saveNeuroSpeakAttempt } from '../neurospeakApi';

export default function CorporateEmailModule({ userEmail, track, onBack, onComplete }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'write' | 'result'
  const [task, setTask] = useState(EMAIL_TASKS[1]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [timeLeft, setTimeLeft] = useState(480); // 8 minutes
  const [evaluating, setEvaluating] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (stage !== 'write' || timeLeft <= 0) return;
    const t = setInterval(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [stage, timeLeft]);

  const wordCount = body.trim().split(/\s+/).filter(Boolean).length;

  const startTask = () => {
    setSubject('');
    setBody('');
    setTimeLeft(480);
    setResult(null);
    setStage('write');
  };

  const handleSubmit = async () => {
    setEvaluating(true);
    const res = await evaluateEmailAPI({
      category: task.category,
      prompt: task.prompt,
      subject,
      body,
      duration_seconds: 480 - timeLeft,
    });
    setResult(res);
    setStage('result');
    setEvaluating(false);

    await saveNeuroSpeakAttempt({
      user_email: userEmail,
      module_id: 'corporate_email',
      module_name: 'Corporate Email & Workplace Communication',
      score: res.overall_score,
      difficulty: 'Intermediate',
      track,
      transcript: `Subject: ${subject}\n\n${body}`,
      metrics: res.scores,
      weaknesses: res.grammar_issues || [],
      day_completed: 5,
    });
    onComplete?.();
  };

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '880px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">Module 06 • Corporate Email Writing</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>Corporate Email & Workplace Communication</h2>
          <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>
            Practice writing clear, polite, and action-oriented workplace emails. Your original draft is evaluated separately from the AI-improved reference email.
          </p>
          <div>
            <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>Select Workplace Scenario (10 Categories)</label>
            <select
              value={task.id}
              onChange={(e) => setTask(EMAIL_TASKS.find((t) => t.id === e.target.value) || EMAIL_TASKS[0])}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6' }}
            >
              {EMAIL_TASKS.map((t) => <option key={t.id} value={t.id}>{t.category}</option>)}
            </select>
          </div>
          <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '13.5px' }}>
            <strong>Scenario:</strong> {task.prompt}
          </div>
          <button type="button" onClick={startTask} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '11px 24px' }}>
            Start 8-Minute Email Task
          </button>
        </div>
      )}

      {stage === 'write' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontSize: '13px', fontWeight: 700 }}><Mail size={14} style={{ verticalAlign: 'middle' }} /> {task.category}</span>
            <div style={{ display: 'flex', gap: '14px', fontSize: '12.5px', fontWeight: 700 }}>
              <span>Words: {wordCount}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--btn-sage)' }}>
                <Clock size={14} /> {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}
              </span>
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: '#EAECE8', fontSize: '13px' }}>
            {task.prompt}
          </div>

          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email Subject..."
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6', fontSize: '14px', fontWeight: 600 }}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your professional email here..."
            rows={9}
            style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: '#FCF9F6', fontSize: '14px', lineHeight: 1.6 }}
          />
          <button type="button" onClick={handleSubmit} disabled={evaluating || !body.trim()} className="btn-primary-spec" style={{ alignSelf: 'flex-end', padding: '10px 24px' }}>
            {evaluating ? 'Evaluating...' : 'Submit Email'}
          </button>
        </div>
      )}

      {stage === 'result' && result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ padding: '16px', borderRadius: '14px', backgroundColor: '#EAECE8', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>Email Readiness Score</div>
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--main-heading)' }}>{result.overall_score}/100</div>
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>
              Grammar: {result.scores?.grammar}% • Tone: {result.scores?.tone}% • Clarity: {result.scores?.clarity}%
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
            <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 800, marginBottom: '6px' }}>Your Original Submission</div>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-muted)' }}>Subject: {subject || '(None)'}</div>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-body)', fontSize: '13px', marginTop: '6px' }}>{body}</pre>
              <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--accent-terracotta)' }}>
                <strong>Feedback:</strong> {result.tone_feedback}
              </div>
            </div>

            <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#F3F7F4', border: '1px solid var(--btn-sage)' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--btn-sage)', marginBottom: '6px' }}>AI-Improved Reference Version</div>
              <div style={{ fontSize: '12.5px', fontWeight: 700 }}>Subject: {result.improved_subject}</div>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-body)', fontSize: '13px', marginTop: '6px' }}>{result.improved_body}</pre>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" onClick={() => setStage('intro')} className="btn-primary-spec" style={{ padding: '10px 20px' }}>Try Another Email</button>
            <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ padding: '10px 20px' }}>Back to Dashboard</button>
          </div>
        </div>
      )}
    </div>
  );
}
