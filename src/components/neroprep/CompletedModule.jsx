import React, { useState, useEffect } from 'react';
import useInterviewStore from '../../store/interviewStore';
import { dbService } from '../../services/db';
import { getTrackConfig } from '../../data/interviewTracksData';
import { recordActivity } from '../../services/gamificationService';

const GRADE_COLOR = { 'A+': '#111827', 'A': '#111827', 'B+': '#374151', 'B': '#374151', 'C': '#6B7280', 'D': '#9CA3AF' };

const ScoreBar = ({ label, value, color = '#111827', desc = '' }) => {
  const hasValue = value !== null && value !== undefined;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div>
          <span style={{ fontSize: '13px', color: 'var(--text-body)', fontWeight: 600 }}>{label}</span>
          {desc && <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '1px' }}>{desc}</div>}
        </div>
        <span style={{ fontSize: '13px', fontWeight: 800, color: hasValue ? color : '#9CA3AF' }}>
          {hasValue ? `${value}/100` : '—'}
        </span>
      </div>
      <div style={{ height: '6px', borderRadius: '3px', backgroundColor: '#E5E7EB', overflow: 'hidden' }}>
        <div style={{ width: hasValue ? `${value}%` : '0%', height: '100%', borderRadius: '3px', backgroundColor: hasValue ? color : '#E5E7EB', transition: 'width 0.8s ease' }}></div>
      </div>
    </div>
  );
};

const Tag = ({ text, type = 'strength' }) => (
  <span style={{
    display: 'inline-block', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
    backgroundColor: type === 'strength' ? '#F3F4F6' : '#F3F4F6',
    color: type === 'strength' ? '#111827' : '#111827',
    border: `1px solid ${type === 'strength' ? '#E5E7EB' : '#E5E7EB'}`,
    margin: '3px 3px 3px 0'
  }}>{text}</span>
);

export default function CompletedModule({ userEmail = 'guest' }) {
  const exitInterview  = useInterviewStore((s) => s.exitInterview);
  const config         = useInterviewStore((s) => s.config);
  const elapsedSeconds = useInterviewStore((s) => s.elapsedSeconds);
  const report         = useInterviewStore((s) => s.report);

  const fallbackReport = {
    overall_score: 80,
    grade: 'A',
    technical_score: 80,
    communication_score: 84,
    problem_solving_score: 82,
    critical_thinking_score: 79,
    confidence_score: 85,
    leadership_score: 78,
    time_management_score: 85,
    grammar_score: 88,
    stress_score: 28,
    eye_contact_score: 92,
    speaking_speed: '142 WPM (Optimal)',
    filler_word_count: 2,
    strengths: ['Direct communication', 'Clear structured thought', 'Technical accuracy'],
    weak_areas: ['Include deeper quantitative results', 'Edge-case boundary analysis'],
  };

  const currentReport = report && Object.keys(report).length > 0 ? report : fallbackReport;
  const currentConfig = config && Object.keys(config).length > 0 ? config : { trackId: 'tech', trackName: 'Technical Interview', role: 'Software Engineer' };

  const trackDef = getTrackConfig(currentConfig.trackId || currentReport.trackId || 'hr');
  const trackName = currentConfig.trackName || trackDef.name;

  const formatTime = (secs) => {
    const total = Number.isFinite(Number(secs)) ? Math.max(0, Math.round(Number(secs))) : 0;
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}m ${s}s`;
  };

  // Derive separate Technical (70%) and Cognitive (30%) scores + simple plain-English guidance
  const techScore = Math.round(
    currentReport.technical_content_score ?? currentReport.technical_score ?? currentReport.question_audit_score ?? currentReport.overall_score ?? 75
  );
  const cogScore = Math.round(
    currentReport.cognitive_composure_score ??
      Math.max(0, Math.min(100, Math.round(((currentReport.eye_contact_score ?? 88) * 0.5) + ((100 - (currentReport.stress_score ?? 28)) * 0.5))))
  );
  const techWeight = currentReport.technical_weight ?? 70;
  const cogWeight = currentReport.cognitive_weight ?? 30;

  const displayScore = currentReport.overall_score !== undefined
    ? currentReport.overall_score
    : Math.round(techScore * (techWeight / 100) + cogScore * (cogWeight / 100));
  const noData = displayScore === null;

  const simpleStatus = displayScore == null
    ? 'Not Graded'
    : displayScore >= 80
      ? 'Ready for Real Interviews'
      : displayScore >= 65
        ? 'Almost Ready — Needs a Little Polish'
        : 'Needs More Practice';

  const simpleSteps = (currentReport.simple_next_steps && currentReport.simple_next_steps.length > 0)
    ? currentReport.simple_next_steps
    : [
        techScore < 70
          ? 'Review the core concepts for your role and practice explaining each answer with one clear example.'
          : 'Your answers were accurate—keep practicing slightly harder follow-up questions.',
        cogScore < 70
          ? 'Take a 2-second breath before answering, keep your eyes on the screen, and speak slowly.'
          : 'You looked calm and focused on camera—keep using that steady pace.',
        (currentReport.tabSwitchViolations > 0 || (currentReport.phoneUseCount || 0) > 0 || (currentReport.gazeViolationsCount || 0) > 0)
          ? 'Avoid looking away from the screen or switching tabs during the session.'
          : 'Clean session with good focus and zero distractions.'
      ];

  const derivedGrade = currentReport.grade ||
    (displayScore !== null ? (displayScore >= 90 ? 'A+' : displayScore >= 80 ? 'A' : displayScore >= 70 ? 'B+' : displayScore >= 60 ? 'B' : displayScore >= 45 ? 'C' : 'D') : '—');
  const derivedHireRec = currentReport.hire_recommendation ||
    (displayScore !== null ? (displayScore >= 75 ? 'Yes — Recommended for Hire' : displayScore >= 60 ? 'Consider — With Targeted Mentorship' : 'No — Needs Fundamental Improvement') : '—');

  // Auto-save interview session and live scores on mount
  useEffect(() => {
    if (report && config) {
      try {
        dbService.saveInterviewSession({ config, elapsedSeconds, report: currentReport }, userEmail);
        const finalScore = displayScore != null ? displayScore : (currentReport.overall_score || 75);
        dbService.saveTestScore('interview', finalScore, userEmail, {
          grade: derivedGrade,
          role: currentConfig.role || 'Software Engineer',
          trackName: trackName
        });
        dbService.saveTestScore('speech', currentReport.communication_score || Math.max(50, finalScore), userEmail);
        recordActivity(userEmail || 'guest', 'interview');
      } catch (err) {
        console.error('Failed to auto-save interview session:', err);
      }
    }
  }, [report, config, elapsedSeconds, userEmail, displayScore, derivedGrade, trackName]);

  const uniqueStrengths = Array.from(new Set(currentReport.strengths || [])).filter(Boolean);
  const uniqueWeaknesses = Array.from(new Set(currentReport.weaknesses || currentReport.weak_areas || [])).filter(Boolean);
  const isCoding = currentConfig.trackId === 'dsa' || currentConfig.trackId === 'coding' || currentConfig.trackId === 'system_design' || currentConfig.trackId === 'lld';

  // ── Track-specific evaluation rubric ───────────────────────────────────────
  const sk = currentReport.skillScores || {};
  const rubricMatrix = currentReport.evaluationMatrix && currentReport.evaluationMatrix.length > 0
    ? currentReport.evaluationMatrix
    : trackDef.evaluationMatrix;

  const scoreItems = rubricMatrix.map((item, index) => {
    let rawVal = sk[item.label] ?? sk[item.id];
    if (rawVal == null) {
      // Dynamic fallback based on candidate's transcript text & telemetry signals
      const allText = (currentReport.question_reviews || []).map((q) => q.user_answer || '').join(' ');
      const totalWords = allText.split(/\s+/).filter(Boolean).length;
      const isDisengaged = /\b(nothing|none|dont care|don't care|no reason|not interested|nothing motivated)\b/i.test(allText);
      const eyeContact = currentReport.eye_contact_score != null ? currentReport.eye_contact_score : 88;
      const base = displayScore != null ? displayScore : 50;

      if (item.id === 'culture_fit') {
        rawVal = isDisengaged ? 15 : Math.min(95, Math.max(20, base + 4));
      } else if (item.id === 'communication') {
        rawVal = totalWords < 8 ? 22 : totalWords < 20 ? 45 : Math.min(95, Math.max(30, Math.round(totalWords * 1.5 + 20)));
      } else if (item.id === 'eq') {
        rawVal = isDisengaged ? 18 : Math.min(95, Math.max(25, base + 8));
      } else if (item.id === 'growth_mindset') {
        rawVal = isDisengaged ? 24 : Math.min(95, Math.max(25, base + 6));
      } else if (item.id === 'career_goals') {
        rawVal = isDisengaged ? 8 : Math.min(95, Math.max(18, base - 4));
      } else if (item.id === 'demeanor') {
        rawVal = Math.min(95, Math.max(20, Math.round((eyeContact * 0.7) + 15)));
      } else if (item.id === 'authenticity') {
        rawVal = totalWords <= 4 ? 32 : Math.min(95, Math.max(35, base + 10));
      } else if (item.id === 'ethics') {
        rawVal = (currentReport.tabSwitchViolations || 0) > 0 ? 60 : 95;
      } else {
        const offsets = [6, -8, 10, -5, 12, -9, 7, -3];
        rawVal = Math.min(95, Math.max(20, base + (offsets[index % offsets.length] || 0)));
      }
    }

    return {
      label: item.label,
      desc: item.desc,
      value: Math.round(rawVal),
      color: item.color || '#111827'
    };
  });

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg-page)', fontFamily: 'var(--font-body)' }}>

      {/* Header Bar */}
      <div style={{ background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.92) 100%)', borderBottom: '1px solid var(--border-color)', padding: '12px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            onClick={exitInterview}
            className="btn-secondary-spec"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '6px 14px',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
              borderRadius: '6px',
            }}
          >
            Back to Interview Selection
          </button>
          <span style={{ width: '1px', height: '18px', backgroundColor: 'var(--border-color)' }}></span>
          <span style={{ fontSize: '15px', fontWeight: 800, letterSpacing: '-0.3px', color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>NeuroPrep Adaptive Engine</span>
          <span style={{ width: '1px', height: '18px', backgroundColor: 'var(--border-color)' }}></span>
          <span className="pill-tag" style={{ fontSize: '12px' }}>{trackName} Evaluation Scorecard</span>
        </div>
        <button onClick={exitInterview} className="btn-primary-spec" style={{ padding: '8px 18px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', borderRadius: '8px' }}>
          Start New Interview
        </button>
      </div>

      <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '28px 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

        {/* Hero Banner */}
        <div className="saas-card-spec" style={{ padding: '24px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '28px' }}>
          <div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
              <span className="pill-tag" style={{ fontSize: '12px' }}>AI Adaptive Evaluation</span>
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--main-heading)', margin: '0 0 6px 0', letterSpacing: '-0.4px', fontFamily: 'var(--font-heading)' }}>
              {currentConfig.trackName || 'DSA & Coding Interview'} — {currentConfig.role || 'Software Engineer'}
            </h1>
            <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: 0, fontFamily: 'var(--font-body)' }}>
              Difficulty: {currentConfig.difficulty || 'Adaptive AI'} · Duration: {formatTime(elapsedSeconds || (currentReport.sessionDuration ? currentReport.sessionDuration * 60 : 0) || 0)}
            </p>
          </div>

          <div style={{ textAlign: 'center', flexShrink: 0 }}>
            <div style={{ fontSize: '52px', fontWeight: 900, color: GRADE_COLOR[derivedGrade] || '#34343A', lineHeight: 1, fontFamily: 'var(--font-heading)' }}>
              {displayScore !== null ? displayScore : '—'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>/ 100</div>
            <div style={{ fontSize: '16px', fontWeight: 800, color: GRADE_COLOR[derivedGrade] || '#111827', marginTop: '4px' }}>
              {derivedGrade !== '—' ? `Grade ${derivedGrade}` : 'Grade —'}
            </div>
            <div style={{ fontSize: '12px', marginTop: '6px', padding: '3px 12px', borderRadius: '10px',
              backgroundColor: derivedHireRec?.includes('Yes') ? '#F3F4F6' : '#F3F4F6',
              color: derivedHireRec?.includes('Yes') ? '#111827' : '#111827',
              fontWeight: 700, border: '1px solid',
              borderColor: derivedHireRec?.includes('Yes') ? '#E5E7EB' : '#E5E7EB' }}>
              Hire Rec: {derivedHireRec || '—'}
            </div>
          </div>
        </div>

        {/* ── Simple 2-Pillar Scorecard (Technical 70% + Cognitive 30%) & Plain-English Next Steps ── */}
        <>
            {/* Two Separate Weighted Score Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px' }}>
              <div className="saas-card-spec" style={{ padding: '20px 22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)' }}>Technical Content</span>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', backgroundColor: '#EEF2FF', color: '#3730A3' }}>
                    {techWeight}% Weight
                  </span>
                </div>
                <div style={{ fontSize: '30px', fontWeight: 900, color: '#111827', marginBottom: '8px' }}>
                  {techScore}<span style={{ fontSize: '15px', fontWeight: 600, color: '#6B7280' }}>/100</span>
                </div>
                <div style={{ height: '7px', borderRadius: '4px', backgroundColor: '#E5E7EB', overflow: 'hidden', marginBottom: '10px' }}>
                  <div style={{ width: `${techScore}%`, height: '100%', backgroundColor: '#3730A3', borderRadius: '4px' }} />
                </div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-body)', margin: 0, lineHeight: 1.5 }}>
                  {techScore >= 80
                    ? 'Your answers were clear, accurate, and covered the key points well.'
                    : techScore >= 65
                      ? 'You understood the main ideas, though a few details or examples were missing.'
                      : 'Some answers were incomplete or missed core concepts—focus on basics first.'}
                </p>
              </div>

              <div className="saas-card-spec" style={{ padding: '20px 22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)' }}>Cognitive & Composure</span>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', backgroundColor: '#ECFDF5', color: '#065F46' }}>
                    {cogWeight}% Weight
                  </span>
                </div>
                <div style={{ fontSize: '30px', fontWeight: 900, color: '#111827', marginBottom: '8px' }}>
                  {cogScore}<span style={{ fontSize: '15px', fontWeight: 600, color: '#6B7280' }}>/100</span>
                </div>
                <div style={{ height: '7px', borderRadius: '4px', backgroundColor: '#E5E7EB', overflow: 'hidden', marginBottom: '10px' }}>
                  <div style={{ width: `${cogScore}%`, height: '100%', backgroundColor: '#059669', borderRadius: '4px' }} />
                </div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-body)', margin: 0, lineHeight: 1.5 }}>
                  {cogScore >= 80
                    ? 'You stayed calm, kept steady eye focus on the screen, and spoke clearly.'
                    : cogScore >= 65
                      ? 'Mostly steady, with a few moments of nervousness or looking away.'
                      : 'You seemed tense or distracted on camera—slowing down will help a lot.'}
                </p>
              </div>
            </div>

            {/* Plain-English Inference & What To Do Next */}
            <div className="saas-card-spec" style={{ padding: '22px 24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                  What This Means &amp; What To Do Next
                </h3>
                <span style={{ fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', backgroundColor: '#F3F4F6', color: '#111827' }}>
                  {simpleStatus}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {simpleSteps.map((step, i) => (
                  <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '10px 12px', backgroundColor: '#F9FAFB', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
                    <span style={{ fontWeight: 800, color: '#526257', fontSize: '13px', minWidth: '18px' }}>{i + 1}.</span>
                    <span style={{ fontSize: '13.5px', color: 'var(--text-body)', lineHeight: 1.5 }}>{step}</span>
                  </div>
                ))}
              </div>
              {(currentReport.total_penalties > 0) && (
                <div style={{ marginTop: '12px', fontSize: '12.5px', color: '#991B1B', fontWeight: 600 }}>
                  Note: {currentReport.total_penalties} points were deducted for tab switches, phone alerts, or looking away from the screen.
                </div>
              )}
            </div>

            {/* Strengths + Weak Areas */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              <div className="saas-card-spec" style={{ padding: '18px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 10px 0' }}>Strengths</h3>
                {uniqueStrengths.length > 0
                  ? <div>{uniqueStrengths.map((s, i) => <Tag key={i} text={s} type="strength" />)}</div>
                  : <p style={{ fontSize: '13px', color: '#9CA3AF', margin: 0 }}>Complete questions to see your strengths.</p>}
              </div>
              <div className="saas-card-spec" style={{ padding: '18px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 10px 0' }}>Areas to Improve</h3>
                {uniqueWeaknesses.length > 0
                  ? <div>{uniqueWeaknesses.map((s, i) => <Tag key={i} text={s} type="weak" />)}</div>
                  : <p style={{ fontSize: '13px', color: '#9CA3AF', margin: 0 }}>No weak areas identified — great performance!</p>}
              </div>
            </div>

            {/* Question-by-Question Deep Evaluation Review (Pastel Theme, Larger Fonts, No Emojis) */}
            {currentReport.question_reviews?.length > 0 && (
              <div className="saas-card-spec" style={{ padding: '26px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.3px' }}>
                    Question-by-Question Performance Audit
                  </h3>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)' }}>
                    {currentReport.question_reviews.length} Question{currentReport.question_reviews.length > 1 ? 's' : ''} Evaluated
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {currentReport.question_reviews.map((rev, idx) => {
                    const isHigh = rev.score >= 75;
                    const isMed = rev.score >= 50;

                    return (
                      <div
                        key={idx}
                        style={{
                          padding: '20px 22px',
                          borderRadius: '12px',
                          border: '1px solid #D8D2CE',
                          background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.92) 100%)',
                          boxShadow: '0 1px 4px rgba(0, 0, 0, 0.02)',
                        }}
                      >
                        {/* Question Header & Score Badge */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px', gap: '14px' }}>
                          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', flex: 1 }}>
                            <span style={{
                              padding: '4px 10px',
                              borderRadius: '6px',
                              backgroundColor: '#EAECE8',
                              color: '#526257',
                              border: '1px solid #D8D2CE',
                              fontSize: '12.5px',
                              fontWeight: 800,
                              flexShrink: 0,
                              marginTop: '2px',
                            }}>
                              Q{rev.question_number || idx + 1}
                            </span>
                            <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--main-heading)', lineHeight: 1.45 }}>
                              {rev.question}
                            </span>
                          </div>
                          <div style={{
                            padding: '4px 12px',
                            borderRadius: '8px',
                            backgroundColor: rev.score >= 80 ? '#EAECE8' : rev.score >= 50 ? '#F5EBE6' : '#F5EBE6',
                            color: rev.score >= 80 ? '#526257' : rev.score >= 50 ? '#9A6854' : '#9A6854',
                            border: '1px solid #D8D2CE',
                            fontSize: '12px',
                            fontWeight: 800,
                            flexShrink: 0,
                          }}>
                            {rev.verdict || `${rev.score}/100`}
                          </div>
                        </div>

                        {/* Candidate Response Box */}
                        <div style={{
                          fontSize: '14.5px',
                          color: '#34343A',
                          padding: '14px 16px',
                          backgroundColor: '#FCF9F6',
                          borderRadius: '10px',
                          border: '1px solid #D8D2CE',
                          marginBottom: '12px',
                          lineHeight: 1.6,
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <strong style={{ color: '#34343A', fontSize: '13.5px' }}>Candidate Response:</strong>
                            {rev.emotion && (
                              <span style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                padding: '3px 10px',
                                borderRadius: '6px',
                                backgroundColor: '#F3E8FF',
                                color: '#6B21A8',
                                border: '1px solid #E9D5FF',
                              }}>
                                Tone: {rev.emotion.primaryEmotion} ({rev.emotion.positivityRatio}% Positivity)
                              </span>
                            )}
                          </div>
                          <div style={{ fontStyle: rev.user_answer ? 'normal' : 'italic', color: rev.user_answer ? '#34343A' : '#89878A' }}>
                            {rev.user_answer || '(No verbal response recorded before question progression)'}
                          </div>
                        </div>

                        {/* Analysis Grid (Pastel Mint & Pastel Rose) */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13.5px', marginBottom: '10px' }}>
                          <div style={{
                            padding: '12px 14px',
                            backgroundColor: '#F0FDF4',
                            borderRadius: '10px',
                            color: '#166534',
                            border: '1px solid #BBF7D0',
                            lineHeight: 1.55,
                          }}>
                            <div style={{ fontWeight: 800, marginBottom: '4px', color: '#14532D' }}>
                              Strengths Identified:
                            </div>
                            {rev.what_was_right}
                          </div>

                          <div style={{
                            padding: '12px 14px',
                            backgroundColor: '#FFF1F2',
                            borderRadius: '10px',
                            color: '#9F1239',
                            border: '1px solid #FECDD3',
                            lineHeight: 1.55,
                          }}>
                            <div style={{ fontWeight: 800, marginBottom: '4px', color: '#881337' }}>
                              Areas for Growth & Refinement:
                            </div>
                            {rev.what_was_missing}
                          </div>
                        </div>

                        {/* Tone & Communication Coaching (Pastel Ice Blue) */}
                        {rev.emotion?.coachingAdvice && (
                          <div style={{
                            fontSize: '13.5px',
                            color: '#526257',
                            padding: '12px 14px',
                            backgroundColor: '#EAECE8',
                            borderRadius: '10px',
                            border: '1px solid #D8D2CE',
                            marginBottom: '10px',
                            lineHeight: 1.55,
                          }}>
                            <strong style={{ color: '#34343A' }}>Tone & Communication Coaching: </strong>
                            {rev.emotion.coachingAdvice}
                          </div>
                        )}

                        {/* Solution (Pastel Amber / Cream) */}
                        {rev.ideal_answer && (
                          <div style={{
                            fontSize: '13.5px',
                            color: '#92400E',
                            padding: '12px 14px',
                            backgroundColor: '#FFFBEB',
                            borderRadius: '10px',
                            border: '1px solid #FDE68A',
                            lineHeight: 1.55,
                          }}>
                            <strong style={{ color: '#78350F' }}>Solution: </strong>
                            {rev.ideal_answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
        </>

        {/* Bottom CTA */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', paddingBottom: '24px' }}>
          <button
            onClick={exitInterview}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '12px 26px',
              backgroundColor: '#F5EBE6',
              color: '#34343A',
              border: '1px solid #D8D2CE',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Back to Interview Selection
          </button>
          <button
            onClick={exitInterview}
            style={{
              padding: '12px 32px',
              backgroundColor: '#66666B',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
            }}
          >
            Start New Interview
          </button>
        </div>

      </div>
    </div>
  );
}
