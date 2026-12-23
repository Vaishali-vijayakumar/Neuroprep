import React, { useState, useEffect } from 'react';
import { ArrowLeft, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { GRAMMAR_QUESTIONS } from '../../../data/neurospeakData';
import { saveNeuroSpeakAttempt } from '../neurospeakApi';

export default function GrammarModule({ userEmail, track, onBack, onComplete }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'quiz' | 'result'
  const [difficulty, setDifficulty] = useState('All');
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selected, setSelected] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [answers, setAnswers] = useState([]);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (stage !== 'quiz') return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [stage]);

  const startQuiz = () => {
    const storageKey = `neurospeak_asked_grammar_v1_${(userEmail || 'guest').toLowerCase()}`;
    let previouslyAsked = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) previouslyAsked = JSON.parse(raw) || [];
    } catch (_) {}

    const pool = difficulty === 'All'
      ? GRAMMAR_QUESTIONS
      : GRAMMAR_QUESTIONS.filter((q) => q.difficulty === difficulty);
    const unseen = pool.filter((q) => !previouslyAsked.includes(q.id));
    const source = unseen.length > 0 ? unseen : pool;
    const shuffled = [...source].sort(() => Math.random() - 0.5).slice(0, 8);

    try {
      const updated = Array.from(new Set([...previouslyAsked, ...shuffled.map((q) => q.id)]));
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (_) {}

    setQuestions(shuffled);
    setCurrentIdx(0);
    setSelected(null);
    setSubmitted(false);
    setAnswers([]);
    setSeconds(0);
    setStage('quiz');
  };

  const currentQ = questions[currentIdx];

  const handleCheck = () => {
    if (!selected || !currentQ) return;
    setSubmitted(true);
    const isCorrect = selected === currentQ.answer;
    setAnswers((prev) => [...prev, { ...currentQ, userChoice: selected, isCorrect }]);
  };

  const handleNext = async () => {
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((i) => i + 1);
      setSelected(null);
      setSubmitted(false);
    } else {
      const correctCount = answers.filter((a) => a.isCorrect).length;
      const pct = Math.round((correctCount / Math.max(1, questions.length)) * 100);
      const wrongTypes = answers.filter((a) => !a.isCorrect).map((a) => a.type);
      setStage('result');
      await saveNeuroSpeakAttempt({
        user_email: userEmail,
        module_id: 'grammar',
        module_name: 'Grammar & Sentence Formation',
        score: pct,
        difficulty,
        track,
        metrics: { accuracy: pct, time_seconds: seconds, total: questions.length, correct: correctCount },
        weaknesses: wrongTypes,
        day_completed: 1,
      });
      onComplete?.();
    }
  };

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '840px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">Grammar & Sentence Formation</span>
      </div>

      {stage === 'intro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--main-heading)', margin: 0 }}>
            Grammar & Sentence Formation
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--body-text)', margin: 0 }}>
            Covers error identification, subject-verb agreement, prepositions, articles, tenses, voice, reported speech, sentence rearrangement, and corporate phrasing. Questions never repeat within a session.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {['All', 'Beginner', 'Intermediate', 'Advanced'].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setDifficulty(lvl)}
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
          <button type="button" onClick={startQuiz} className="btn-primary-spec" style={{ alignSelf: 'flex-start', padding: '11px 24px' }}>
            Start Practice Set
          </button>
        </div>
      )}

      {stage === 'quiz' && currentQ && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', fontWeight: 700 }}>
            <span>Question {currentIdx + 1} of {questions.length} • {currentQ.type}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Clock size={14} /> {seconds}s</span>
          </div>

          <div style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '16px', fontWeight: 600, color: 'var(--main-heading)' }}>
            {currentQ.question}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {currentQ.options.map((opt) => {
              const isChosen = selected === opt;
              const isRight = submitted && opt === currentQ.answer;
              const isWrong = submitted && isChosen && opt !== currentQ.answer;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={submitted}
                  onClick={() => setSelected(opt)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 16px',
                    borderRadius: '10px',
                    cursor: submitted ? 'default' : 'pointer',
                    fontSize: '14px',
                    fontWeight: 600,
                    border: `1.5px solid ${isRight ? '#2E7D32' : isWrong ? '#9A6854' : isChosen ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                    backgroundColor: isRight ? '#E6F0EA' : isWrong ? '#FDF6F2' : isChosen ? '#EAECE8' : '#FCF9F6',
                    color: 'var(--main-heading)',
                  }}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {submitted && (
            <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#EAECE8', fontSize: '13.5px', color: 'var(--main-heading)' }}>
              <strong>Explanation:</strong> {currentQ.explanation}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            {!submitted ? (
              <button type="button" onClick={handleCheck} disabled={!selected} className="btn-primary-spec" style={{ padding: '10px 22px', opacity: selected ? 1 : 0.6 }}>
                Check Answer
              </button>
            ) : (
              <button type="button" onClick={handleNext} className="btn-primary-spec" style={{ padding: '10px 22px' }}>
                {currentIdx + 1 < questions.length ? 'Next Question' : 'View Results'}
              </button>
            )}
          </div>
        </div>
      )}

      {stage === 'result' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#EAECE8', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--btn-sage)' }}>Grammar Accuracy</div>
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--main-heading)' }}>
                {Math.round((answers.filter((a) => a.isCorrect).length / Math.max(1, answers.length)) * 100)}%
              </div>
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>
              {answers.filter((a) => a.isCorrect).length}/{answers.length} Correct • {seconds}s
            </div>
          </div>

          {answers.filter((a) => !a.isCorrect).length > 0 && (
            <div>
              <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>Incorrect Answers for Revision</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {answers.filter((a) => !a.isCorrect).map((item) => (
                  <div key={item.id} style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', fontSize: '13px' }}>
                    <div style={{ fontWeight: 700 }}>{item.question}</div>
                    <div style={{ color: 'var(--accent-terracotta)', marginTop: '4px' }}><XCircle size={13} style={{ verticalAlign: 'middle' }} /> Your answer: {item.userChoice}</div>
                    <div style={{ color: '#2E7D32', marginTop: '2px' }}><CheckCircle2 size={13} style={{ verticalAlign: 'middle' }} /> Correct: {item.answer}</div>
                    <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>{item.explanation}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" onClick={startQuiz} className="btn-primary-spec" style={{ padding: '10px 20px' }}>Practice Again</button>
            <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ padding: '10px 20px' }}>Back to Dashboard</button>
          </div>
        </div>
      )}
    </div>
  );
}
