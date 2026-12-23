import React, { useState, useEffect } from 'react';
import { ArrowLeft, Sparkles, Sliders } from 'lucide-react';
import { DEFAULT_SCORING_WEIGHTS } from '../../../data/neurospeakData';
import { fetchAICoachAPI } from '../neurospeakApi';

export default function AICoachView({ attempts = [], readinessScore = 0, weights = DEFAULT_SCORING_WEIGHTS, onUpdateWeights, onLaunchModule, onBack }) {
  const [coachData, setCoachData] = useState(null);
  const [loading, setLoading] = useState(false);

  const allWeaknesses = Array.from(new Set(attempts.flatMap((a) => a.weaknesses || []))).filter(Boolean);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAICoachAPI({ attempts: attempts.slice(-10), weaknesses: allWeaknesses, readiness_score: readinessScore })
      .then((res) => { if (active && res) setCoachData(res); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempts.length, readinessScore]);

  return (
    <div className="saas-card-spec" style={{ padding: '28px', maxWidth: '900px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" onClick={onBack} className="btn-secondary-spec" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '12.5px' }}>
          <ArrowLeft size={14} /> Back to Overview
        </button>
        <span className="pill-tag">Personalized Study Guide & Assessment Weights</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#EAECE8' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--btn-sage)', marginBottom: '6px' }}>
            <Sparkles size={16} /> Personalized Communication Diagnosis
          </div>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--main-heading)', lineHeight: 1.55 }}>
            {loading ? 'Analyzing your practice history...' : (coachData?.diagnosis || 'Complete practice modules to unlock deeper pattern-level coaching.')}
          </p>
          {coachData?.daily_target && (
            <div style={{ marginTop: '10px', fontSize: '13px', fontWeight: 700, color: 'var(--main-heading)' }}>
              Today's Target: {coachData.daily_target}
            </div>
          )}
        </div>

        {coachData?.recommended_exercises?.length > 0 && (
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '10px' }}>Recommended Targeted Exercises</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
              {coachData.recommended_exercises.map((ex, i) => (
                <div key={i} style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px' }}>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 700 }}>{ex.title}</div>
                    <div style={{ fontSize: '12.5px', color: 'var(--body-text)', marginTop: '4px' }}>{ex.reason}</div>
                  </div>
                  <button type="button" onClick={() => onLaunchModule(ex.module_id)} className="btn-primary-spec" style={{ padding: '7px 14px', fontSize: '12px', alignSelf: 'flex-start' }}>
                    Practice Now
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Configurable Readiness Weights */}
        <div style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#FCF9F6', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, marginBottom: '10px' }}>
            <Sliders size={15} color="var(--btn-sage)" /> Configurable Readiness Scorecard Weights (%)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
            {Object.entries(weights).map(([k, v]) => (
              <label key={k} style={{ fontSize: '12px', fontWeight: 700, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ textTransform: 'capitalize' }}>{k.replace('_', ' ')}: {v}%</span>
                <input
                  type="range"
                  min={5}
                  max={35}
                  value={v}
                  onChange={(e) => onUpdateWeights({ ...weights, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
