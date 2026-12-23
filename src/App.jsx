import React, { useState, useEffect } from 'react';
import LandingPage from './components/LandingPage';
import AuthModal from './components/AuthModal';
import Navigation from './components/Navigation';
import Dashboard from './components/Dashboard';
import AptitudePractice from './components/AptitudePractice';
import CodingAssessment from './components/CodingAssessment';
import CompanyPrep from './components/CompanyPrep';
import UserProfile from './components/UserProfile';
import MoodAssessment from './components/MoodAssessment';
import ThoughtJournal from './components/ThoughtJournal';
import CognitiveReappraisal from './components/CognitiveReappraisal';
import StressRecovery from './components/StressRecovery';
import NeroprepEngine from './components/neroprep/NeroprepEngine';
import Gamification from './components/Gamification';
import DailyChallengeArena from './components/DailyChallengeArena';
import Reports from './components/Reports';
import NeuroSpeakLab from './components/neurospeak/NeuroSpeakLab';
import PlacementRoadmap from './components/PlacementRoadmap';
import PuzzlesAndSheets from './components/PuzzlesAndSheets';
import PlacementResourceRAG from './components/PlacementResourceRAG';
import PivotChat from './features/pivot/components/PivotChat';
import { DISTORTIONS } from './services/aiEngine';
import { dbService, supabase } from './services/db';
import { recordActivity } from './services/gamificationService';

const SESSION_STORAGE_KEY = 'neuroprep_user_session';

export default function App() {
  // Start unauthenticated — Supabase session is verified asynchronously below
  const [session, setSession] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [sessionLoading, setSessionLoading] = useState(true); // show nothing until verified

  // Verify session with Supabase on every app load — reject stale localStorage sessions
  useEffect(() => {
    let mounted = true;
    const verifySession = async () => {
      try {
        const { data: { session: sbSession } } = await supabase.auth.getSession();
        if (!mounted) return;
        if (sbSession?.user) {
          const userEmail = sbSession.user.email?.toLowerCase();

          // Fetch profile directly from Supabase profiles table
          let profileData = await dbService.getUserProfile(userEmail);

          // If auth user exists in Supabase Auth but has no row in profiles table, create it now!
          if (!profileData) {
            const fallbackProfile = {
              id: sbSession.user.id,
              email: userEmail,
              name: sbSession.user.user_metadata?.name || userEmail.split('@')[0],
              college: sbSession.user.user_metadata?.college || '',
              department: sbSession.user.user_metadata?.department || '',
              graduationYear: Number(sbSession.user.user_metadata?.graduation_year) || 2026,
              graduation_year: Number(sbSession.user.user_metadata?.graduation_year) || 2026,
            };
            profileData = await dbService.saveUserProfile(userEmail, fallbackProfile);
          }

          const userProfile = {
            id: sbSession.user.id,
            email: userEmail,
            name: profileData?.name || sbSession.user.user_metadata?.name || userEmail.split('@')[0],
            college: profileData?.college || sbSession.user.user_metadata?.college || '',
            department: profileData?.department || sbSession.user.user_metadata?.department || '',
            graduationYear: profileData?.graduationYear ?? profileData?.graduation_year ?? 2026,
            graduation_year: profileData?.graduation_year ?? profileData?.graduationYear ?? 2026,
          };

          setSession(userProfile);
          setProfile(prev => ({ ...prev, ...userProfile }));
          setIsAuthenticated(true);
          setIsLanding(false);
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(userProfile));
        } else {
          // No valid Supabase session — clear any stale localStorage session
          localStorage.removeItem(SESSION_STORAGE_KEY);
          setSession(null);
          setIsAuthenticated(false);
          setIsLanding(true);
        }
      } catch (e) {
        console.warn('Session verification failed:', e);
        // On error, clear session to be safe
        localStorage.removeItem(SESSION_STORAGE_KEY);
        if (mounted) { setIsAuthenticated(false); setIsLanding(true); }
      } finally {
        if (mounted) setSessionLoading(false);
      }
    };
    verifySession();

    // Subscribe to Supabase auth changes (logout, token expiry, etc.)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, sbSession) => {
      if (!sbSession) {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        setIsAuthenticated(false);
        setIsLanding(true);
        setSession(null);
      }
    });

    return () => { mounted = false; subscription?.unsubscribe(); };
  }, []);

  const TAB_STORAGE_KEY = 'neuroprep_active_tab';
  const [isLanding, setIsLanding] = useState(true); // default: show landing until Supabase confirms auth

  const [activeTab, setActiveTab] = useState(() => {
    try {
      let path = window.location.pathname.replace(/^\/+/, '').split('/')[0];
      if (path === 'interview') path = 'mock';
      if (path && path !== 'index.html') return path;
      let hash = window.location.hash.replace(/^#/, '');
      if (hash === 'interview') hash = 'mock';
      if (hash) return hash;
      // Always default to dashboard — do not restore last tab from localStorage
    } catch (e) {}
    return 'dashboard';
  });

  const resetScrollToTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    const root = document.getElementById('root');
    if (root) root.scrollTop = 0;
    const main = document.querySelector('main');
    if (main) main.scrollTop = 0;
  };

  // Sync activeTab with localStorage, clean pathname URL, and enforce top scroll on tab change
  useEffect(() => {
    try {
      localStorage.setItem(TAB_STORAGE_KEY, activeTab);
      const targetPath = activeTab === 'dashboard' ? '/' : `/${activeTab}`;
      if (window.location.pathname !== targetPath || window.location.hash) {
        window.history.replaceState(null, '', targetPath);
      }
    } catch (e) {}

    resetScrollToTop();
    const raf = requestAnimationFrame(resetScrollToTop);
    const t1 = setTimeout(resetScrollToTop, 50);
    const t2 = setTimeout(resetScrollToTop, 150);
    const t3 = setTimeout(resetScrollToTop, 300);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [activeTab]);

  // Window load, DOM ready and focus listener to always ensure top view
  useEffect(() => {
    resetScrollToTop();
    window.addEventListener('load', resetScrollToTop);
    window.addEventListener('neuroprep-scroll-top', resetScrollToTop);
    return () => {
      window.removeEventListener('load', resetScrollToTop);
      window.removeEventListener('neuroprep-scroll-top', resetScrollToTop);
    };
  }, []);

  // Support browser Back/Forward navigation through popstate & path/hash
  useEffect(() => {
    const handleLocationChange = () => {
      const path = window.location.pathname.replace(/^\/+/, '').split('/')[0];
      const hash = window.location.hash.replace(/^#/, '');
      const current = path || hash || 'dashboard';
      if (current && current !== activeTab) {
        setActiveTab(current);
      }
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, [activeTab]);

  // Student profile — always starts empty; set by Supabase session verification above
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    college: '',
    department: '',
    cgpa: '',
    graduationYear: '',
    skills: [],
    targetCompany: '',
    targetRole: ''
  });

  // Keep saved profile and session in sync whenever profile changes
  useEffect(() => {
    if (profile?.email) {
      dbService.saveUserProfile(profile.email, profile);
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
      } catch (e) {}
    }
  }, [profile]);

  // User email key for per-user scoped data
  const userEmail = profile?.email || 'guest';

  const [moodState, setMoodState] = useState({
    emoji: '',
    label: 'Not Checked-in',
    stress: 0,
    confidence: 0
  });

  // Load per-user journals — starts empty, loaded after session verification
  const [journalEntries, setJournalEntries] = useState([]);

  const [selectedDistortion, setSelectedDistortion] = useState(DISTORTIONS.CATASTROPHIZING);

  const [codingState, setCodingState] = useState(() => {
    const cs = dbService.getTestScore('coding', userEmail);
    return {
      score: cs?.score || 0,
      solvedCount: cs?.solvedCount || 0,
      lastUpdated: cs?.date || null
    };
  });

  const [aptitudeState, setAptitudeState] = useState(() => {
    const as = dbService.getTestScore('aptitude', userEmail);
    return {
      score: as?.score || 0,
      accuracy: as?.accuracy || 0,
      totalTests: as?.totalTests || 0,
      lastUpdated: as?.date || null
    };
  });

  const [speechScore, setSpeechScore] = useState(() => {
    const ss = dbService.getTestScore('speech', userEmail);
    return ss ? { score: ss.score, lastUpdated: ss.date } : { score: 0, lastUpdated: null };
  });

  const [interviewState, setInterviewState] = useState(() => {
    const is = dbService.getTestScore('interview', userEmail);
    return {
      lastScore: is?.score || 0,
      commScore: speechScore?.score || 0,
      totalCompleted: is?.totalCompleted || 0,
      lastReport: null,
      lastUpdated: is?.date || null
    };
  });

  // Persist individual test scores to per-user scoped keys whenever they change
  useEffect(() => {
    if (codingState.score > 0) {
      dbService.saveTestScore('coding', codingState.score, userEmail, { solvedCount: codingState.solvedCount });
    }
  }, [codingState.score]);

  useEffect(() => {
    if (aptitudeState.score > 0) {
      dbService.saveTestScore('aptitude', aptitudeState.score, userEmail, { 
        accuracy: aptitudeState.accuracy,
        totalTests: aptitudeState.totalTests 
      });
    }
  }, [aptitudeState.score]);

  useEffect(() => {
    if (interviewState.lastScore > 0) {
      dbService.saveTestScore('interview', interviewState.lastScore, userEmail, { totalCompleted: interviewState.totalCompleted });
    }
    if (interviewState.commScore > 0) {
      dbService.saveTestScore('speech', interviewState.commScore, userEmail);
    }
  }, [interviewState.lastScore, interviewState.commScore]);

  useEffect(() => {
    if (moodState.stress > 0) {
      dbService.saveTestScore('mood', moodState.stress, userEmail, { label: moodState.label });
    }
  }, [moodState.stress]);

  // Also keep merged readiness score for overall calculation
  useEffect(() => {
    if (codingState.score > 0 || interviewState.lastScore > 0 || moodState.stress > 0) {
      dbService.saveReadinessScore({
        codingScore: codingState.score,
        interviewScore: interviewState.lastScore,
        speechScore: interviewState.commScore,
        stressScore: moodState.stress,
        solvedCount: codingState.solvedCount,
        totalInterviews: interviewState.totalCompleted
      }, userEmail);
    }
  }, [codingState.score, interviewState.lastScore, interviewState.commScore, moodState.stress]);

  // Helper to asynchronously load all user data from Supabase / dbService
  const loadUserData = async (email) => {
    if (!email || email === 'guest') return;
    try {
      const [journals, cs, is, ss, ms, as] = await Promise.all([
        dbService.getJournalsForUser(email),
        dbService.getTestScore('coding', email),
        dbService.getTestScore('interview', email),
        dbService.getTestScore('speech', email),
        dbService.getTestScore('mood', email),
        dbService.getTestScore('aptitude', email)
      ]);
      if (journals) setJournalEntries(journals);
      if (cs) setCodingState({ score: cs.score || 0, solvedCount: cs.solvedCount || 0, lastUpdated: cs.date || null });
      if (as) setAptitudeState(prev => ({ ...prev, score: as.score || 0, accuracy: as.accuracy || 0, totalTests: as.totalTests || 0, lastUpdated: as.date || null }));
      if (is || ss) {
        setInterviewState(prev => ({
          ...prev,
          lastScore: is?.score || 0,
          commScore: ss?.score || 0,
          totalCompleted: is?.totalCompleted || 0,
          lastUpdated: is?.date || null
        }));
      }
      if (ms) {
        setMoodState(prev => ({
          ...prev,
          stress: ms.score || 0,
          label: ms.label || (ms.score >= 7 ? 'Anxious' : ms.score > 0 ? 'Moderate' : 'Not Checked-in'),
          lastUpdated: ms.date || null
        }));
      }
    } catch (e) {
      console.warn('Error loading user data from db:', e);
    }
  };

  // Reload journals & test scores whenever user email changes (after login or verification)
  useEffect(() => {
    if (userEmail && userEmail !== 'guest') {
      loadUserData(userEmail);
    }
  }, [userEmail]);

  // Live synchronization for all performance scores across modules
  useEffect(() => {
    const handleScoreUpdate = (e) => {
      const { testType, score, solvedCount, accuracy, totalTests, label, confidence } = e.detail || {};
      if (testType === 'coding') {
        setCodingState((prev) => ({ ...prev, score: Number(score) || 0, solvedCount: solvedCount ?? prev.solvedCount, lastUpdated: new Date().toLocaleDateString() }));
      } else if (testType === 'interview') {
        setInterviewState((prev) => ({ ...prev, lastScore: Number(score) || 0, totalCompleted: (prev.totalCompleted || 0) + 1, lastUpdated: new Date().toLocaleDateString() }));
      } else if (testType === 'speech') {
        setInterviewState((prev) => ({ ...prev, commScore: Number(score) || 0 }));
      } else if (testType === 'aptitude') {
        setAptitudeState((prev) => ({ ...prev, score: Number(score) || 0, accuracy: accuracy ?? prev.accuracy, totalTests: totalTests ?? (prev.totalTests || 0) + 1, lastUpdated: new Date().toLocaleDateString() }));
      } else if (testType === 'mood') {
        setMoodState((prev) => ({ ...prev, stress: Number(score) || 0, label: label || prev.label, confidence: confidence ?? prev.confidence }));
      }
    };

    window.addEventListener('neuroprep-score-update', handleScoreUpdate);
    return () => window.removeEventListener('neuroprep-score-update', handleScoreUpdate);
  }, []);

  const handleOpenAuth = (mode = 'login') => {
    const norm = (mode === 'signup' || mode === 'register') ? 'register' : (mode === 'forgot' ? 'forgot' : 'login');
    setAuthMode(norm);
    setAuthModalOpen(true);
  };

  const handleLoginSuccess = async (userData) => {
    const email = userData.email || 'guest';
    const newProfile = { ...profile, ...userData };
    setProfile(newProfile);
    setIsAuthenticated(true);
    setAuthModalOpen(false);
    setIsLanding(false);
    setActiveTab('dashboard');

    // Reload all data for this user
    await loadUserData(email);

    // Save session in localStorage so page refresh stays logged in
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newProfile));
    } catch (e) {
      console.error("Failed to save session:", e);
    }
  };

  const handleSignOut = () => {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem('neuroprep_explore_mode');
      if (supabase?.auth) {
        supabase.auth.signOut().catch(() => {});
      }
    } catch (e) {}
    setIsAuthenticated(false);
    setIsLanding(true);
    setSession(null);
    setJournalEntries([]);
  };

  const handleGoHome = () => {
    if (!isAuthenticated) {
      setIsLanding(true);
    } else {
      setActiveTab('dashboard');
    }
  };

  // Journal save handler — persists to per-user db and updates state
  const handleSaveJournalEntry = async (entry) => {
    const updated = await dbService.saveJournalForUser(entry, userEmail);
    setJournalEntries(updated);
    recordActivity(userEmail, 'journal');
  };

  // Journal delete handler — removes from per-user db and updates state
  const handleDeleteJournalEntry = async (entryId) => {
    const updated = await dbService.deleteJournalEntryForUser(entryId, userEmail);
    setJournalEntries(updated);
  };

  // Journal clear all handler
  const handleClearAllJournalEntries = async () => {
    const updated = await dbService.clearAllJournalsForUser(userEmail);
    setJournalEntries(updated);
  };

  // Event listener for navigation from sidebar
  useEffect(() => {
    const handleNavEvent = (e) => {
      if (e.detail) {
        setActiveTab(e.detail);
      }
    };
    window.addEventListener('neuroprep-nav', handleNavEvent);
    return () => window.removeEventListener('neuroprep-nav', handleNavEvent);
  }, []);

  // Show nothing (or a minimal spinner) while Supabase verifies the session
  if (sessionLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-page, #FAF8F5)', fontFamily: 'var(--font-main, Inter, sans-serif)' }}>
        <div style={{ textAlign: 'center', color: 'var(--body-text, #6B7280)' }}>
          <div style={{ width: '36px', height: '36px', border: '3px solid #E5E7EB', borderTopColor: 'var(--btn-sage, #5B6B55)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          <p style={{ fontSize: '0.88rem', margin: 0 }}>Loading NeuroPrep...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LandingPage
          onOpenAuth={handleOpenAuth}
        />

        {authModalOpen && (
          <AuthModal
            initialMode={authMode}
            onClose={() => setAuthModalOpen(false)}
            onLoginSuccess={handleLoginSuccess}
          />
        )}
      </>
    );
  }

  return (
    <div style={{ minHeight: '100vh', color: 'var(--text-body)' }}>
      <Navigation 
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        userProfile={profile} 
        onSignOut={handleSignOut}
        onGoHome={handleGoHome}
      />

      <main style={{ marginLeft: 0, marginTop: '0', minHeight: 'calc(100vh - 80px)', display: 'flex', flexDirection: 'column' }}>
        {activeTab === 'dashboard' && (
          <Dashboard 
            profile={profile} 
            moodState={moodState} 
            setMoodState={setMoodState}
            journalEntries={journalEntries}
            setJournalEntries={setJournalEntries}
            interviewState={interviewState} 
            codingState={codingState} 
            aptitudeState={aptitudeState}
            setActiveTab={setActiveTab} 
            setSelectedDistortion={setSelectedDistortion}
          />
        )}

        {activeTab === 'roadmap' && (
          <PlacementRoadmap setActiveTab={setActiveTab} />
        )}

        {activeTab === 'sheets' && (
          <PuzzlesAndSheets setActiveTab={setActiveTab} />
        )}

        {activeTab === 'aptitude' && (
          <AptitudePractice 
            aptitudeState={aptitudeState} 
            setAptitudeState={setAptitudeState} 
            userEmail={userEmail}
            setActiveTab={setActiveTab} 
          />
        )}

        {activeTab === 'coding' && (
          <CodingAssessment codingState={codingState} setCodingState={setCodingState} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'company' && (
          <CompanyPrep setActiveTab={setActiveTab} />
        )}

        {(activeTab === 'mock' || activeTab === 'interview') && (
          <NeroprepEngine userEmail={userEmail} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'mood' && (
          <MoodAssessment moodState={moodState} setMoodState={setMoodState} setActiveTab={setActiveTab} userEmail={userEmail} />
        )}

        {activeTab === 'journal' && (
          <ThoughtJournal 
            journalEntries={journalEntries} 
            onSaveEntry={handleSaveJournalEntry}
            onDeleteEntry={handleDeleteJournalEntry}
            onClearAllEntries={handleClearAllJournalEntries}
            setActiveTab={setActiveTab} 
            setSelectedDistortion={setSelectedDistortion}
            userEmail={userEmail}
          />
        )}

        {activeTab === 'cbt' && (
          <CognitiveReappraisal selectedDistortion={selectedDistortion} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'recovery' && (
          <StressRecovery setActiveTab={setActiveTab} />
        )}

        {activeTab === 'profile' && (
          <UserProfile profile={profile} setProfile={setProfile} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'gamification' && (
          <Gamification 
            profile={profile}
            codingState={codingState} 
            interviewState={interviewState} 
            aptitudeState={aptitudeState}
            journalEntries={journalEntries}
            userEmail={userEmail}
            setActiveTab={setActiveTab} 
          />
        )}

        {activeTab === 'daily-challenge' && (
          <DailyChallengeArena 
            userEmail={userEmail} 
            setActiveTab={setActiveTab}
            onProblemSolved={() => {
              const cs = dbService.getTestScore('coding', userEmail);
              const solvedCount = (cs?.solvedCount || 0) + 1;
              const score = Math.min(100, Math.round((solvedCount / 396) * 100));
              setCodingState({ score, solvedCount, lastUpdated: new Date().toLocaleDateString() });
            }}
          />
        )}

        {activeTab === 'neurospeak' && (
          <NeuroSpeakLab userProfile={profile} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'reports' && (
          <Reports 
            profile={profile} 
            moodState={moodState} 
            interviewState={interviewState} 
            codingState={codingState} 
            aptitudeState={aptitudeState}
            setActiveTab={setActiveTab} 
          />
        )}

        {(activeTab === 'placer-rag' || activeTab === 'resources') && (
          <PlacementResourceRAG 
            profile={profile}
            codingState={codingState}
            interviewState={interviewState}
            aptitudeState={aptitudeState}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === 'pivot' && (
          <PivotChat onNavigateBack={() => setActiveTab('dashboard')} />
        )}
      </main>

      {authModalOpen && (
        <AuthModal 
          initialMode={authMode} 
          onClose={() => setAuthModalOpen(false)} 
          onLoginSuccess={handleLoginSuccess} 
        />
      )}
    </div>
  );
}
