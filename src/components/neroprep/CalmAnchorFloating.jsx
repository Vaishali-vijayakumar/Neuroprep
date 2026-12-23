import React, { useState } from 'react';
import { Wind, ChevronDown, ChevronUp, Power } from 'lucide-react';

/**
 * CalmAnchorFloating
 * ------------------
 * Collapsible floating Calm Anchor widget.
 * Preserves box-breathing guidance and attention anchor status without
 * interrupting the interviewer's audio playback.
 */
export default function CalmAnchorFloating({
  isActive,
  onToggleActive,
  breathPhase,
  breathSeconds,
  stressLoad = 0,
}) {
  const [expanded, setExpanded] = useState(false);

  const phaseName = breathPhase?.name || 'Inhale';
  const phaseHint = breathPhase?.hint || 'Slowly breathe in calm focus';
  const isHold = breathPhase?.key === 'hold1' || breathPhase?.key === 'hold2';

  return (
    <div style={{
      position: 'fixed',
      bottom: '20px',
      left: '24px',
      zIndex: 60,
      fontFamily: 'var(--font-body)',
    }}>
      {expanded ? (
        <div style={{
          width: '300px',
          borderRadius: '16px',
          background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.98) 0%, rgba(246, 240, 234, 0.96) 100%)',
          border: '1.5px solid var(--border-color)',
          boxShadow: '0 12px 32px rgba(52, 52, 58, 0.14)',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          backdropFilter: 'blur(12px)',
        }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Wind size={16} color="var(--btn-sage)" />
              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
                Calm Anchor
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={onToggleActive}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 9px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: '1px solid var(--border-color)',
                  backgroundColor: isActive ? 'var(--btn-sage)' : '#FCF9F6',
                  color: isActive ? '#FFFFFF' : 'var(--text-muted)',
                }}
                title={isActive ? 'Deactivate Calm Anchor' : 'Activate Calm Anchor'}
              >
                <Power size={11} />
                {isActive ? 'Active' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  padding: '2px',
                }}
                title="Collapse Calm Anchor"
              >
                <ChevronDown size={16} />
              </button>
            </div>
          </div>

          {/* Breathing Circle */}
          {isActive ? (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '10px 12px',
              borderRadius: '12px',
              backgroundColor: '#FCF9F6',
              border: '1px solid var(--border-color)',
            }}>
              <div style={{
                width: '54px',
                height: '54px',
                borderRadius: '50%',
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                border: `2px solid ${isHold ? 'var(--accent-terracotta)' : 'var(--btn-sage)'}`,
                background: isHold ? '#F5EAE4' : '#EAEFE8',
                transform: breathPhase?.key === 'inhale' || breathPhase?.key === 'hold1' ? 'scale(1.08)' : 'scale(0.94)',
                transition: 'transform 1.2s ease, border-color 0.5s ease',
              }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--main-heading)' }}>{phaseName}</span>
                <span style={{ fontSize: '11px', fontWeight: 700, color: isHold ? 'var(--accent-terracotta)' : 'var(--btn-sage)' }}>
                  {breathSeconds}s
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--main-heading)' }}>
                  4-4-4-4 Breathing Guide
                </span>
                <span style={{ fontSize: '11.5px', color: 'var(--body-text)', lineHeight: 1.35 }}>
                  {phaseHint}
                </span>
                <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Audio continues uninterrupted
                </span>
              </div>
            </div>
          ) : (
            <div style={{
              padding: '10px 12px',
              borderRadius: '12px',
              backgroundColor: '#FCF9F6',
              border: '1px solid var(--border-color)',
              fontSize: '12px',
              color: 'var(--text-muted)',
              lineHeight: 1.4,
            }}>
              Calm Anchor is paused. Activate anytime for quiet 4s inhale / 4s exhale pacing.
            </div>
          )}

          {/* Attention Anchor Status */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11.5px',
            color: 'var(--body-text)',
            paddingTop: '2px',
          }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
              <span style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: stressLoad >= 60 ? 'var(--accent-terracotta)' : 'var(--btn-sage)',
              }} />
              Attention Anchor: {isActive ? 'Active' : 'Standby'}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
              {stressLoad >= 60 ? 'Elevated pace' : 'Steady'}
            </span>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            padding: '8px 14px',
            borderRadius: '999px',
            background: 'linear-gradient(168deg, rgba(254, 252, 250, 0.96) 0%, rgba(246, 240, 234, 0.94) 100%)',
            border: '1.5px solid var(--border-color)',
            boxShadow: '0 6px 20px rgba(52, 52, 58, 0.12)',
            cursor: 'pointer',
            backdropFilter: 'blur(10px)',
          }}
          title="Expand Calm Anchor breathing & attention guide"
        >
          <span style={{
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor: isActive ? 'var(--btn-sage)' : 'var(--text-muted)',
            boxShadow: isActive ? '0 0 0 3px rgba(82, 98, 87, 0.2)' : 'none',
          }} />
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--main-heading)', fontFamily: 'var(--font-heading)' }}>
            Calm Anchor
          </span>
          {isActive && (
            <span style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: '#EAECE8',
              color: 'var(--btn-sage)',
            }}>
              {phaseName} {breathSeconds}s
            </span>
          )}
          <ChevronUp size={14} color="var(--text-muted)" />
        </button>
      )}
    </div>
  );
}
