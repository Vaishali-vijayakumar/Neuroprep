import React from 'react';
import { ArrowLeft, CheckCircle2, Circle, Play } from 'lucide-react';
import { SEVEN_DAY_PLAN } from '../../../data/neurospeakData';

export default function SevenDayPlanModule({ completedDays = [], onLaunchModule, onBack }) {
  const doneCount = SEVEN_DAY_PLAN.filter((d) => completedDays.includes(d.day)).length;
  const pct = Math.round((doneCount / SEVEN_DAY_PLAN.length) * 100);

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '880px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to NeuroSpeak
        </button>
        <span className="pill-tag">7-Day Placement Communication Plan • {pct}% Complete</span>
      </div>

      <h2 style={{ fontSize: '22px', fontWeight: 700, margin: '0 0 6px 0' }}>Seven-Day Placement Communication Challenge</h2>
      <p style={{ fontSize: '14px', color: 'var(--body-text)', marginBottom: '18px' }}>
        Complete one structured communication pillar each day to build readiness for IT placement rounds.
      </p>

      <div style={{ height: '8px', borderRadius: '999px', backgroundColor: '#EAECE8', overflow: 'hidden', marginBottom: '20px' }}>
        <div style={{ width: `${pct}%`, height: '100%', backgroundColor: 'var(--btn-sage)', transition: 'width 0.4s ease' }} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {SEVEN_DAY_PLAN.map((item) => {
          const isDone = completedDays.includes(item.day);
          return (
            <div
              key={item.day}
              style={{
                padding: '14px 18px',
                borderRadius: '12px',
                backgroundColor: isDone ? '#F3F7F4' : '#FCF9F6',
                border: `1px solid ${isDone ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1 }}>
                {isDone ? <CheckCircle2 size={20} color="var(--btn-sage)" /> : <Circle size={20} color="var(--text-muted)" />}
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--main-heading)' }}>
                    Day {item.day}: {item.title}
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--body-text)', marginTop: '2px' }}>{item.task}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onLaunchModule(item.moduleId)}
                className={isDone ? 'btn-secondary-spec' : 'btn-primary-spec'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 14px', fontSize: '12px' }}
              >
                <Play size={12} /> {isDone ? 'Practice Again' : 'Start Day'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
