import React, { useState, useEffect } from 'react';
import {
  BookOpen, Headphones, CheckSquare, Mic, Users, Mail, MessageSquare,
  Sparkles, Calendar, Zap, Cpu, RefreshCw, Play, ArrowLeft, Award, Flame
} from 'lucide-react';
import { PLACEMENT_TRACKS, DEFAULT_SCORING_WEIGHTS } from '../../data/neurospeakData';
import { fetchNeuroSpeakProgress } from './neurospeakApi';
import ReadingPronunciationModule from './modules/ReadingPronunciationModule';
import ListenRepeatModule from './modules/ListenRepeatModule';
import GrammarModule from './modules/GrammarModule';
import SpeakingChallengeModule from './modules/SpeakingChallengeModule';
import GroupDiscussionModule from './modules/GroupDiscussionModule';
import CorporateEmailModule from './modules/CorporateEmailModule';
import HRCommunicationModule from './modules/HRCommunicationModule';
import FullMockTestModule from './modules/FullMockTestModule';
import SevenDayPlanModule from './modules/SevenDayPlanModule';
import AICoachView from './modules/AICoachView';

const CORE_MODULES = [
  { id: 'reading', num: '01', name: 'Reading & Pronunciation', desc: 'Read placement and workplace passages aloud to improve clarity, pace, and accuracy.', Icon: BookOpen },
  { id: 'listen_repeat', num: '02', name: 'Listen & Repeat', desc: 'Strengthen listening comprehension and accurate sentence repetition.', Icon: Headphones },
  { id: 'grammar', num: '03', name: 'Grammar & Sentence Formation', desc: 'Practice essential placement grammar rules and formal sentence structure.', Icon: CheckSquare },
  { id: 'topic_speaking', num: '04', name: 'Topic-Based Speaking', desc: 'Prepare for 15 seconds and speak clearly for 60–120 seconds on placement topics.', Icon: Mic },
  { id: 'group_discussion', num: '05', name: 'Group Discussion Practice', desc: 'Participate in a moderated group discussion with balanced viewpoints.', Icon: Users },
  { id: 'corporate_email', num: '06', name: 'Corporate Email Writing', desc: 'Write formal workplace emails and compare your draft with an improved version.', Icon: Mail },
  { id: 'hr_sim', num: '07', name: 'HR Interview Practice', desc: 'Answer common HR interview questions with follow-up prompts and feedback.', Icon: MessageSquare },
];

const SPECIAL_EXERCISES = [
  { id: 'tech_explain', name: 'Explain Technical Subjects Simply', desc: 'Practice explaining academic concepts in clear, everyday English (60–90 seconds).', Icon: Cpu },
  { id: 'impromptu', name: 'Impromptu Speaking Exercise', desc: 'Think for 10 seconds and speak persuasively for 60 seconds.', Icon: Zap },
  { id: 'comm_recovery', name: 'Interview Recovery Practice', desc: 'Practice asking for clarification politely and recovering smoothly if you pause.', Icon: RefreshCw },
  { id: 'seven_day_plan', name: '7-Day Placement Study Plan', desc: 'Follow a structured daily schedule across all seven communication skills.', Icon: Calendar },
];

export default function NeuroSpeakLab({ userProfile = {}, setActiveTab }) {
  const userEmail = userProfile?.email || 'guest';
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedTrack, setSelectedTrack] = useState('it_service');
  const [progress, setProgress] = useState({ attempts: [], completed_days: [] });
  const [weights, setWeights] = useState(DEFAULT_SCORING_WEIGHTS);

  const loadProgress = async () => {
    const data = await fetchNeuroSpeakProgress(userEmail);
    setProgress(data || { attempts: [], completed_days: [] });
  };

  useEffect(() => {
    loadProgress();
  }, [userEmail]);

  const attempts = progress.attempts || [];
  const scoredAttempts = attempts.filter((a) => typeof a.score === 'number');
  const readinessScore = scoredAttempts.length > 0
    ? Math.round(scoredAttempts.reduce((s, a) => s + a.score, 0) / scoredAttempts.length)
    : 0;

  const uniqueModules = new Set(attempts.map((a) => a.module_id)).size;
  const uniqueDays = new Set(attempts.map((a) => (a.timestamp || '').slice(0, 10)).filter(Boolean)).size;

  // Compute weakest module from real attempts
  const moduleAverages = {};
  for (const a of scoredAttempts) {
    if (!moduleAverages[a.module_name]) moduleAverages[a.module_name] = [];
    moduleAverages[a.module_name].push(a.score);
  }
  let weakestSkill = 'Complete a module to diagnose';
  let lowestAvg = 101;
  for (const [name, list] of Object.entries(moduleAverages)) {
    const avg = list.reduce((x, y) => x + y, 0) / list.length;
    if (avg < lowestAvg) {
      lowestAvg = avg;
      weakestSkill = `${name} (${Math.round(avg)}%)`;
    }
  }

  const recentAttempts = scoredAttempts.slice(-6);
  const trackObj = PLACEMENT_TRACKS.find((t) => t.id === selectedTrack) || PLACEMENT_TRACKS[0];

  const renderActiveView = () => {
    const commonProps = {
      userEmail,
      track: selectedTrack,
      onBack: () => setActiveView('dashboard'),
      onComplete: loadProgress,
    };

    switch (activeView) {
      case 'reading': return <ReadingPronunciationModule {...commonProps} />;
      case 'listen_repeat': return <ListenRepeatModule {...commonProps} />;
      case 'grammar': return <GrammarModule {...commonProps} />;
      case 'topic_speaking': return <SpeakingChallengeModule mode="topic_speaking" {...commonProps} />;
      case 'tech_explain': return <SpeakingChallengeModule mode="tech_explain" {...commonProps} />;
      case 'impromptu': return <SpeakingChallengeModule mode="impromptu" {...commonProps} />;
      case 'group_discussion': return <GroupDiscussionModule {...commonProps} />;
      case 'corporate_email': return <CorporateEmailModule {...commonProps} />;
      case 'hr_sim': return <HRCommunicationModule mode="hr_sim" {...commonProps} />;
      case 'comm_recovery': return <HRCommunicationModule mode="comm_recovery" {...commonProps} />;
      case 'mock_test': return <FullMockTestModule {...commonProps} weights={weights} />;
      case 'seven_day_plan': return <SevenDayPlanModule completedDays={progress.completed_days || []} onLaunchModule={(id) => setActiveView(id)} onBack={() => setActiveView('dashboard')} />;
      case 'ai_coach': return <AICoachView attempts={attempts} readinessScore={readinessScore} weights={weights} onUpdateWeights={setWeights} onLaunchModule={(id) => setActiveView(id)} onBack={() => setActiveView('dashboard')} />;
      default: return null;
    }
  };

  if (activeView !== 'dashboard') {
    return (
      <div style={{ padding: '24px', maxWidth: '1120px', margin: '0 auto' }}>
        {renderActiveView()}
      </div>
    );
  }

  return (
    <div style={{ padding: '24px', maxWidth: '1180px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Header */}
      <div className="saas-card-spec" style={{ padding: '28px 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ maxWidth: '680px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
            {setActiveTab && (
              <button type="button" onClick={() => setActiveTab('dashboard')} className="btn-secondary-spec" style={{ padding: '4px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ArrowLeft size={13} /> Dashboard
              </button>
            )}
            <span className="pill-tag">Placement Communication Preparation</span>
          </div>
          <h1 style={{ fontSize: '28px', fontWeight: 700, color: 'var(--main-heading)', margin: '0 0 6px 0' }}>
            Communication & Interview Readiness
          </h1>
          <p style={{ fontSize: '14.5px', color: 'var(--body-text)', margin: 0 }}>
            Develop the spoken English, listening accuracy, and professional writing skills required for campus placement assessments, group discussions, and HR interviews.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setActiveView('ai_coach')} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px', fontSize: '13px' }}>
            <Sparkles size={15} color="var(--btn-sage)" /> Personalized Study Guide
          </button>
          <button type="button" onClick={() => setActiveView('mock_test')} className="btn-primary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 20px', fontSize: '13.5px' }}>
            <Play size={15} /> Take Full Communication Assessment
          </button>
        </div>
      </div>

      {/* Dashboard Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
        <div className="saas-card-spec" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Readiness Score</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--btn-sage)', marginTop: '4px' }}>
            {scoredAttempts.length > 0 ? `${readinessScore}%` : '—'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Across scored attempts</div>
        </div>
        <div className="saas-card-spec" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Daily Practice Streak</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--main-heading)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Flame size={20} color="var(--accent-terracotta)" /> {uniqueDays} day{uniqueDays === 1 ? '' : 's'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Active practice days</div>
        </div>
        <div className="saas-card-spec" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Practice Sessions</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--main-heading)', marginTop: '4px' }}>{attempts.length}</div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{uniqueModules}/7 core areas practiced</div>
        </div>
        <div className="saas-card-spec" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Focus Area</div>
          <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--accent-terracotta)', marginTop: '8px' }}>{weakestSkill === 'Complete a module to diagnose' ? 'Complete an exercise to view' : weakestSkill}</div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>Area needing attention</div>
        </div>
      </div>

      {/* Placement Track Selector + Recent Performance Chart */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
        <div className="saas-card-spec" style={{ padding: '20px' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '10px', color: 'var(--main-heading)' }}>
            Company-Oriented Placement Track
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            {PLACEMENT_TRACKS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTrack(t.id)}
                style={{
                  padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                  border: `1px solid ${selectedTrack === t.id ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                  backgroundColor: selectedTrack === t.id ? 'var(--btn-sage)' : '#FCF9F6',
                  color: selectedTrack === t.id ? '#FFFFFF' : 'var(--main-heading)',
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--body-text)', lineHeight: 1.5 }}>
            <strong>{trackObj.companies}:</strong> {trackObj.focus}
          </div>
        </div>

        <div className="saas-card-spec" style={{ padding: '20px' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '10px', color: 'var(--main-heading)' }}>
            Recent Assessment Performance
          </div>
          {recentAttempts.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', padding: '14px 0' }}>
              Complete any module below to see your live score progression chart.
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', height: '90px', paddingTop: '8px' }}>
              {recentAttempts.map((a, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 700 }}>{Math.round(a.score)}%</span>
                  <div style={{ width: '100%', maxWidth: '34px', height: `${Math.max(10, a.score * 0.65)}px`, borderRadius: '6px 6px 0 0', backgroundColor: 'var(--btn-sage)' }} title={a.module_name} />
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '54px' }}>
                    {a.module_name.split(' ')[0]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 7 Core Practice Areas */}
      <div>
        <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--main-heading)', marginBottom: '12px' }}>
          Core Placement Communication Practice
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          {CORE_MODULES.map((m) => {
            const Icon = m.Icon;
            const isRecommended = trackObj.recommendedModules.includes(m.id);
            return (
              <div key={m.id} className="saas-card-spec" style={{ padding: '18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--btn-sage)', backgroundColor: '#EAECE8', padding: '3px 8px', borderRadius: '6px' }}>
                      PART {m.num}
                    </span>
                    {isRecommended && (
                      <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--accent-terracotta)' }}>Recommended</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <Icon size={17} color="var(--btn-sage)" />
                    <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--main-heading)' }}>{m.name}</span>
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--body-text)', margin: 0, lineHeight: 1.45 }}>{m.desc}</p>
                </div>
                <button type="button" onClick={() => setActiveView(m.id)} className="btn-primary-spec" style={{ padding: '8px 14px', fontSize: '12.5px', alignSelf: 'flex-start' }}>
                  Start Practice
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Specialized Challenges & 7-Day Plan */}
      <div>
        <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--main-heading)', marginBottom: '12px' }}>
          Focused Interview Exercises & 7-Day Study Plan
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
          {SPECIAL_EXERCISES.map((ex) => {
            const Icon = ex.Icon;
            return (
              <div key={ex.id} className="saas-card-spec" style={{ padding: '18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                    <Icon size={17} color="var(--accent-terracotta)" />
                    <span style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--main-heading)' }}>{ex.name}</span>
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--body-text)', margin: 0, lineHeight: 1.45 }}>{ex.desc}</p>
                </div>
                <button type="button" onClick={() => setActiveView(ex.id)} className="btn-secondary-spec" style={{ padding: '7px 14px', fontSize: '12.5px', alignSelf: 'flex-start' }}>
                  Start Exercise
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
