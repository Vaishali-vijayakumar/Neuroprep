// NeuroSpeak – IT Placement Communication Lab Data & Question Banks

export const PLACEMENT_TRACKS = [
  {
    id: 'it_service',
    name: 'IT Service Companies',
    companies: 'TCS, Infosys, Wipro, Cognizant, Accenture',
    focus: 'Spoken English clarity, listen & repeat, grammar accuracy, email etiquette, and HR readiness.',
    recommendedModules: ['reading', 'listen_repeat', 'grammar', 'corporate_email', 'hr_sim'],
  },
  {
    id: 'product_based',
    name: 'Product-Based Companies',
    companies: 'Product & Engineering Teams',
    focus: 'Explaining technical concepts simply, project communication, and structured problem-solving explanations.',
    recommendedModules: ['tech_explain', 'topic_speaking', 'group_discussion', 'hr_sim'],
  },
  {
    id: 'hr_management',
    name: 'HR & Management Communication',
    companies: 'HR & Leadership Rounds',
    focus: 'Behavioral STAR responses, self-introduction, situational communication, and workplace conversations.',
    recommendedModules: ['hr_sim', 'comm_recovery', 'corporate_email', 'group_discussion'],
  },
  {
    id: 'beginner_prep',
    name: 'Beginner Placement Preparation',
    companies: 'Foundation Track',
    focus: 'Core grammar, simple speaking exercises, listening accuracy, and interview confidence.',
    recommendedModules: ['grammar', 'reading', 'listen_repeat', 'impromptu'],
  },
];

export const DEFAULT_SCORING_WEIGHTS = {
  grammar: 15,
  pronunciation_clarity: 20,
  fluency: 20,
  vocabulary: 10,
  listening: 15,
  organization: 10,
  professional: 10,
};

export const READING_PASSAGES = {
  Beginner: [
    {
      id: 'rb1',
      text: 'Technology continues to transform the way organizations operate. Effective communication plays an important role in collaboration, innovation and professional development.',
      vocab: [
        { word: 'organizations', guide: 'or-guh-nuh-ZAY-shuhnz' },
        { word: 'collaboration', guide: 'kuh-lab-uh-RAY-shuhn' },
        { word: 'innovation', guide: 'in-uh-VAY-shuhn' },
      ],
    },
    {
      id: 'rb2',
      text: 'Clear documentation helps software teams understand project requirements quickly. Writing simple and accurate updates saves time for everyone on the team.',
      vocab: [
        { word: 'documentation', guide: 'dok-yuh-men-TAY-shuhn' },
        { word: 'requirements', guide: 'ri-KWY-uhr-muhnts' },
        { word: 'accurate', guide: 'AK-yuh-rit' },
      ],
    },
  ],
  Intermediate: [
    {
      id: 'ri1',
      text: 'During agile software development, daily stand-up meetings ensure that engineers identify blockers early. Concise status reporting enables project managers to allocate resources efficiently and maintain delivery timelines.',
      vocab: [
        { word: 'agile', guide: 'AJ-uhl' },
        { word: 'allocate', guide: 'AL-uh-kayt' },
        { word: 'efficiently', guide: 'ih-FISH-uhnt-lee' },
      ],
    },
    {
      id: 'ri2',
      text: 'Automated testing suites reduce manual regression effort and improve deployment confidence. However, engineers must still review edge cases carefully before approving production releases.',
      vocab: [
        { word: 'regression', guide: 'ri-GRESH-uhn' },
        { word: 'deployment', guide: 'di-PLOY-muhnt' },
        { word: 'production', guide: 'pruh-DUK-shuhn' },
      ],
    },
  ],
  Advanced: [
    {
      id: 'ra1',
      text: 'Distributed microservices architectures enhance horizontal scalability and fault isolation, yet they introduce operational complexity across asynchronous messaging, distributed tracing, and eventual consistency guarantees.',
      vocab: [
        { word: 'asynchronous', guide: 'ay-SING-kruh-nuhs' },
        { word: 'scalability', guide: 'skay-luh-BIL-uh-tee' },
        { word: 'architecture', guide: 'AHR-ki-tek-chur' },
      ],
    },
    {
      id: 'ra2',
      text: 'Enterprise cybersecurity frameworks emphasize zero-trust verification, least-privilege access control, and continuous telemetry auditing to mitigate lateral movement across hybrid cloud infrastructure.',
      vocab: [
        { word: 'telemetry', guide: 'tuh-LEM-uh-tree' },
        { word: 'mitigate', guide: 'MIT-uh-gayt' },
        { word: 'infrastructure', guide: 'IN-fruh-struk-chur' },
      ],
    },
  ],
};

export const LISTEN_REPEAT_SENTENCES = {
  Beginner: [
    'Effective communication is essential for successful teamwork.',
    'Please share the updated project report before five.',
    'Regular practice builds confidence during technical interviews.',
    'Our team tests every new feature before release.',
    'Good listening helps prevent misunderstandings at work.',
  ],
  Intermediate: [
    'We need to schedule a code review meeting before deploying the new update.',
    'Clear and concise explanations demonstrate strong understanding during placement interviews.',
    'Please verify the database backup status before starting the server migration.',
    'Collaborating across departments requires patience, active listening, and timely status updates.',
  ],
  Advanced: [
    'Although the distributed caching layer reduced latency significantly, we still need automated failover testing before launching to production.',
    'When presenting technical trade-offs to non-technical stakeholders, focus on measurable business outcomes rather than low-level implementation details.',
    'Continuous integration pipelines automatically execute unit and integration tests whenever developers push new commits to the shared repository.',
  ],
};

export const GRAMMAR_QUESTIONS = [
  {
    id: 'g1', type: 'Fill in the blanks', difficulty: 'Beginner',
    question: 'She ____ to the office every day.',
    options: ['go', 'goes', 'going', 'gone'], answer: 'goes',
    explanation: 'Third-person singular subject ("She") in simple present tense takes "goes".',
  },
  {
    id: 'g2', type: 'Error identification', difficulty: 'Beginner',
    question: 'Identify the grammatical error: "He don\'t know the answer to the client\'s question."',
    options: ['He don\'t', 'know the answer', 'to the client\'s', 'No error'], answer: 'He don\'t',
    explanation: 'Use "doesn\'t" with third-person singular "He": "He doesn\'t know the answer."',
  },
  {
    id: 'g3', type: 'Subject-verb agreement', difficulty: 'Intermediate',
    question: 'Neither the manager nor the developers ____ aware of the server downtime.',
    options: ['was', 'were', 'is', 'has been'], answer: 'were',
    explanation: 'With "neither...nor", the verb agrees with the closer subject ("developers" -> plural "were").',
  },
  {
    id: 'g4', type: 'Prepositions', difficulty: 'Beginner',
    question: 'Please submit the assignment ____ Friday evening.',
    options: ['by', 'until', 'since', 'from'], answer: 'by',
    explanation: '"By" indicates a deadline; "until" indicates a continuous state up to a time.',
  },
  {
    id: 'g5', type: 'Articles', difficulty: 'Beginner',
    question: 'She is ____ honest engineer who leads ____ university coding club.',
    options: ['an / a', 'a / an', 'an / an', 'the / an'], answer: 'an / a',
    explanation: '"Honest" starts with a vowel sound ("an"), while "university" starts with a /juː/ consonant sound ("a").',
  },
  {
    id: 'g6', type: 'Tense identification', difficulty: 'Intermediate',
    question: 'Identify the tense: "We had already deployed the patch before the alert arrived."',
    options: ['Past Perfect', 'Present Perfect', 'Simple Past', 'Past Continuous'], answer: 'Past Perfect',
    explanation: '"had + past participle (deployed)" expresses an action completed before another past action.',
  },
  {
    id: 'g7', type: 'Active and passive voice', difficulty: 'Intermediate',
    question: 'Convert to passive voice: "The QA team verified the release build."',
    options: [
      'The release build was verified by the QA team.',
      'The release build is verified by the QA team.',
      'The QA team was verified by the release build.',
      'The release build had been verifying by the QA team.',
    ],
    answer: 'The release build was verified by the QA team.',
    explanation: 'Simple past active ("verified") becomes "was/were + past participle" ("was verified").',
  },
  {
    id: 'g8', type: 'Direct and indirect speech', difficulty: 'Intermediate',
    question: 'Convert to indirect speech: Riya said, "I am working on the API module."',
    options: [
      'Riya said that she was working on the API module.',
      'Riya said that she is working on the API module.',
      'Riya said that I was working on the API module.',
      'Riya told that she worked on the API module.',
    ],
    answer: 'Riya said that she was working on the API module.',
    explanation: 'Present continuous ("am working") shifts to past continuous ("was working") in indirect speech.',
  },
  {
    id: 'g9', type: 'Sentence correction', difficulty: 'Intermediate',
    question: 'Choose the most accurate sentence:',
    options: [
      'Despite the heavy workload, the team met the deadline.',
      'Despite of the heavy workload, the team met the deadline.',
      'Although the heavy workload, the team met the deadline.',
      'Despite the heavy workload, but the team met the deadline.',
    ],
    answer: 'Despite the heavy workload, the team met the deadline.',
    explanation: '"Despite" is never followed by "of" or paired with "but".',
  },
  {
    id: 'g10', type: 'Sentence rearrangement', difficulty: 'Advanced',
    question: 'Arrange into a coherent professional sentence: (A) before deployment / (B) automated tests / (C) must pass / (D) all critical modules',
    options: ['D - C - B - A', 'B - D - C - A', 'D - B - C - A', 'B - C - A - D'],
    answer: 'B - D - C - A',
    explanation: 'Wait: "Automated tests" or "All critical modules" — better: "All critical modules (D) must pass (C) automated tests (B) before deployment (A)." -> D - C - B - A.',
  },
  {
    id: 'g11', type: 'Sentence completion', difficulty: 'Intermediate',
    question: 'Had we conducted load testing earlier, we ____ the bottleneck before launch.',
    options: ['would have identified', 'will identify', 'identified', 'would identify'],
    answer: 'would have identified',
    explanation: 'Third conditional ("Had + past participle") pairs with "would have + past participle".',
  },
  {
    id: 'g12', type: 'Professional sentence correction', difficulty: 'Advanced',
    question: 'Select the most professional corporate phrasing:',
    options: [
      'Could you please share the updated timeline so we can align our testing schedule?',
      'Send me the new timeline fast because we need to test.',
      'I want that you give me the timeline update today itself.',
      'Please do the needful and revert back the timeline.',
    ],
    answer: 'Could you please share the updated timeline so we can align our testing schedule?',
    explanation: 'Polite modal phrasing ("Could you please...") with clear purpose is preferred in corporate communication.',
  },
];

export const SPEAKING_TOPICS = {
  Technology: ['Artificial Intelligence', 'Cybersecurity', 'Cloud Computing', 'Social Media', 'Digital India'],
  Education: ['Online Education', 'Importance of Internships', 'Skill-Based Learning', 'College Life'],
  Workplace: ['Importance of Teamwork', 'Leadership', 'Time Management', 'Remote Work'],
  General: ['Environmental Protection', 'Social Responsibility', 'Entrepreneurship'],
};

export const TECH_EXPLANATION_TOPICS = [
  { topic: 'Object-Oriented Programming', prompt: 'Explain Object-Oriented Programming (encapsulation and inheritance) as if speaking to a non-technical HR interviewer.' },
  { topic: 'DBMS', prompt: 'Explain what a Database Management System is and why companies use it instead of plain spreadsheets.' },
  { topic: 'SQL', prompt: 'Explain the difference between a primary key and a foreign key in simple English.' },
  { topic: 'Java', prompt: 'Explain why Java is called platform-independent in simple, clear terms.' },
  { topic: 'Python', prompt: 'Explain why Python is popular for automation and data tasks without using heavy jargon.' },
  { topic: 'Operating Systems', prompt: 'Explain the difference between a process and a thread using a real-world analogy.' },
  { topic: 'Computer Networks', prompt: 'Explain what happens in simple steps when you type a URL into a browser.' },
  { topic: 'Cloud Computing', prompt: 'Explain Cloud Computing and why startups prefer it over buying physical servers.' },
  { topic: 'Software Testing', prompt: 'Explain why software testing is critical before releasing an application to users.' },
  { topic: 'Final-Year Project', prompt: 'Explain your final-year project problem, your role, and its real-world impact in 60 seconds.' },
];

export const IMPROMPTU_TOPICS = [
  'Is technology making people less social?',
  'Should college attendance be compulsory?',
  'Can AI replace human jobs?',
  'Is teamwork more important than individual talent?',
  'Should freshers prioritize learning or salary in their first job?',
];

export const GD_TOPICS = [
  'Remote Work vs Office Collaboration for Freshers',
  'Artificial Intelligence in Campus Recruitment: Fair or Biased?',
  'Generalist vs Specialist Skills in Modern IT Careers',
  'Should Coding Be Mandatory Across All Engineering Branches?',
];

export const GD_PARTICIPANTS = [
  { name: 'Priya', personality: 'Supportive Participant', style: 'Builds on others\' ideas and encourages consensus.' },
  { name: 'Meera', personality: 'Confident Participant', style: 'Articulates clear viewpoints with structured examples.' },
  { name: 'Aarav', personality: 'Analytical Participant', style: 'Brings data, trade-offs, and edge cases.' },
  { name: 'Rohan', personality: 'Competitive Participant', style: 'Challenges assumptions and introduces counterarguments.' },
  { name: 'Kabir', personality: 'Quiet Participant', style: 'Speaks concisely only when adding high-value synthesis.' },
];

export const EMAIL_TASKS = [
  { id: 'e1', category: 'Email to HR', prompt: 'Write an email to HR confirming your availability for the final interview round and requesting the meeting link.' },
  { id: 'e2', category: 'Email to a project manager', prompt: 'You are working on a software testing project. You discovered a critical bug one day before release. Write an email to your project manager explaining the issue and the actions you recommend.' },
  { id: 'e3', category: 'Leave request', prompt: 'Write a professional email to your manager requesting two days of planned leave next week and outlining how your tasks will be covered.' },
  { id: 'e4', category: 'Project status update', prompt: 'Write a concise weekly status update email summarizing completed API tasks, current testing progress, and one minor blocker.' },
  { id: 'e5', category: 'Reporting a technical issue', prompt: 'Report an intermittent authentication timeout in the staging environment to the backend lead with reproduction steps.' },
  { id: 'e6', category: 'Requesting clarification', prompt: 'Ask a product owner for clarification on two ambiguous acceptance criteria in the upcoming sprint story.' },
  { id: 'e7', category: 'Explaining a project delay', prompt: 'Explain a two-day delay in module delivery due to third-party API downtime and propose a revised timeline.' },
  { id: 'e8', category: 'Client communication', prompt: 'Write a polite email to a client summarizing the demo feedback and confirming next sprint deliverables.' },
  { id: 'e9', category: 'Meeting follow-up', prompt: 'Send a post-meeting follow-up email listing key decisions made and action items with owners.' },
  { id: 'e10', category: 'Professional apology', prompt: 'Write a professional apology email after accidentally sending an incomplete report to your team lead, attaching the corrected version.' },
];

export const HR_QUESTIONS = [
  'Tell me about yourself.',
  'Why should we hire you?',
  'What are your strengths?',
  'What are your weaknesses?',
  'Explain your final-year project.',
  'Describe a challenge you faced.',
  'How do you handle pressure?',
  'Are you comfortable relocating?',
  'Where do you see yourself in five years?',
  'Why do you want to join our company?',
];

export const HR_SCENARIOS = [
  'Handling disagreement with a teammate during a tight sprint.',
  'Explaining a failed project or missed deadline honestly.',
  'Discussing a genuine weakness and how you are improving it.',
  'Responding to an unexpected HR question under time pressure.',
  'Explaining complex technical work in simple, jargon-free English.',
];

export const RECOVERY_SCENARIOS = [
  {
    id: 'rec1',
    title: 'Rephrase & Clarify Politely',
    situation: 'The interviewer asks: "How would you optimize our legacy monolith?" and the requirement is ambiguous.',
    goal: 'Politely ask a clarifying question before answering.',
  },
  {
    id: 'rec2',
    title: 'Admit Knowledge Gap Constructively',
    situation: 'The interviewer asks about a tool you have never used (e.g., Apache Kafka).',
    goal: 'Admit honestly what you don\'t know, explain a related concept you do know, and show willingness to learn.',
  },
  {
    id: 'rec3',
    title: 'Recover After Losing Train of Thought',
    situation: 'Midway through explaining your project, you forget the next step.',
    goal: 'Use a calm transition phrase, summarize your point so far, and continue cleanly.',
  },
  {
    id: 'rec4',
    title: 'Recover After a Grammar Slip',
    situation: 'You notice a tense mistake while speaking.',
    goal: 'Self-correct smoothly without panicking and finish the sentence confidently.',
  },
];

export const SEVEN_DAY_PLAN = [
  { day: 1, title: 'Grammar & Sentence Formation', moduleId: 'grammar', task: 'Complete 6 grammar questions across error identification, tenses, and corporate phrasing.' },
  { day: 2, title: 'Reading & Pronunciation', moduleId: 'reading', task: 'Read 2 passages aloud focusing on steady pace (120-150 WPM) and clear word endings.' },
  { day: 3, title: 'Listen & Repeat', moduleId: 'listen_repeat', task: 'Complete 3 listen-and-repeat sentences in Strict Mode for auditory precision.' },
  { day: 4, title: 'Topic-Based Speaking', moduleId: 'topic_speaking', task: 'Speak for 60 seconds on a Technology or Workplace topic using Point-Reason-Example.' },
  { day: 5, title: 'Professional Email Writing', moduleId: 'corporate_email', task: 'Draft and evaluate 1 workplace email (bug report or status update).' },
  { day: 6, title: 'HR Communication & Group Discussion', moduleId: 'hr_sim', task: 'Complete 2 HR simulator turns and 1 Group Discussion round.' },
  { day: 7, title: 'Full Placement Communication Assessment', moduleId: 'mock_test', task: 'Complete the 40-minute timed Full Placement Communication Mock Test.' },
];
