const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const LOCAL_KEY = 'neurospeak_progress_v1';

export async function fetchNeuroSpeakProgress(userEmail = 'guest') {
  try {
    const res = await fetch(`${API_BASE}/api/neurospeak/progress/${encodeURIComponent(userEmail)}`);
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem(`${LOCAL_KEY}_${userEmail}`, JSON.stringify(data));
      return data;
    }
  } catch (_) {}
  try {
    const cached = localStorage.getItem(`${LOCAL_KEY}_${userEmail}`);
    if (cached) return JSON.parse(cached);
  } catch (_) {}
  return { attempts: [], completed_days: [], incorrect_grammar: [] };
}

export async function saveNeuroSpeakAttempt(payload) {
  const email = payload.user_email || 'guest';
  try {
    const cachedRaw = localStorage.getItem(`${LOCAL_KEY}_${email}`);
    const cached = cachedRaw ? JSON.parse(cachedRaw) : { attempts: [], completed_days: [], incorrect_grammar: [] };
    cached.attempts = [...(cached.attempts || []), { ...payload, timestamp: new Date().toISOString() }].slice(-100);
    if (payload.day_completed && !(cached.completed_days || []).includes(payload.day_completed)) {
      cached.completed_days = [...(cached.completed_days || []), payload.day_completed];
    }
    localStorage.setItem(`${LOCAL_KEY}_${email}`, JSON.stringify(cached));
  } catch (_) {}

  try {
    const res = await fetch(`${API_BASE}/api/neurospeak/attempt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
  } catch (_) {}
  return { status: 'saved_local' };
}

export async function evaluateSpeechAPI(payload) {
  try {
    const res = await fetch(`${API_BASE}/api/neurospeak/evaluate-speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
  } catch (_) {}

  // Deterministic client fallback if backend unreachable
  const text = (payload.transcript || '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  const wpm = Math.round((words.length / Math.max(1, payload.duration_seconds || 30)) * 60);
  const score = words.length === 0 ? 0 : Math.min(92, Math.max(45, 55 + Math.min(30, words.length)));
  return {
    overall_score: score,
    word_count: words.length,
    wpm,
    filler_count: 0,
    metrics: { fluency: score, grammar: score, clarity: score, relevance: score, organization: score },
    grammar_mistakes: [],
    corrected_examples: [],
    pronunciation_notes: [],
    strengths: words.length > 0 ? [`Recorded ${words.length} words at ${wpm} WPM.`] : [],
    weaknesses: words.length === 0 ? ['No spoken response recorded.'] : ['Add more concrete examples.'],
    suggestions: ['Practice structured 60-second responses with steady pacing.'],
  };
}

export async function evaluateEmailAPI(payload) {
  try {
    const res = await fetch(`${API_BASE}/api/neurospeak/evaluate-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
  } catch (_) {}
  const words = (payload.body || '').trim().split(/\s+/).filter(Boolean).length;
  const score = words >= 25 ? 78 : words > 0 ? 55 : 0;
  return {
    overall_score: score,
    word_count: words,
    scores: { grammar: score, tone: score, clarity: score },
    grammar_issues: words < 15 ? ['Email body is too brief for a formal workplace update.'] : [],
    tone_feedback: 'Keep greeting, context, action items, and sign-off clear.',
    improved_subject: payload.subject || `Update: ${payload.category}`,
    improved_body: `Dear Team,\n\n${payload.body || ''}\n\nBest regards,\n[Your Name]`,
  };
}

export async function sendGDTurnAPI(payload) {
  try {
    const res = await fetch(`${API_BASE}/api/neurospeak/gd-turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
  } catch (_) {}
  if (payload.finalize) {
    return {
      evaluation: {
        overall_score: 76,
        relevance: 78,
        clarity: 76,
        logical_reasoning: 74,
        respectful_disagreement: 80,
        initiation: 75,
        summarization: 72,
        strengths: ['Contributed constructively to the group discussion.'],
        improvements: ['Back viewpoints with specific metrics or examples.'],
      },
    };
  }
  return {
    turns: [
      { speaker: 'Aarav', role: 'Analytical Participant', text: 'Good point. Let us also weigh the long-term scalability and onboarding impact.' },
      { speaker: 'Priya', role: 'Supportive Participant', text: 'I agree with that balance—structured mentorship helps freshers adapt faster.' },
    ],
  };
}

export async function sendHRTurnAPI(payload) {
  try {
    const res = await fetch(`${API_BASE}/api/neurospeak/hr-turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
  } catch (_) {}
  return {
    score: 76,
    feedback: 'Good structure. Highlight your individual ownership and measurable outcome more explicitly.',
    improved_answer: 'In my final-year project, I owned the testing and API integration, cutting defect turnaround by 30%.',
    follow_up_question: 'What was the toughest trade-off you had to make in that project?',
  };
}

export async function fetchAICoachAPI(payload) {
  try {
    const res = await fetch(`${API_BASE}/api/neurospeak/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
  } catch (_) {}
  return null;
}
