// Curated Real-World Placement Interview Questions (Scenario, Debugging, Trade-off & System Depth)
// Zero textbook "What is X?" definition questions — modeled on real TCS, Infosys, Wipro, Accenture, Amazon & Zoho rounds.

export const REAL_PLACEMENT_QUESTIONS = {
  tech: [
    // Beginner / Foundational Scenarios
    {
      id: 'real-tech-beg-1',
      difficulty: 'Beginner',
      question: 'We are building an e-commerce checkout service that currently supports Credit Card and UPI, and next quarter we must add PayPal and Cryptocurrency. How would you structure your classes using OOP principles so adding new payment methods never breaks existing checkout code?',
      evaluationGuide: 'Abstraction/Interface (PaymentMethod), Polymorphism, Open-Closed Principle.',
    },
    {
      id: 'real-tech-beg-2',
      difficulty: 'Beginner',
      question: 'Suppose you have a base Vehicle class with fuelCapacity and refuel() methods, and a teammate inherits Bicycle from Vehicle. Why is this a design flaw, and how would you refactor the class hierarchy?',
      evaluationGuide: 'Liskov Substitution Principle, Composition over Inheritance, splitting EngineVehicle vs NonEngineVehicle.',
    },
    {
      id: 'real-tech-beg-3',
      difficulty: 'Beginner',
      question: 'In a SQL Employee table, a junior developer ran DELETE FROM Employee without a WHERE clause, while another suggested TRUNCATE TABLE Employee. How do DELETE, TRUNCATE, and DROP behave differently in terms of rollback, logging, and table schema?',
      evaluationGuide: 'DML vs DDL, transaction log & rollback capability, identity/auto-increment reset, schema removal.',
    },
    {
      id: 'real-tech-beg-4',
      difficulty: 'Beginner',
      question: 'Write or walk through the SQL logic to find the second highest salary from an Employee table, and explain how your query handles duplicate maximum salaries.',
      evaluationGuide: 'DENSE_RANK() vs subquery MAX(salary) < (SELECT MAX(salary)) vs LIMIT/OFFSET edge cases with ties.',
    },
    // Intermediate Scenarios
    {
      id: 'real-tech-int-1',
      difficulty: 'Intermediate',
      question: 'During a flash sale on an e-commerce site, only 1 unit of a phone remains in stock and two users click Buy Now at the exact same millisecond. How does the database prevent both orders from succeeding?',
      evaluationGuide: 'ACID Isolation, Race Condition, Pessimistic Locking (SELECT ... FOR UPDATE) vs Optimistic Concurrency Control (version/stock > 0 check).',
    },
    {
      id: 'real-tech-int-2',
      difficulty: 'Intermediate',
      question: 'An analytics dashboard query loading user activity logs from a 10-million-row table takes 10 seconds to load. Walk me through how you would diagnose the bottleneck and speed it up, including any write-performance trade-offs.',
      evaluationGuide: 'EXPLAIN execution plan, Full Table Scan detection, B-Tree index on WHERE/ORDER BY/JOIN columns, write-amplification trade-off, date partitioning.',
    },
    {
      id: 'real-tech-int-3',
      difficulty: 'Intermediate',
      question: 'A user types https://www.google.com into their browser, and the page takes 5 seconds before any content appears. How would you isolate whether the bottleneck is in DNS, TCP, TLS, or the backend server?',
      evaluationGuide: 'DNS resolution timing, TCP 3-way handshake latency, TLS handshake overhead, TTFB/server DB query timing.',
    },
    {
      id: 'real-tech-int-4',
      difficulty: 'Intermediate',
      question: 'While watching a live cricket stream, the video suddenly drops from 1080p to 144p without buffering forever. Which transport-layer protocol is likely powering this stream, and why is it preferred over TCP here?',
      evaluationGuide: 'UDP/QUIC vs TCP head-of-line blocking and retransmission stalls, adaptive bitrate switching under packet loss.',
    },
    {
      id: 'real-tech-int-5',
      difficulty: 'Intermediate',
      question: 'You open 50 heavy browser tabs and your laptop freezes while the disk activity light blinks nonstop. What is happening inside the operating system memory subsystem?',
      evaluationGuide: 'Virtual memory exhaustion, Demand Paging, continuous page-fault swapping between RAM and disk (Thrashing).',
    },
    // Advanced & Expert Scenarios
    {
      id: 'real-tech-adv-1',
      difficulty: 'Advanced',
      question: 'A developer added an index on the created_at column, yet EXPLAIN shows the query WHERE YEAR(created_at) = 2026 is still performing a Full Table Scan. Why did the optimizer ignore the index, and how do you rewrite the query?',
      evaluationGuide: 'Non-sargable predicate (function wrapping indexed column), range rewrite (created_at >= 2026-01-01 AND created_at < 2027-01-01), implicit type conversion.',
    },
    {
      id: 'real-tech-adv-2',
      difficulty: 'Advanced',
      question: 'Your pagination endpoint uses SELECT * FROM orders ORDER BY id LIMIT 1000000, 20 and is timing out on deep pages. Why does OFFSET degrade linearly, and how would you redesign pagination for constant-time performance?',
      evaluationGuide: 'Discard-scan cost of OFFSET, Keyset / Seek pagination (WHERE id > last_seen_id LIMIT 20) using clustered index.',
    },
    {
      id: 'real-tech-adv-3',
      difficulty: 'Advanced',
      question: 'Two microservices in production are deadlocking intermittently when updating the same pair of accounts in opposite order. Explain how the database detects this and how you would eliminate the deadlock in application code.',
      evaluationGuide: 'Wait-for graph cycle detection, transaction abort, consistent global lock ordering, short transactions, idempotent retry.',
    },
    {
      id: 'real-tech-exp-1',
      difficulty: 'Expert',
      question: 'An API endpoint that normally responds in 50ms suddenly exhibits 5-second p99 latency spikes during peak traffic while average CPU stays under 40%. Walk me through your production triage across connection pools, GC, locks, and downstream tracing.',
      evaluationGuide: 'Distributed tracing (tail latency), DB connection pool exhaustion, row/table lock contention, JVM/Go/Node GC stop-the-world pauses, thread-pool starvation.',
    },
    {
      id: 'real-tech-exp-2',
      difficulty: 'Expert',
      question: 'Compare Repeatable Read and Serializable isolation levels under high write contention, and explain when you would choose Optimistic Concurrency Control over Pessimistic Locking in a distributed booking system.',
      evaluationGuide: 'Phantom reads, SSI / range locks, deadlock rate vs throughput, read-to-write ratio and contention cost.',
    },
  ],
  hr: [
    {
      id: 'real-hr-1',
      difficulty: 'Beginner',
      question: 'Tell me about a technical or academic project where you had to learn a completely new tool under a tight deadline. What was your exact individual contribution and the measurable outcome?',
      evaluationGuide: 'Individual ownership ("I" vs "we"), learning agility, concrete measurable result.',
    },
    {
      id: 'real-hr-2',
      difficulty: 'Intermediate',
      question: 'Describe a situation where you strongly disagreed with a teammate or project lead on an implementation approach. How did you handle the disagreement without hurting team velocity?',
      evaluationGuide: 'STAR structure, respectful data-backed communication, constructive resolution.',
    },
    {
      id: 'real-hr-3',
      difficulty: 'Intermediate',
      question: 'Tell me about a time you made a mistake or missed a commitment in a team project. How did you communicate it, fix the issue, and prevent it from recurring?',
      evaluationGuide: 'Accountability without blame-shifting, transparent communication, preventive process improvement.',
    },
    {
      id: 'real-hr-4',
      difficulty: 'Advanced',
      question: 'Imagine you had to make a critical technical decision on a release day with incomplete data and conflicting opinions from two senior teammates. How would you decide and communicate the trade-off?',
      evaluationGuide: 'Bias for action, risk assessment, stakeholder alignment, ownership.',
    },
  ],
  qa: [
    {
      id: 'real-qa-1',
      difficulty: 'Intermediate',
      question: 'One day before a major production release, you discover an intermittent payment timeout bug that only reproduces under concurrent load. What steps do you take to isolate, report, and advise on the release decision?',
      evaluationGuide: 'Severity/priority triage, minimal reproduction steps, logs/network traces, go/no-go risk communication to PM/Dev.',
    },
    {
      id: 'real-qa-2',
      difficulty: 'Advanced',
      question: 'Your automated UI regression suite takes 2 hours to run and fails flakily on CI due to dynamic async elements. How would you redesign the test pyramid and stabilization strategy?',
      evaluationGuide: 'Shift-left to API/unit tests, explicit waits vs sleep, test isolation, idempotent test data seeding.',
    },
  ],
  cloud: [
    {
      id: 'real-cloud-1',
      difficulty: 'Intermediate',
      question: 'Your backend service on cloud VMs is experiencing 95% CPU due to heavy read queries on the primary database. Walk through the architectural steps to relieve the database and the consistency trade-offs of each step.',
      evaluationGuide: 'Indexing -> Redis/Memcached cache (invalidation/staleness trade-off) -> Read Replicas (replication lag) -> Sharding.',
    },
  ],
  devops: [
    {
      id: 'real-devops-1',
      difficulty: 'Advanced',
      question: 'A newly deployed Kubernetes microservice passes readiness probes initially, then enters CrashLoopBackOff after 10 minutes of traffic. How do you debug whether it is an OOMKill, liveness probe timeout, or connection leak?',
      evaluationGuide: 'kubectl describe pod (Exit Code 137 OOMKilled), resource limits/requests, heap/connection leak, probe tuning.',
    },
  ],
  cybersec: [
    {
      id: 'real-sec-1',
      difficulty: 'Advanced',
      question: 'An internal service allows users to pass an avatar image URL which the backend fetches server-side to generate a thumbnail. What vulnerability does this expose, and how do you mitigate it in depth?',
      evaluationGuide: 'SSRF (Server-Side Request Forgery), metadata endpoint blocking (169.254.169.254), DNS rebinding protection, allowlisting + egress firewall.',
    },
  ],
  ai_ml: [
    {
      id: 'real-aiml-1',
      difficulty: 'Advanced',
      question: 'Your RAG pipeline retrieves chunks that contain the right keywords but misses semantic intent on user queries, and occasionally hallucinates numbers not in the context. How do you fix both retrieval and generation?',
      evaluationGuide: 'Hybrid search (BM25 + dense embeddings), cross-encoder reranking, chunking overlap, grounded prompting + citation verification.',
    },
  ],
};
