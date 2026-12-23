import React, { useState, useEffect, useMemo } from 'react';
import { Sparkles, Eye, ChevronDown, ChevronUp, Check } from 'lucide-react';

const TIPS = {
  eyebrow: [
    'Unclench your forehead and soften your eyebrows. Take one slow breath before continuing.',
    'You are thinking carefully—drop your shoulders and let your expression relax.',
    'A calm forehead signals steady focus. Pause for two seconds before your next point.',
  ],
  eyeStrain: [
    'Your eyes look slightly strained. Blink naturally and soften your gaze toward the screen.',
    'Take a quick 2-second blink reset between thoughts to keep your eyes comfortable.',
    'Relax your focus—there is no need to stare intensely to give a great answer.',
  ],
  lipTension: [
    'Notice any jaw or lip tightness? Slightly relax your jaw before starting your sentence.',
    'Speak at a comfortable, natural pace. Clarity always matters more than speed.',
  ],
  elevated: [
    'You are doing fine. Take a slow inhale for 4 seconds, exhale for 6 seconds, and start simple.',
    'One thoughtful sentence is better than rushing. Organize your idea, then speak calmly.',
  ],
  steady: [
    'Calm, focused presence. Keep speaking at this natural, steady pace.',
    'Great composure—trust your preparation and build your answer step by step.',
    'Clear thinking comes from a relaxed mind. Keep going smoothly.',
  ],
};

const RELAX_STEPS = [
  'Relax forehead & eyebrows',
  'Drop shoulders away from ears',
  'Take one slow exhale',
];

export default function MotivationRelaxPanel({ faceTelemetry = {} }) {
  const [collapsed, setCollapsed] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [checked, setChecked] = useState({});

  const eyebrowStrain = faceTelemetry?.eyebrowStrain || 0;
  const eyeStrain = faceTelemetry?.eyeStrain || 0;
  const lipTension = faceTelemetry?.lipTension || 0;
  const stressTier = faceTelemetry?.stressTier || 'steady';
  const deviceTier = faceTelemetry?.deviceConfidenceTier || 'none';
  const repeatedGlances = faceTelemetry?.repeatedGlanceCount || 0;

  useEffect(() => {
    const t = setInterval(() => setTipIndex((i) => i + 1), 28000);
    return () => clearInterval(t);
  }, []);

  const signalKey = useMemo(() => {
    if (stressTier === 'elevated') return 'elevated';
    if (eyebrowStrain >= 42) return 'eyebrow';
    if (eyeStrain >= 45) return 'eyeStrain';
    if (lipTension >= 45) return 'lipTension';
    return 'steady';
  }, [stressTier, eyebrowStrain, eyeStrain, lipTension]);

  const activeList = TIPS[signalKey] || TIPS.steady;
  const activeTip = activeList[tipIndex % activeList.length];

  const tierMeta =
    stressTier === 'elevated'
      ? { label: 'Take a Breather', bg: '#FDF6F2', color: 'var(--accent-terracotta)' }
      : stressTier === 'light'
      ? { label: 'Light Tension', bg: '#F7F1EB', color: '#8A5A44' }
      : { label: 'Steady & Calm', bg: '#EAECE8', color: 'var(--btn-sage)' };

  const toggleStep = (idx) => {
    setChecked((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="saas-card-spec" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Sparkles size={15} color="var(--btn-sage)" />
          <span style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
            Focus & Relaxation Support
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{
            fontSize: '11px',
            fontWeight: 700,
            padding: '3px 9px',
            borderRadius: '999px',
            backgroundColor: tierMeta.bg,
            color: tierMeta.color,
            border: '1px solid var(--border-color)',
          }}>
            {tierMeta.label}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: '2px' }}
            title={collapsed ? 'Expand support panel' : 'Collapse support panel'}
          >
            {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {/* Motivation Message */}
          <div style={{
            padding: '11px 14px',
            borderRadius: '10px',
            backgroundColor: '#FCF9F6',
            border: '1px solid var(--border-color)',
            fontSize: '13px',
            lineHeight: 1.5,
            color: 'var(--main-heading)',
            fontFamily: 'var(--font-body)',
          }}>
            {activeTip}
          </div>

          {/* Gentle Expression Indicators (No intimidating percentages) */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '11.5px', fontWeight: 600 }}>
            <span style={{ padding: '3px 9px', borderRadius: '8px', backgroundColor: eyebrowStrain >= 42 ? '#FDF6F2' : '#EAECE8', color: eyebrowStrain >= 42 ? 'var(--accent-terracotta)' : 'var(--btn-sage)' }}>
              Eyebrows: {eyebrowStrain >= 42 ? 'Tense' : 'Relaxed'}
            </span>
            <span style={{ padding: '3px 9px', borderRadius: '8px', backgroundColor: eyeStrain >= 45 ? '#FDF6F2' : '#EAECE8', color: eyeStrain >= 45 ? 'var(--accent-terracotta)' : 'var(--btn-sage)' }}>
              Eyes: {eyeStrain >= 45 ? 'Strained' : 'Comfortable'}
            </span>
            <span style={{ padding: '3px 9px', borderRadius: '8px', backgroundColor: lipTension >= 45 ? '#FDF6F2' : '#EAECE8', color: lipTension >= 45 ? 'var(--accent-terracotta)' : 'var(--btn-sage)' }}>
              Expression: {lipTension >= 45 ? 'Slightly Tense' : 'Calm'}
            </span>
          </div>

          {/* Quick 3-Step Relaxation Checklist */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {RELAX_STEPS.map((step, i) => {
              const done = Boolean(checked[i]);
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() => toggleStep(i)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: done ? '#EAECE8' : '#FCF9F6',
                    color: done ? 'var(--btn-sage)' : 'var(--body-text)',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span style={{
                    width: '15px',
                    height: '15px',
                    borderRadius: '4px',
                    border: `1.5px solid ${done ? 'var(--btn-sage)' : 'var(--border-color)'}`,
                    backgroundColor: done ? 'var(--btn-sage)' : 'transparent',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    {done && <Check size={10} color="#FFFFFF" strokeWidth={3} />}
                  </span>
                  {step}
                </button>
              );
            })}
          </div>

          {/* Calm Screen-Focus Reminder (Only when eye movement / device check triggers) */}
          {deviceTier !== 'none' && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 12px',
              borderRadius: '9px',
              backgroundColor: deviceTier === 'high' ? '#FDF6F2' : '#F7F1EB',
              border: `1px solid ${deviceTier === 'high' ? 'var(--accent-terracotta)' : '#E0CEC4'}`,
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--main-heading)',
            }}>
              <Eye size={14} color="var(--accent-terracotta)" style={{ flexShrink: 0 }} />
              <span>
                {deviceTier === 'high'
                  ? `Please keep your focus on the screen${repeatedGlances >= 2 ? ` (${repeatedGlances} recent off-screen glances noted)` : ''}.`
                  : 'Friendly reminder: keep your eyes comfortably near the camera view.'}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
