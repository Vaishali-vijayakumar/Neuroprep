/**
 * AIQuestionEngine — Adaptive Interviewer Model & Multi-Dimensional Evaluation Engine
 * Trained and governed by adaptive_interviewer_model_guide.csv and
 * powered by the 1,400 curated question bank (adaptive_interview_question_bank_1400.xlsx).
 */

import QUESTION_BANK from '../../../data/adaptiveQuestionBank1400.json';
import { REAL_PLACEMENT_QUESTIONS } from '../../../data/realPlacementQuestions';
import { getTrackConfig } from '../../../data/interviewTracksData';
import { DSA_CATEGORIES } from '../../../data/dsaPatternsData';
import { SYSTEM_DESIGN_PROBLEMS } from '../../../data/systemDesignProblemsData';
import { InterviewEmotionModel } from './InterviewEmotionModel';
import { WebRAGEvaluationEngine } from './WebRAGEvaluationEngine';

export class AIQuestionEngine {
  constructor(config = {}, { onQuestion, onAdaptation } = {}) {
    this.config = config || {};
    this.onQuestion = onQuestion || (() => {});
    this.onAdaptation = onAdaptation || (() => {});

    this.trackId = String(config.trackId || 'hr').toLowerCase();
    if (this.trackId === 'cybersecurity') this.trackId = 'cybersec';
    if (this.trackId === 'group_discussion') this.trackId = 'gd';
    if (this.trackId === 'coding') this.trackId = 'dsa';

    this.trackConfig = getTrackConfig(this.trackId);

    // Adaptive difficulty: 'Easy' | 'Medium' | 'Hard' (supports Beginner/Intermediate/Advanced/Expert)
    const rawDiff = String(this.config.difficulty || 'Intermediate').toLowerCase();
    this.requestedLevel = this.config.difficulty || 'Intermediate';
    this.currentDifficulty =
      (rawDiff.includes('beginner') || rawDiff.includes('easy')) ? 'Easy' :
      (rawDiff.includes('advanced') || rawDiff.includes('expert') || rawDiff.includes('hard')) ? 'Hard' :
      'Medium';
    this.consecutiveStrong = 0;
    this.consecutiveWeak = 0;

    this._historyStorageKey = `neuroprep_asked_questions_v1_${String(this.config.userEmail || 'default').toLowerCase()}`;
    this.askedQuestions = this._loadPersistentAskedQuestions();
    this.memory = []; // [{ question, answer, score, rubricScores, timestamp }]
    this.askedIndex = 0;

    // Load and synthesize question pool from 1400 bank + user configuration
    this.questionPool = this._buildQuestionPool(this.config);
  }

  _loadPersistentAskedQuestions() {
    const set = new Set();
    try {
      const raw = localStorage.getItem(this._historyStorageKey);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.forEach((item) => { if (item) set.add(item); });
        }
      }
    } catch (_) {}
    return set;
  }

  _persistAskedQuestion(id, questionText) {
    try {
      if (id) this.askedQuestions.add(id);
      if (questionText) this.askedQuestions.add(questionText);
      const raw = localStorage.getItem(this._historyStorageKey);
      const arr = raw ? JSON.parse(raw) : [];
      const next = Array.isArray(arr) ? arr : [];
      if (id && !next.includes(id)) next.push(id);
      if (questionText && !next.includes(questionText)) next.push(questionText);
      localStorage.setItem(this._historyStorageKey, JSON.stringify(next.slice(-500)));
    } catch (_) {}
  }

  /**
   * Build curated, input-tailored question pool from the 1,400 dataset or DSA Pattern Sheet
   */
  _buildQuestionPool(cfg) {
    if (this.trackId === 'system_design' || this.trackId === 'lld') {
      return this._buildSystemDesignQuestionPool(cfg);
    }

    if (this.trackId === 'dsa' || this.trackId === 'coding') {
      const dsaQuestions = [];
      DSA_CATEGORIES.forEach((cat) => {
        cat.patterns.forEach((pat) => {
          pat.questions.forEach((q) => {
            dsaQuestions.push({
              id: `dsa-${q.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
              question: `Explain how you would solve "${q.title}". What is your approach, data structure choice, time complexity, and space complexity?`,
              difficulty: q.difficulty || 'Medium',
              topic: cat.name,
              pattern: pat.name,
              patternId: pat.id,
              problemTitle: q.title,
              approach: q.approach,
              expectedAnswer: `The optimal approach is ${q.approach || pat.description}. Expected time complexity is ${pat.complexity?.time || 'O(N)'} and space complexity is ${pat.complexity?.space || 'O(1)'}.`
            });
          });
        });
      });

      const easyQs = dsaQuestions.filter(q => q.difficulty === 'Easy');
      const medQs = dsaQuestions.filter(q => q.difficulty === 'Medium');
      const hardQs = dsaQuestions.filter(q => q.difficulty === 'Hard');

      return {
        all: dsaQuestions,
        easy: easyQs.length ? easyQs : dsaQuestions,
        medium: medQs.length ? medQs : dsaQuestions,
        hard: hardQs.length ? hardQs : dsaQuestions,
      };
    }

    const trackKey = this.trackId;
    const bankEntry = QUESTION_BANK[trackKey] || QUESTION_BANK['hr'] || { questions: [] };
    const realSeed = REAL_PLACEMENT_QUESTIONS[trackKey] || REAL_PLACEMENT_QUESTIONS['tech'] || [];
    const nonDefinitionBank = (bankEntry.questions || []).filter((q) => {
      const txt = (q.question || '').trim();
      const isSimpleDef = /^(what is|define|what are|state the definition of)\b/i.test(txt) && txt.length < 75;
      return !isSimpleDef;
    });
    let rawBank = [...realSeed, ...(nonDefinitionBank.length >= 5 ? nonDefinitionBank : (bankEntry.questions || []))];

    // Filter & prioritize HR questions based on user's chosen HR practice topic
    if (this.trackId === 'hr') {
      const topic = cfg.hrPracticeTopic || 'All-Round HR Practice';
      const topicMap = {
        'Self Introduction & Background': ['HR -001', 'HR -005', 'HR -020', 'HR -016', 'HR -024', 'HR -025', 'HR -030', 'HR -035'],
        'Strengths & Weaknesses': ['HR -006', 'HR -007', 'HR -008', 'HR -009', 'HR -013', 'HR -019', 'HR -040', 'HR -045'],
        'Why Should We Hire You?': ['HR -002', 'HR -003', 'HR -004', 'HR -021', 'HR -022', 'HR -050', 'HR -055', 'HR -060'],
        'Teamwork & Situations': ['HR -010', 'HR -011', 'HR -014', 'HR -015', 'HR -017', 'HR -018', 'HR -023', 'HR -065'],
        'All-Round HR Practice': ['HR -001', 'HR -002', 'HR -004', 'HR -006', 'HR -007', 'HR -010', 'HR -003', 'HR -011'],
      };

      const prioritizedIds = topicMap[topic] || topicMap['All-Round HR Practice'];
      const prioritizedList = [];
      const remainingList = [];

      rawBank.forEach((q) => {
        if (prioritizedIds.includes(q.id)) {
          prioritizedList.push(q);
        } else {
          remainingList.push(q);
        }
      });

      // Sort prioritized IDs in intended sequence
      prioritizedList.sort((a, b) => prioritizedIds.indexOf(a.id) - prioritizedIds.indexOf(b.id));
      rawBank = [...prioritizedList, ...remainingList];
    } else if (this.trackId === 'tech' || this.trackId === 'technical') {
      const selectedSubjects = cfg.techSubjects || ['OOP & SOLID Principles', 'DBMS & SQL Queries', 'Data Structures & Algorithms'];
      const prioritizedList = [];
      const remainingList = [];

      rawBank.forEach((q) => {
        const qLower = (q.question || '').toLowerCase();
        let matches = false;

        if (selectedSubjects.some(s => s.includes('OOP')) && /\b(oop|class|inheritance|polymorphism|encapsulation|abstraction|solid|interface|abstract)\b/i.test(qLower)) {
          matches = true;
        } else if (selectedSubjects.some(s => s.includes('DBMS') || s.includes('SQL')) && /\b(dbms|sql|database|index|transaction|acid|normalization|join|nosql|primary key|foreign key)\b/i.test(qLower)) {
          matches = true;
        } else if (selectedSubjects.some(s => s.includes('Data Structures')) && /\b(data structure|array|tree|graph|hash|complexity|stack|queue|linked list|binary search)\b/i.test(qLower)) {
          matches = true;
        } else if (selectedSubjects.some(s => s.includes('Operating Systems')) && /\b(process|thread|deadlock|memory|paging|virtual memory|semaphore|mutex|context switch)\b/i.test(qLower)) {
          matches = true;
        } else if (selectedSubjects.some(s => s.includes('Networks')) && /\b(network|tcp|udp|osi|http|ip|dns|socket|protocol|packet)\b/i.test(qLower)) {
          matches = true;
        } else if (selectedSubjects.some(s => s.includes('System Design')) && /\b(scale|system design|load balancer|cache|microservice|architecture|sharding)\b/i.test(qLower)) {
          matches = true;
        } else if (selectedSubjects.some(s => s.includes('REST') || s.includes('Web')) && /\b(api|rest|http method|jwt|auth|async|event loop|cors)\b/i.test(qLower)) {
          matches = true;
        }

        if (matches) {
          prioritizedList.push(q);
        } else {
          remainingList.push(q);
        }
      });

      rawBank = [...prioritizedList, ...remainingList];
    }

    // Categorize questions by difficulty
    const easyQs = rawBank.filter(q => q.difficulty === 'Easy' || q.difficulty === 'Beginner');
    const medQs = rawBank.filter(q => q.difficulty === 'Medium' || q.difficulty === 'Intermediate' || !q.difficulty);
    const hardQs = rawBank.filter(q => q.difficulty === 'Hard' || q.difficulty === 'Advanced' || q.difficulty === 'Expert');

    return {
      all: rawBank,
      easy: easyQs.length ? easyQs : rawBank,
      medium: medQs.length ? medQs : rawBank,
      hard: hardQs.length ? hardQs : rawBank,
    };
  }

  /**
   * Build curated, progressive System Design (HLD & LLD) question roadmap
   */
  _buildSystemDesignQuestionPool(cfg) {
    const problems = Object.values(SYSTEM_DESIGN_PROBLEMS).map((p, idx) => ({
      id: `sd-code-${idx + 1}`,
      question: `Implement "${p.title}" (${p.patternName}). ${p.description}`,
      difficulty: p.difficulty || 'Medium',
      topic: p.categoryName,
      pattern: p.patternName,
      patternId: p.patternId,
      problemTitle: p.title,
      approach: p.approach,
      expectedAnswer: p.approach,
    }));
    const easyQs = problems.filter((q) => q.difficulty === 'Easy');
    const medQs = problems.filter((q) => q.difficulty === 'Medium');
    const hardQs = problems.filter((q) => q.difficulty === 'Hard');
    return {
      all: problems,
      easy: easyQs.length ? easyQs : problems,
      medium: medQs.length ? medQs : problems,
      hard: hardQs.length ? hardQs : problems,
    };
  }

  _unusedOldSystemDesign(cfg) {
    const systemName = (cfg.systemToDesign || 'URL Shortener (TinyURL)').trim();
    const scale = cfg.expectedScale || 'High Growth Scale (1M - 10M DAU, 5,000 QPS)';
    const focus = cfg.designFocus || 'High-Level Architecture (HLD - Distributed Systems)';
    const isLLDOnly = focus.includes('Low-Level Design (LLD');
    const isHLDOnly = focus.includes('High-Level Architecture (HLD');
    const priorities = Array.isArray(cfg.archPriority) && cfg.archPriority.length > 0 ? cfg.archPriority.join(', ') : 'High Availability and Low Latency';
    const tech = Array.isArray(cfg.preferredTech) && cfg.preferredTech.length > 0 ? cfg.preferredTech.join(', ') : 'PostgreSQL, Redis, and Kafka';
    const patterns = Array.isArray(cfg.lldPatterns) && cfg.lldPatterns.length > 0 ? cfg.lldPatterns.join(', ') : 'SOLID Principles, Factory Pattern, and Strategy Pattern';
    const lang = cfg.codingLang || 'Java';

    const pool = [];

    // Stage 1: Requirements Gathering & Capacity Math
    if (!isLLDOnly) {
      pool.push({
        id: 'sd-stage-1-reqs',
        question: `We are designing "${systemName}" for a ${scale} profile. To start, outline the core functional vs non-functional requirements, and walk me through your back-of-the-envelope capacity estimations (Daily Active Users, Read vs Write QPS, and 5-year storage growth).`,
        difficulty: 'Medium',
        phase: 'Requirements & Scope',
        adaptiveAction: 'Assess requirement completeness and capacity estimation logic.'
      });
    }

    // Stage 2: High-Level Architecture & API Endpoints
    if (!isLLDOnly) {
      pool.push({
        id: 'sd-stage-2-hld',
        question: `Walk me through your high-level component architecture for "${systemName}". What are the key client-facing REST/gRPC API endpoints, and how do requests flow through the Load Balancer, API Gateway, and stateless microservices?`,
        difficulty: 'Medium',
        phase: 'High-Level Architecture',
        adaptiveAction: 'Evaluate microservice decomposition and stateless gateway routing.'
      });
    }

    // Stage 3: Data Modeling & Storage Strategy
    pool.push({
      id: 'sd-stage-3-datamodel',
      question: `Let's deep-dive into the data modeling for "${systemName}". Given your building blocks (${tech}), which database paradigm would you choose (SQL vs NoSQL), what does the core schema/entity relationship look like, and how will you select the partition or sharding key to prevent hot spots?`,
      difficulty: 'Hard',
      phase: 'Data Modeling & Sharding',
      adaptiveAction: 'Evaluate schema design, indexing, and sharding key distribution.'
    });

    // Stage 4: Low-Level Design & SOLID Patterns (LLD & Full)
    if (!isHLDOnly || isLLDOnly) {
      pool.push({
        id: 'sd-stage-4-lld',
        question: `Focusing on the low-level design (LLD) in ${lang}, how would you structure the core classes, interfaces, and apply design patterns (${patterns}) adhering to SOLID principles for "${systemName}"? How do you ensure thread-safety and concurrency handling?`,
        difficulty: 'Hard',
        phase: 'Low-Level Design',
        adaptiveAction: 'Evaluate OOP class hierarchy, design pattern application, and thread safety.'
      });
    }

    // Stage 5: Scalability, Caching & Message Queues
    if (!isLLDOnly) {
      pool.push({
        id: 'sd-stage-5-caching',
        question: `To guarantee ${priorities} at scale, explain your caching strategy (${tech}). What cache eviction policy (LRU/LFU) and write pattern (Cache-Aside, Write-Through, Write-Behind) will you use, and how do asynchronous message queues decouple heavy write spikes?`,
        difficulty: 'Hard',
        phase: 'Scalability & Caching',
        adaptiveAction: 'Assess cache invalidation, thundering herd mitigation, and queue topology.'
      });
    }

    // Stage 6: Fault Tolerance & Resiliency
    pool.push({
      id: 'sd-stage-6-fault-tolerance',
      question: `Identify the critical single points of failure (SPOF) and bottlenecks in your "${systemName}" architecture. How will you implement rate limiting, circuit breakers, data replication, and multi-region disaster recovery to uphold ${priorities}?`,
      difficulty: 'Hard',
      phase: 'Fault Tolerance & SPOF',
      adaptiveAction: 'Evaluate failure domain isolation, CAP trade-offs, and disaster recovery.'
    });

    // Stage 7: Architectural Trade-off Reflection
    pool.push({
      id: 'sd-stage-7-tradeoffs',
      question: `Looking back across your architecture for "${systemName}", what was the most difficult architectural trade-off you made (e.g. Latency vs Consistency in the CAP theorem, or Operational Complexity vs Storage Cost), and why was it justified?`,
      difficulty: 'Hard',
      phase: 'Trade-off Justification',
      adaptiveAction: 'Evaluate depth of architectural reasoning and trade-off justification.'
    });

    return {
      all: pool,
      easy: pool.slice(0, 2),
      medium: pool.slice(0, 4),
      hard: pool,
    };
  }

  /**
   * Universal Loop: Choose next question with Adaptive Difficulty and No-Repetition checks
   */
  getNextQuestion(stressIndex = 0) {
    // Three-tier Affective Biometric State Machine
    if (stressIndex >= 75) {
      this.onAdaptation({
        type: 'stress_high',
        message: 'Biometric panic spike detected. De-escalating question complexity and providing supportive scaffolding.'
      });
      this.currentDifficulty = 'Easy';
      this.consecutiveStrong = 0;
    } else if (stressIndex >= 50) {
      if (this.currentDifficulty === 'Hard') {
        this.currentDifficulty = 'Medium';
      }
      this.onAdaptation({
        type: 'stress_moderate',
        message: 'Moderate cognitive load detected. Maintaining focused, collaborative pacing.'
      });
    }

    let candidateList = this.questionPool[this.currentDifficulty.toLowerCase()] || this.questionPool.all;
    if (!candidateList || candidateList.length === 0) {
      candidateList = this.questionPool.all;
    }

    // Pick unasked question with semantic freshness
    let selected = candidateList.find(q => !this.askedQuestions.has(q.id) && !this.askedQuestions.has(q.question));

    if (!selected) {
      // If all in current difficulty tier are asked, look in all
      selected = this.questionPool.all.find(q => !this.askedQuestions.has(q.id) && !this.askedQuestions.has(q.question));
    }

    if (!selected) {
      // Re-cycle or fallback with personalization
      selected = this.questionPool.all[this.askedIndex % this.questionPool.all.length];
    }

    if (selected) {
      this._persistAskedQuestion(selected.id, selected.question);
      this.askedIndex++;

      // Store current question metadata
      this.currentQuestionData = {
        id: selected.id,
        question: selected.question,
        difficulty: selected.difficulty || this.currentDifficulty,
        adaptiveAction: selected.adaptiveAction || 'Evaluate answer and adapt difficulty state.',
        evaluationGuide: selected.evaluationGuide || 'Use category-specific scoring and observable evidence.',
      };

      // Personalize question with role, company, and level-specific technical depth
      const formattedQ = this._personalizeQuestion(selected.question, this.config);
      this._persistAskedQuestion(null, formattedQ);
      this.currentQ = formattedQ;
      return formattedQ;
    }

    const fallback = `Walk me through a significant challenge or project experience in your preparation for the ${this.config.role || 'position'}.`;
    this.currentQ = fallback;
    return fallback;
  }

  /**
   * Personalize question text with candidate context (Role, Company, Experience, Highlights)
   */
  _personalizeQuestion(qText, cfg) {
    if (!qText) return '';
    let result = qText;

    const roleName = cfg.role ? cfg.role.trim() : 'this position';
    const companyName = cfg.company ? cfg.company.trim() : '';
    const isFresher = cfg.experience === 'College Student / Fresher' || !cfg.experience || cfg.experience.toLowerCase().includes('fresher');

    // 1. Personalize Company references
    if (companyName) {
      if (result.toLowerCase() === 'why this company?' || result.toLowerCase() === 'why this company') {
        result = `What made you interested in joining ${companyName}, and what excites you about working with us?`;
      } else if (result.toLowerCase() === 'why should we hire you?' || result.toLowerCase() === 'why should we hire you') {
        result = `Why should ${companyName} hire you over other candidates for the ${roleName} role?`;
      } else {
        result = result.replace(/\b(your company|this company|our company|our team)\b/gi, companyName);
      }
    }

    // 2. Personalize Role references
    if (cfg.role) {
      if (result.toLowerCase() === 'why do you want this role?' || result.toLowerCase() === 'why do you want this role') {
        result = `What motivated you to apply for the ${roleName} role${companyName ? ' at ' + companyName : ''}?`;
      } else if (result.toLowerCase() === 'tell me about yourself.' || result.toLowerCase() === 'tell me about yourself') {
        result = `Please tell me about yourself and your background as an aspiring ${roleName}.`;
      } else if (result.toLowerCase() === 'what are your strengths?' || result.toLowerCase() === 'what are your strengths') {
        result = `What do you consider your greatest strengths that make you well-suited for a ${roleName}?`;
      } else {
        result = result.replace(/\b(this role|the role|this job|the position)\b/gi, `the ${roleName} role`);
      }
    }

    // 3. Adapt for College Students / Freshers
    if (isFresher) {
      result = result
        .replace(/\b(at your previous job|in your previous company|at your last job|in your past workplace)\b/gi, 'in your college projects or academic teams')
        .replace(/\b(with previous colleagues|with your team at work)\b/gi, 'with your project teammates or classmates');
    }

    // 4. Add level-appropriate technical depth for technical tracks
    const isTechnicalTrack = !['hr', 'behavioral', 'communication', 'gd'].includes(this.trackId);
    if (isTechnicalTrack && result.length < 180) {
      const lvl = String(this.requestedLevel || this.currentDifficulty || '').toLowerCase();
      if (lvl.includes('expert')) {
        result += ' Walk through the internal mechanics, concurrency or memory-layout implications, production failure modes, and exact complexity or SLA trade-offs.';
      } else if (lvl.includes('advanced') || lvl.includes('hard')) {
        result += ' Explain the underlying implementation mechanics, edge cases under concurrent or high-load conditions, and the key design trade-offs.';
      } else if (lvl.includes('intermediate') || lvl.includes('medium')) {
        result += ' Include how you would implement or debug this in practice, along with key edge cases and time/space complexity.';
      } else if (lvl.includes('beginner') || lvl.includes('easy')) {
        result += ' Explain the core concept clearly and illustrate it with a practical example from a project.';
      }
    }

    return result;
  }

  /**
   * Generate STT follow-up adhering strictly to the 1,400 Dataset & Model Guide rules
   * Converts raw questions into natural conversational transitions (< 40 words)
   */
  generateFollowUp(answerText, stressIndex = 0) {
    // 1. Evaluate previous response and adapt difficulty state machine
    this.evaluateAnswerQuality(this.currentQ || '', answerText, this.trackId);

    // 2. Fetch the next question strictly from the 1,400 Question Bank dataset for this track
    const nextDatasetQuestion = this.getNextQuestion(stressIndex);

    // 3. Conversational bridging prefixes with three-tier affective awareness
    const words = (answerText || '').trim().split(/\s+/).filter(Boolean).length;
    let bridges;

    if (stressIndex >= 75) {
      bridges = [
        `Take your time—let's reset with a simpler angle: `,
        `Fair point. That was a dense scenario, so let's step back: `,
        `No worries at all, take a breath. Looking at this from another side: `,
      ];
    } else if (stressIndex >= 50) {
      bridges = [
        `Got it, that makes sense. Building on that: `,
        `Understood. Shifting our focus slightly: `,
        `Makes sense. Let's look at the next piece: `,
      ];
    } else if (stressIndex < 35 && words > 25) {
      bridges = [
        `Sharp analysis. Pushing this one step further: `,
        `Fair point on that trade-off. Now under tighter constraints: `,
        `Good breakdown. Let's probe an edge case: `,
        `Solid reasoning. Let's test that under scale: `,
      ];
    } else if (words > 15) {
      bridges = [
        `Fair point. `,
        `Got it, that makes sense. `,
        `Understood. `,
        `Makes sense. `,
      ];
    } else {
      bridges = [
        `Got it. `,
        `Understood. `,
        `Moving on: `,
      ];
    }

    const bridge = bridges[Math.floor(Math.random() * bridges.length)];

    return `${bridge}${nextDatasetQuestion}`;
  }

  /**
   * Helper: Generate a question-specific AI Benchmark Model Answer
   */
  getBenchmarkModelAnswer(question, trackId = null) {
    const activeTrack = trackId || this.trackId;
    const benchmarkData = WebRAGEvaluationEngine.searchAndRetrieveBenchmark(question, activeTrack);
    if (benchmarkData && benchmarkData.goldStandardSolution) {
      return benchmarkData.goldStandardSolution;
    }

    const qLower = (question || '').toLowerCase();
    const role = this.config.role || 'Software Engineer';
    const company = this.config.company || 'our organization';

    if (/tell me about yourself|introduce yourself|background|walk me through your resume/i.test(qLower)) {
      return `Structure a 60–90 second pitch: 1) Education & Degree (e.g., Computer Science graduate), 2) Core Technical Skills & Major Projects built (e.g., full-stack apps, algorithms, cloud deployments), and 3) Clear career aspirations and enthusiasm for the ${role} position.`;
    }
    if (/why (this company|join|work with us)|interested in joining/i.test(qLower) || (company && qLower.includes(company.toLowerCase()))) {
      return `Demonstrate authentic company awareness: Highlight ${company}'s industry leadership, technological innovation, client impact, and collaborative learning culture, and connect these directly to your own personal work values.`;
    }
    if (/why (do you want|apply for|choose) this role|what motivated you|what motivates you|source of motivation/i.test(qLower)) {
      return `Articulate your professional drive: Explain your passion for solving challenging engineering problems through code, continuous learning, and delivering high-impact, reliable software systems as an impactful ${role}.`;
    }
    if (/career goal|where do you see yourself|5 years|future goal|ambition/i.test(qLower)) {
      return `Outline structured 3–5 year milestones: Transition from mastering core engineering responsibilities as a junior engineer to owning end-to-end architectural modules and mentoring team members in high-scale systems.`;
    }
    if (/failure|mistake|setback|struggle|didn't go as planned|regret/i.test(qLower)) {
      return `Use the STAR framework: Describe a real technical or project setback, take full personal accountability without external blaming, and explain the concrete lesson learned and systemic preventative measures you established.`;
    }
    if (/prioritize|priority|manage time|deadlines|competing tasks/i.test(qLower)) {
      return `Describe your prioritization framework: Assess urgency vs business impact (e.g., Eisenhower Matrix), break deliverables into milestone sprints, manage dependencies, and communicate timeline trade-offs proactively with leads.`;
    }
    if (/learn new technology|fast learner|upskill|stay updated/i.test(qLower)) {
      return `Explain your structured learning roadmap: Read official documentation and architecture guides, build a hands-on proof-of-concept project, seek code reviews from experienced peers, and integrate best practices.`;
    }
    if (/strength|strongest attribute|what are you good at/i.test(qLower)) {
      return `Highlight 2 role-relevant strengths with evidence (e.g., rapid learning agility and disciplined debugging), backed by a concrete project or academic achievement example.`;
    }
    if (/weakness|area of improvement|critical feedback/i.test(qLower)) {
      return `Select a genuine, non-fatal area (e.g., initial hesitation in delegating tasks or perfectionism in early drafts), explain your self-awareness, and detail the actionable steps and habits you actively employ to overcome it.`;
    }
    if (/team|conflict|disagree|collaborat/i.test(qLower)) {
      return `Apply the STAR framework: Describe a real team conflict, your proactive step to listen objectively to all perspectives, and how you guided the team to a data-driven consensus that delivered the project successfully.`;
    }
    if (/pressure|stress|tight deadline|overwhelm/i.test(qLower)) {
      return `Describe your composure method: Breaking complex deliverables into manageable milestones, transparent communication with stakeholders, and maintaining high code quality and automated testing under tight delivery windows.`;
    }

    return `A comprehensive answer structures the situation, specifies individual ownership, demonstrates domain depth, and highlights measurable results.`;
  }

  /**
   * Evaluate candidate's individual answer quality with deep semantic & Web-RAG analysis
   */
  evaluateAnswerQuality(question, answerText, trackId = null) {
    const activeTrack = trackId || this.trackId;
    const text = (answerText || '').trim();
    const words = text.split(/\s+/).filter(Boolean).length;
    const lower = text.toLowerCase();
    const qLower = (question || '').toLowerCase();

    // ── 1. Always Run Deep Internet Benchmark Evaluation via WebRAGEvaluationEngine ──
    const ragEval = WebRAGEvaluationEngine.evaluateWithInternetBenchmark(question, text, activeTrack);
    const emotionProfile = InterviewEmotionModel.analyzeEmotion(text, question, activeTrack);
    const benchmark = ragEval.ideal_answer || this.getBenchmarkModelAnswer(question, activeTrack);

    // Identify semantic topic of the question
    const isIntro = /tell me about yourself|introduce yourself|background/i.test(qLower);
    const isWhyCompany = /why (this company|join|work with us)|interested in joining/i.test(qLower) || (this.config.company && qLower.includes(this.config.company.toLowerCase()));
    const isMotivation = /what motivated you|what motivates you|why (do you want|apply for|choose) this role|source of motivation/i.test(qLower);
    const isFailure = /failure|mistake|setback|struggle|didn't go as planned/i.test(qLower);

    // ── 2. Detect Incomplete / Dismissive / Negative Answers ────────────────────
    const isDismissive = /\b(nothing|none|dont care|don't care|no reason|not interested|not intresetd|nothing motivated|no motivation|nothing encourage|no failure|never failed|idk|dont know|don't know|whatever|pls do excuse|excuse me)\b/i.test(lower);

    if (isDismissive) {
      this.consecutiveWeak++;
      this.consecutiveStrong = 0;
      this._checkAdaptation();

      if (/\b(dont know|don't know|pls do excuse|excuse me|no idea)\b/i.test(lower)) {
        return {
          overall: 10,
          is_correct: false,
          verdict: 'Unanswered / Topic Not Known',
          what_was_right: 'Acknowledged the question directly.',
          what_was_missing: `Stated lack of knowledge on this question. ${ragEval.what_was_missing || 'Review the core concepts and provide a structured technical explanation.'}`,
          feedback: `Take time to study the verified internet benchmark solution below and practice structuring your answer.`,
          strengths: ['Acknowledged prompt'],
          improvements: ragEval.missedConcepts && ragEval.missedConcepts.length > 0
            ? ragEval.missedConcepts.slice(0, 3)
            : ['Study the verified benchmark answer', 'Explain the foundational concepts with examples'],
          ideal_answer: benchmark,
          emotion: emotionProfile,
        };
      }

      if (isFailure && /\b(no failure|never failed|none|nothing)\b/i.test(lower)) {
        return {
          overall: 12,
          is_correct: false,
          verdict: 'Lacks Self-Reflection / Avoided Question',
          what_was_right: 'Acknowledged the question topic.',
          what_was_missing: 'Claiming to have never experienced failure indicates a lack of self-awareness or hesitation to acknowledge mistakes. Interviewers ask this to gauge your resilience, humility, and ability to learn from setbacks.',
          feedback: 'Discuss a genuine minor project setback or bug, how you diagnosed the root cause, took ownership, and improved your engineering process.',
          strengths: ['Acknowledged prompt'],
          improvements: [
            'Choose a real technical or project setback and explain what you learned',
            'Demonstrate emotional maturity, resilience, and personal accountability'
          ],
          ideal_answer: benchmark,
          emotion: emotionProfile,
        };
      }

      if (isWhyCompany && /\b(not interested|not intresetd|dont care|no reason)\b/i.test(lower)) {
        return {
          overall: 5,
          is_correct: false,
          verdict: 'Disengaged / Expressed Disinterest in Company',
          what_was_right: 'Responded to the prompt.',
          what_was_missing: 'Stated direct disinterest in the organization. An interview requires articulating genuine curiosity about the company\'s engineering culture, scale, and opportunities.',
          feedback: 'Research the company\'s key projects, client impact, and training culture to articulate positive alignment with your career aspirations.',
          strengths: ['Prompt response'],
          improvements: [
            'Articulate positive company interest and core values alignment',
            'Explain how the company\'s projects match your technical ambitions'
          ],
          ideal_answer: benchmark,
          emotion: emotionProfile,
        };
      }

      if (isMotivation) {
        return {
          overall: 6,
          is_correct: false,
          verdict: 'Disengaged / Stated Lack of Motivation',
          what_was_right: 'Responded to the question prompt.',
          what_was_missing: 'Expressed a lack of internal motivation or interest. You must convey positive career drive, passion for solving problems through code, and enthusiasm for the position.',
          feedback: 'Reframe your response around authentic motivators: building scalable software, learning under experienced engineers, and contributing to company growth.',
          strengths: ['Prompt response'],
          improvements: [
            'Articulate genuine career motivation and enthusiasm for software engineering',
            'Explain what brings you professional fulfillment and satisfaction'
          ],
          ideal_answer: benchmark,
          emotion: emotionProfile,
        };
      }

      return {
        overall: 8,
        is_correct: false,
        verdict: 'Disengaged / Unsuitable Response',
        what_was_right: 'Responded to the question prompt.',
        what_was_missing: 'Expressed lack of motivation or disinterest. In an interview, you must articulate genuine enthusiasm, positive career drive, and alignment with the company.',
        feedback: 'Reframe your response with positive motivators: desire to solve complex technical challenges, learn from experienced mentors, and contribute to company growth.',
        strengths: ['Prompt response'],
        improvements: ['Express genuine career enthusiasm and positive motivation', 'Connect your aspirations to the company and role'],
        ideal_answer: benchmark,
        emotion: emotionProfile,
      };
    }

    // ── 3. Partial or Brief Answer (1–15 words): Evaluated via WebRAG Concept Coverage ──
    if (words < 16) {
      this.consecutiveWeak++;
      this.consecutiveStrong = 0;
      this._checkAdaptation();

      const isBareName = isIntro && words <= 3;
      if (isBareName) {
        return {
          overall: 16,
          is_correct: false,
          verdict: 'Incomplete / Only Name Stated',
          what_was_right: 'Stated your name clearly.',
          what_was_missing: 'Missing educational background, core technical skills (programming languages, frameworks), key projects built, and career ambitions.',
          feedback: 'Deliver a structured 60-90 second introduction covering: 1) Education & Degree, 2) Technical Skills & Projects, 3) Enthusiasm for this role.',
          strengths: ['Clear name statement'],
          improvements: ['Structure introduction with Education, Technical Projects, and Career Goals', 'Elaborate with at least 3-4 structured sentences'],
          ideal_answer: benchmark,
          emotion: emotionProfile,
        };
      }

      // Deep Web-RAG comparison for short/partial answers (e.g. 2 of 4 pillars mentioned)
      const hasCovered = ragEval.coveredConcepts && ragEval.coveredConcepts.length > 0;
      const partialScore = hasCovered ? Math.max(35, ragEval.score) : Math.max(20, Math.min(48, words * 3));

      return {
        overall: partialScore,
        is_correct: hasCovered ? 'partial' : false,
        verdict: hasCovered ? `Partial Answer (${ragEval.coveredConcepts.length} Concepts Identified)` : 'Brief / Needs Elaboration',
        what_was_right: ragEval.what_was_right || 'Directly addressed the question topic.',
        what_was_missing: ragEval.what_was_missing || 'Lacks supporting evidence, practical examples, and depth of explanation.',
        feedback: hasCovered
          ? `Good start mentioning ${ragEval.coveredConcepts.join(', ')}. Strengthen your answer by explaining ${ragEval.missedConcepts.slice(0, 2).join(' and ')} with concrete code examples.`
          : 'Expand your answer with foundational definitions, architectural details, and practical examples.',
        strengths: ragEval.coveredConcepts && ragEval.coveredConcepts.length > 0 ? ragEval.coveredConcepts : ['Direct response'],
        improvements: ragEval.missedConcepts && ragEval.missedConcepts.length > 0 ? ragEval.missedConcepts : ['Elaborate with concrete examples', 'Provide complete explanatory sentences'],
        ideal_answer: benchmark,
        emotion: emotionProfile,
      };
    }

    // ── 4. Substantive Answers (16+ words): Deep Web-RAG & Semantic Evaluation ──
    const domainKeywords = {
      hr: ['team', 'ownership', 'collaborat', 'value', 'learn', 'goal', 'culture', 'resolv', 'adapt', 'integrity', 'project', 'skill', 'lead', 'deliver', 'growth', 'feedback', 'achiev', 'priorit', 'deadlin', 'impact'],
      tech: ['oop', 'class', 'database', 'transaction', 'acid', 'thread', 'process', 'memory', 'index', 'network', 'protocol', 'latency', 'api', 'server', 'async'],
      dsa: ['complexity', 'big-o', 'array', 'hashmap', 'tree', 'graph', 'pointer', 'dp', 'recursion', 'edge case', 'optimize', 'stack', 'queue'],
      system_design: ['scale', 'load balancer', 'cache', 'redis', 'sharding', 'replica', 'kafka', 'throughput', 'bottleneck', 'microservice', 'distributed', 'database'],
      behavioral: ['situation', 'task', 'action', 'result', 'led', 'resolved', 'improved', 'metric', 'stakeholder', 'team', 'challenge', 'outcome'],
      gd: ['point', 'agree', 'perspective', 'evidence', 'counter', 'industry', 'consensus', 'impact', 'conclude'],
      communication: ['clearly', 'structured', 'firstly', 'secondly', 'impact', 'objective', 'approach', 'summary'],
      ai_ml: ['model', 'transformer', 'attention', 'embedding', 'rag', 'loss', 'gradient', 'tuning', 'evaluation', 'metric'],
      devops: ['docker', 'container', 'kubernetes', 'pipeline', 'ci/cd', 'terraform', 'monitoring', 'prometheus', 'cluster'],
      cloud: ['aws', 'azure', 'cloud', 's3', 'lambda', 'vpc', 'iam', 'availability', 'cost', 'serverless', 'region'],
      cybersec: ['vulnerability', 'owasp', 'encryption', 'tls', 'auth', 'jwt', 'threat', 'firewall', 'soc', 'patch'],
      qa: ['test', 'automation', 'selenium', 'cypress', 'api', 'bug', 'assertion', 'regression', 'mock', 'framework']
    };

    const targetKws = domainKeywords[activeTrack] || domainKeywords.hr;
    const matchedCount = targetKws.filter(kw => lower.includes(kw)).length;

    // Structural & Length Grading combined with Web-RAG concept coverage
    const lengthScore = Math.min(100, Math.max(50, words * 1.6));
    const keywordScore = Math.min(100, (matchedCount / Math.min(4, targetKws.length)) * 100);
    const hasSTAR = /\b(when|situation|task|my role|i built|i implemented|we achieved|improved|learned|result|outcome)\b/i.test(lower);
    const starBonus = hasSTAR ? 10 : 0;

    const overall = Math.max(45, Math.min(96, Math.round((ragEval.score * 0.5) + (lengthScore * 0.2) + (keywordScore * 0.2) + starBonus)));

    // Update rolling performance & trigger adaptation
    if (overall >= 78) {
      this.consecutiveStrong++;
      this.consecutiveWeak = 0;
    } else if (overall <= 55) {
      this.consecutiveWeak++;
      this.consecutiveStrong = 0;
    } else {
      this.consecutiveStrong = 0;
      this.consecutiveWeak = 0;
    }
    this._checkAdaptation();

    const isCorrect = overall >= 78 ? true : (overall >= 58 ? 'partial' : false);
    const verdict = ragEval.verdict || (overall >= 82 ? 'Optimal & Accurate' : overall >= 65 ? 'Good Structure' : 'Needs More Depth');

    return {
      overall,
      is_correct: isCorrect,
      verdict,
      what_was_right: ragEval.what_was_right || `Demonstrated good understanding (${matchedCount > 0 ? matchedCount : 1} key domain concepts identified) with ${emotionProfile.primaryEmotion.toLowerCase()} tone.`,
      what_was_missing: ragEval.what_was_missing || (overall >= 82 ? 'Could add deeper quantitative impact metrics and long-term reflection.' : 'Include specific technical examples, trade-offs, and measurable results.'),
      feedback: overall >= 78
        ? `Strong answer with ${emotionProfile.sentimentLabel.toLowerCase()} delivery, accurate benchmark alignment, and authentic structure.`
        : `Strengthen your response by addressing the missing benchmark concepts and providing concrete project evidence.`,
      strengths: ragEval.coveredConcepts && ragEval.coveredConcepts.length > 0
        ? ragEval.coveredConcepts.slice(0, 3)
        : (words >= 25 ? ['Clear explanation', 'Domain terminology', emotionProfile.primaryEmotion] : ['Clear structure']),
      improvements: ragEval.missedConcepts && ragEval.missedConcepts.length > 0
        ? ragEval.missedConcepts.slice(0, 3)
        : (overall < 80 ? ['Include quantifiable metrics and results', 'Explain trade-offs and edge cases'] : ['Provide additional production context']),
      ideal_answer: ragEval.ideal_answer || benchmark,
      emotion: emotionProfile,
    };
  }

  /**
   * Adaptive Difficulty State Machine (Model Guide Rule: 2 strong -> increase; 2 weak -> decrease)
   */
  _checkAdaptation() {
    if (this.consecutiveStrong >= 2 && this.currentDifficulty !== 'Hard') {
      this.currentDifficulty = this.currentDifficulty === 'Easy' ? 'Medium' : 'Hard';
      this.consecutiveStrong = 0;
      this.onAdaptation({
        type: 'difficulty_increase',
        difficulty: this.currentDifficulty,
        message: `Candidate demonstrated strong competence. Escalating difficulty to ${this.currentDifficulty}.`
      });
    } else if (this.consecutiveWeak >= 2 && this.currentDifficulty !== 'Easy') {
      this.currentDifficulty = this.currentDifficulty === 'Hard' ? 'Medium' : 'Easy';
      this.consecutiveWeak = 0;
      this.onAdaptation({
        type: 'difficulty_decrease',
        difficulty: this.currentDifficulty,
        message: `Candidate faced difficulty. Adapting questions to foundational ${this.currentDifficulty} concepts.`
      });
    }
  }

  /**
   * Complete Track Performance Evaluation Model
   * Produces the 8-metric rubric matrix based on actual candidate text analysis, speech telemetry, and transcripts.
   */
  evaluateTrackPerformance({ questionReviews = [], audioMetrics = {}, vocalAnalysis = {}, faceTelemetry = {}, stressIndex = 30, config = {} }) {
    const trackDef = getTrackConfig(this.trackId);
    const matrix = trackDef.evaluationMatrix;

    // Calculate baseline average across ALL questions (0 for unanswered/skipped)
    const answeredReviews = questionReviews.filter(q => q.score > 0);
    const avgScore = questionReviews.length > 0
      ? Math.round(questionReviews.reduce((sum, item) => sum + (item.score || 0), 0) / questionReviews.length)
      : 0;

    // Speech & Fluency Telemetry Modifiers
    const wpm = audioMetrics.wpm || 142;
    const isOptimalPace = wpm >= 125 && wpm <= 165;
    const paceScore = isOptimalPace ? 92 : (wpm < 100 || wpm > 185 ? 65 : 80);

    const fillerCount = vocalAnalysis.fillerCount || 0;
    const fillerScore = Math.max(55, Math.min(98, 95 - fillerCount * 6));

    // ── TRUE MULTI-SIGNAL BEHAVIORAL & TEXT EVALUATION ACROSS ALL 8 DIMENSIONS ──
    const allAnswerText = questionReviews.map(q => q.user_answer || '').join(' ');
    const allLower = allAnswerText.toLowerCase();
    const totalWords = allAnswerText.split(/\s+/).filter(Boolean).length;
    const avgWordsPerQ = questionReviews.length > 0 ? totalWords / questionReviews.length : 0;

    // Check specific behavioral markers in transcripts
    const isDisengagedAnywhere = /\b(nothing|none|dont care|don't care|no reason|not interested|nothing motivated|no motivation)\b/i.test(allLower);
    const hasGrowthMindset = /\b(learn|growth|feedback|curious|improved|adapted|opportunity|upskill|challenge)\b/i.test(allLower);
    const hasOwnership = /\b(i built|i designed|my role|i implemented|my responsibility|i led|i created|i solved)\b/i.test(allLower);
    const hasCompanyFit = /\b(culture|values|collaborate|team|innovat|client|global|reputation|scale|align)\b/i.test(allLower);
    const hasCareerGoals = /\b(career|aspiration|5 years|senior|architect|lead|master|engineer|future|goal)\b/i.test(allLower);

    // Telemetry signals
    const eyeContact = faceTelemetry.eyeContact != null ? faceTelemetry.eyeContact : 88;
    const eyeContactScore = Math.min(100, Math.max(15, Math.round(eyeContact)));
    const stressIdx = stressIndex || 30;

    // Compute independent scores for each of the 8 dimensions based on real candidate behaviors:
    const skillScores = {};

    matrix.forEach((metric) => {
      let dimensionScore = 0;
      const mId = metric.id;

      if (answeredReviews.length > 0) {
        if (mId === 'culture_fit') {
          if (isDisengagedAnywhere) {
            dimensionScore = 15;
          } else if (hasCompanyFit && totalWords > 20) {
            dimensionScore = Math.min(95, Math.round(avgScore + 15));
          } else if (totalWords < 10) {
            dimensionScore = 28;
          } else {
            dimensionScore = avgScore;
          }
        } else if (mId === 'communication') {
          if (avgWordsPerQ <= 3) {
            dimensionScore = 22; // Single-word / bare name response
          } else if (avgWordsPerQ < 12) {
            dimensionScore = 48; // Brief response
          } else {
            const fluencyBonus = isOptimalPace ? 12 : 0;
            dimensionScore = Math.min(96, Math.round((Math.min(100, totalWords * 1.5) * 0.5) + (paceScore * 0.3) + (fillerScore * 0.2) + fluencyBonus));
          }
        } else if (mId === 'eq') {
          if (isDisengagedAnywhere) {
            dimensionScore = 18;
          } else {
            const avgMaturity = questionReviews.reduce((sum, q) => sum + (q.emotion?.emotionalMaturity || 70), 0) / Math.max(1, questionReviews.length);
            dimensionScore = Math.min(96, Math.round(avgMaturity));
          }
        } else if (mId === 'growth_mindset') {
          if (hasGrowthMindset && totalWords > 15) {
            dimensionScore = Math.min(95, Math.round(avgScore + 18));
          } else if (isDisengagedAnywhere || totalWords < 8) {
            dimensionScore = 25;
          } else {
            dimensionScore = Math.min(80, Math.round(avgScore - 5));
          }
        } else if (mId === 'career_goals') {
          if (isDisengagedAnywhere) {
            dimensionScore = 8; // Disengaged / "nothing motivated me"
          } else if (hasCareerGoals && totalWords > 15) {
            dimensionScore = Math.min(95, Math.round(avgScore + 14));
          } else if (totalWords < 8) {
            dimensionScore = 30;
          } else {
            dimensionScore = avgScore;
          }
        } else if (mId === 'demeanor') {
          // Tied directly to real-time eye-gaze tracking + facial calmness
          dimensionScore = Math.min(96, Math.round((eyeContactScore * 0.6) + ((100 - stressIdx) * 0.4)));
        } else if (mId === 'authenticity') {
          if (hasOwnership && totalWords > 15) {
            dimensionScore = Math.min(96, Math.round(avgScore + 10));
          } else if (totalWords <= 4) {
            dimensionScore = 35;
          } else {
            dimensionScore = avgScore;
          }
        } else if (mId === 'ethics') {
          // Evaluates integrity + compliance (proctoring infractions)
          const infractionPenalty = (faceTelemetry.phoneAlerts || 0) * 20;
          dimensionScore = Math.max(0, 95 - infractionPenalty);
        } else {
          // General / Technical domain metrics
          dimensionScore = avgScore;
        }
      }

      // Store by BOTH label and id to guarantee frontend lookup
      skillScores[metric.label] = dimensionScore;
      skillScores[metric.id] = dimensionScore;
    });

    // ── CALIBRATED TRI-MODAL SCORING FORMULA ────────────────────────────────────
    
    let finalScore = 0;
    let questionAuditScore = 0;
    let rubricAvgScore = 0;
    let biometricsScore = 0;
    let baseScore = 0;
    let totalPenalties = 0;
    let cogPenalty = 0;
    let tabPenalty = 0;
    let phonePenalty = 0;

    if (answeredReviews.length > 0) {
      // 1. Question Audit Score (50% weight)
      questionAuditScore = avgScore;

      // 2. Evaluation Rubrics Average (30% weight)
      // Only average the rubrics that got a score (or all if we want to reflect the demonstrated)
      // Actually, since we want "score for that alone", let's average the rubric values that are > 0.
      const validRubrics = matrix.map(m => skillScores[m.id] || skillScores[m.label] || 0).filter(v => v > 0);
      rubricAvgScore = validRubrics.length > 0
        ? Math.round(validRubrics.reduce((a, b) => a + b, 0) / validRubrics.length)
        : avgScore;

      // 3. Real-time Biometrics & Telemetry Performance (20% weight)
      const vocalScore = Math.round((paceScore * 0.6) + (fillerScore * 0.4));
      biometricsScore = Math.min(100, Math.round((eyeContactScore * 0.35) + (vocalScore * 0.35) + ((100 - stressIdx) * 0.30)));

      // 4. Base & Final Calibrated Overall Score
      baseScore = Math.round((questionAuditScore * 0.50) + (rubricAvgScore * 0.30) + (biometricsScore * 0.20));
      cogPenalty = stressIdx > 70 ? 8 : (stressIdx > 45 ? 4 : 0);
      tabPenalty = (faceTelemetry.tabSwitches || 0) * 10;
      phonePenalty = (faceTelemetry.phoneAlerts || 0) * 12;
      totalPenalties = cogPenalty + tabPenalty + phonePenalty;
      finalScore = Math.max(0, Math.min(100, baseScore - totalPenalties));
    }

    const grade = answeredReviews.length === 0 ? '—' : (finalScore >= 92 ? 'A+' : (finalScore >= 85 ? 'A' : (finalScore >= 78 ? 'B+' : (finalScore >= 70 ? 'B' : (finalScore >= 60 ? 'C' : 'D')))));
    const hire = answeredReviews.length === 0 ? 'No Data' : (finalScore >= 88 ? 'Strong Yes — High Potential' : (finalScore >= 75 ? 'Yes — Ready for Next Round' : (finalScore >= 50 ? 'Consider — With Focus on Weak Areas' : 'No — Needs Preparation')));
    const confidenceScore = answeredReviews.length === 0 ? 0 : Math.max(20, Math.min(100, Math.round((eyeContactScore * 0.5) + ((100 - stressIdx) * 0.5))));

    const uniqueStrengths = Array.from(new Set(questionReviews.flatMap(q => q.strengths || []))).filter(Boolean).slice(0, 4);
    const uniqueWeaknesses = Array.from(new Set(questionReviews.flatMap(q => q.improvements || []))).filter(Boolean).slice(0, 3);

    return {
      trackId: this.trackId,
      trackName: trackDef.name,
      overall_score: finalScore,
      question_audit_score: questionAuditScore,
      rubric_avg_score: rubricAvgScore,
      biometrics_score: biometricsScore,
      base_score: baseScore,
      cognitive_penalty: cogPenalty,
      tab_switch_penalty: tabPenalty,
      phone_penalty: phonePenalty,
      total_penalties: totalPenalties,
      grade,
      hire_recommendation: hire,
      skillScores,
      evaluationMatrix: matrix,
      speaking_speed: `${wpm} WPM (${isOptimalPace ? 'Optimal' : wpm < 125 ? 'Slow Pace' : 'Fast Pace'})`,
      filler_word_count: fillerCount,
      eye_contact_score: eyeContact,
      stress_score: stressIndex,
      confidence_score: confidenceScore,
      cognitive_load_label: stressIndex < 40 ? 'Optimal Flow State' : (stressIndex < 65 ? 'Moderate Focus Load' : 'High Pressure'),
      proctor_flags: 0,
      question_reviews: questionReviews,
      executive_summary: `Candidate completed ${answeredReviews.length} evaluated question(s) for ${trackDef.name} (${config.role || 'Candidate'}). Achieved a calibrated composite score of ${finalScore}/100 [Question Audit: ${questionAuditScore} (50%) · Rubrics: ${rubricAvgScore} (30%) · Biometrics: ${biometricsScore} (20%)].`,
      strengths: uniqueStrengths.length > 0 ? uniqueStrengths : ['Responded to interview questions'],
      weak_areas: uniqueWeaknesses.length > 0 ? uniqueWeaknesses : ['Provide structured elaboration on project details and technical steps'],
    };
  }

  getGreeting() {
    const trackName = this.trackConfig?.name || 'Technical';
    const persona = this.trackConfig?.persona?.name || 'ALEX';
    const role = this.config.role || 'Candidate';
    const company = this.config.company ? ` at ${this.config.company}` : '';

    return `Hello! I'm ${persona}, your AI interviewer for the ${trackName} track${company}. We'll conduct an adaptive, multi-stage assessment for the ${role} position. When you're ready, let's begin with your first question.`;
  }
}

export default AIQuestionEngine;
