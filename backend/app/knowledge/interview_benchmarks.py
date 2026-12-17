"""
interview_benchmarks.py
===============================================================================
Dedicated Qdrant Vector DB & Knowledge Base for Technical & Behavioral
Interview Answer Evaluation (`interview_benchmarks_v1`).

Replaces brittle regex-only matching with semantic BGE-small + Qdrant +
BM25/CrossEncoder hybrid retrieval over structured interview rubrics.
===============================================================================
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    MatchValue,
    PayloadSchemaType,
    PointStruct,
    VectorParams,
)

from app.knowledge.rag_utils import (
    EMBEDDING_DIM,
    bm25_scores,
    compute_embedding,
    get_qdrant_client,
    hybrid_rerank,
)

BENCHMARK_COLLECTION = "interview_benchmarks_v1"

INTERVIEW_BENCHMARK_CHUNKS: List[Dict[str, Any]] = [
    # ── OOP ──
    {
        "id": "bench_oop_pillars",
        "domain": "oop",
        "topic": "Object-Oriented Programming (Four Pillars)",
        "question_patterns": "What are the 4 pillars of OOP? Explain encapsulation, abstraction, inheritance, polymorphism.",
        "must_have_concepts": ["Encapsulation", "Abstraction", "Inheritance", "Polymorphism"],
        "gold_standard_solution": (
            "OOP organizes software around objects bundling state and behavior. "
            "1) Encapsulation bundles data and methods while restricting direct field access via private/protected modifiers. "
            "2) Abstraction hides implementation complexity behind interfaces or abstract classes. "
            "3) Inheritance models IS-A reuse across parent/child classes. "
            "4) Polymorphism enables one interface to take multiple forms via compile-time overloading and runtime overriding."
        ),
        "common_pitfalls": [
            "Confusing Abstraction (hiding implementation) with Encapsulation (data hiding/bundling)",
            "Omitting compile-time vs runtime polymorphism",
        ],
    },
    {
        "id": "bench_oop_composition_vs_inheritance",
        "domain": "oop",
        "topic": "Inheritance vs Composition",
        "question_patterns": "Compare inheritance and composition. Why favor composition over inheritance?",
        "must_have_concepts": ["IS-A Relationship", "HAS-A Relationship", "Tight vs Loose Coupling", "Runtime Flexibility"],
        "gold_standard_solution": (
            "Inheritance models a static IS-A hierarchy, which can cause tight coupling and fragile base classes. "
            "Composition models a HAS-A relationship by injecting collaborating objects, enabling loose coupling, "
            "runtime behavior swapping, and easier unit testing."
        ),
        "common_pitfalls": ["Failing to mention loose coupling or runtime swappability"],
    },
    # ── DBMS ──
    {
        "id": "bench_dbms_acid_indexing",
        "domain": "dbms",
        "topic": "ACID Transactions & B+ Tree Indexing",
        "question_patterns": "Explain ACID properties, isolation levels, and how B-Tree/B+Tree database indexing works.",
        "must_have_concepts": ["Atomicity", "Consistency", "Isolation", "Durability (WAL)", "B+Tree O(log N) Lookup"],
        "gold_standard_solution": (
            "ACID guarantees reliable transactions: Atomicity (all-or-nothing rollback), Consistency (schema invariants preserved), "
            "Isolation (concurrent transactions avoid dirty/phantom reads via locks or MVCC), and Durability (Write-Ahead Logging). "
            "B+Tree indexes store sorted keys in balanced multi-way pages, reducing disk lookups from O(N) table scans to O(log N)."
        ),
        "common_pitfalls": ["Omitting Write-Ahead Logging for Durability", "Ignoring write amplification trade-offs of indexes"],
    },
    {
        "id": "bench_dbms_sql_vs_nosql",
        "domain": "dbms",
        "topic": "SQL vs NoSQL Trade-offs",
        "question_patterns": "When would you choose SQL vs NoSQL? Explain vertical vs horizontal scaling and CAP.",
        "must_have_concepts": ["Relational Schema & Joins", "ACID vs BASE", "Vertical vs Horizontal Sharding", "Access Patterns"],
        "gold_standard_solution": (
            "SQL databases (PostgreSQL, MySQL) enforce structured schemas, complex joins, and strict ACID transactions, "
            "typically scaling vertically. NoSQL stores (MongoDB, Cassandra, Redis) use flexible document/key-value/wide-column models, "
            "shard horizontally for high write throughput, and often tune consistency vs availability under CAP."
        ),
        "common_pitfalls": ["Claiming NoSQL never supports ACID transactions"],
    },
    # ── OS ──
    {
        "id": "bench_os_process_vs_thread",
        "domain": "os",
        "topic": "Process vs Thread & Context Switching",
        "question_patterns": "Difference between process and thread, shared memory, stack, heap, context switch overhead.",
        "must_have_concepts": ["Isolated Address Space", "Shared Heap/Code", "Private Stack & Registers", "Context Switch Cost", "Mutex/Semaphore"],
        "gold_standard_solution": (
            "A Process is an isolated execution unit with its own virtual address space and page table. "
            "Threads within the same process share code, data, and heap memory while keeping private stacks and CPU registers. "
            "Thread context switches avoid TLB/address-space flushes, making them faster, but shared heap access requires mutexes or semaphores."
        ),
        "common_pitfalls": ["Saying threads have separate heaps", "Forgetting TLB/page-table cost in process switches"],
    },
    {
        "id": "bench_os_deadlock_virtual_memory",
        "domain": "os",
        "topic": "Deadlocks & Virtual Memory Paging",
        "question_patterns": "What are the 4 Coffman deadlock conditions? How do virtual memory, paging, and TLB work?",
        "must_have_concepts": ["Mutual Exclusion", "Hold and Wait", "No Preemption", "Circular Wait", "Page Table & TLB"],
        "gold_standard_solution": (
            "Deadlocks require all 4 Coffman conditions: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait; "
            "preventing Circular Wait via global lock ordering eliminates deadlocks. "
            "Virtual memory maps virtual pages to physical frames via page tables cached in the hardware TLB, enabling process isolation."
        ),
        "common_pitfalls": ["Confusing Deadlock with Starvation", "Listing fewer than 4 Coffman conditions"],
    },
    # ── NETWORKS ──
    {
        "id": "bench_net_tcp_udp_https",
        "domain": "networks",
        "topic": "TCP vs UDP & HTTPS TLS Handshake",
        "question_patterns": "Compare TCP and UDP. Explain 3-way handshake, congestion control, and how HTTPS/TLS works.",
        "must_have_concepts": ["3-Way Handshake (SYN/SYN-ACK/ACK)", "Reliable Ordered Delivery", "UDP Low Latency", "TLS Asymmetric + Symmetric Encryption"],
        "gold_standard_solution": (
            "TCP is connection-oriented (SYN, SYN-ACK, ACK), guaranteeing ordered delivery via ACKs, retransmissions, and congestion windows. "
            "UDP is connectionless with minimal header overhead for DNS, VoIP, and gaming. "
            "HTTPS wraps HTTP in TLS: verifying server certificates, negotiating a symmetric session key via asymmetric key exchange, and encrypting payloads."
        ),
        "common_pitfalls": ["Omitting the TLS handshake steps", "Not distinguishing flow control from congestion control"],
    },
    # ── DSA ──
    {
        "id": "bench_dsa_dp_vs_greedy",
        "domain": "dsa",
        "topic": "Dynamic Programming vs Greedy & Memoization",
        "question_patterns": "When do you use Dynamic Programming vs Greedy? Explain overlapping subproblems and optimal substructure.",
        "must_have_concepts": ["Optimal Substructure", "Overlapping Subproblems", "Greedy Choice Property", "Top-Down Memoization vs Bottom-Up Tabulation"],
        "gold_standard_solution": (
            "Both DP and Greedy require optimal substructure. Greedy works only when a local greedy choice is provably globally optimal. "
            "DP is required when subproblems overlap and greedy fails—solving each state once via top-down memoization or bottom-up tabulation, "
            "often with rolling-array space optimization."
        ),
        "common_pitfalls": ["Assuming any optimization problem is Greedy without proving the greedy choice property"],
    },
    {
        "id": "bench_dsa_graphs_hashing",
        "domain": "dsa",
        "topic": "Graph Traversals, Shortest Paths & Hash Tables",
        "question_patterns": "BFS vs DFS, Dijkstra vs Bellman-Ford, and how HashMap handles collisions and resizing.",
        "must_have_concepts": ["BFS Shortest Unweighted Path", "DFS Cycle/Topo Sort", "Dijkstra Non-Negative Weights", "Collision Resolution & Load Factor"],
        "gold_standard_solution": (
            "BFS uses a queue to find shortest paths in unweighted graphs; DFS uses recursion/stack for topological sorting and cycle detection. "
            "Dijkstra computes single-source shortest paths with non-negative weights in O((V+E) log V) using a min-heap. "
            "HashMaps achieve O(1) average lookup via hash buckets, resolving collisions with chaining/probing and rehashing when load factor exceeds ~0.75."
        ),
        "common_pitfalls": ["Using Dijkstra on negative-weight edges", "Forgetting worst-case O(N) hash collision complexity"],
    },
    # ── SYSTEM DESIGN ──
    {
        "id": "bench_sys_caching_lb_queues",
        "domain": "system_design",
        "topic": "Caching, Load Balancing & Message Queues",
        "question_patterns": "How do you scale a read-heavy or write-heavy web service? Explain Redis caching, CDN, load balancing, and Kafka.",
        "must_have_concepts": ["Cache-Aside & Eviction (LRU)", "Cache Invalidation / Stampede", "L4/L7 Load Balancing", "Async Decoupling (Kafka/Queue)"],
        "gold_standard_solution": (
            "Scale read-heavy systems with CDN edge caching and Redis cache-aside (with TTLs and LRU eviction), guarding against cache stampedes. "
            "Distribute traffic via L7 load balancers using health checks and consistent hashing where stateful affinity is needed. "
            "Offload bursty writes or emails to async message queues (Kafka/RabbitMQ) for backpressure and fault tolerance."
        ),
        "common_pitfalls": ["Adding a cache without discussing invalidation or stale data"],
    },
    # ── BEHAVIORAL ──
    {
        "id": "bench_behav_star_failure_conflict",
        "domain": "behavioral",
        "topic": "Behavioral STAR: Failure, Conflict & Ownership",
        "question_patterns": "Tell me about a mistake, failure, team conflict, or tight deadline you handled.",
        "must_have_concepts": ["Situation & Task Context", "Personal Ownership (No Blaming)", "Concrete Action Taken", "Measurable Result & Prevention"],
        "gold_standard_solution": (
            "Use STAR: briefly set Situation and Task (20%), detail your personal Action and trade-offs (60%), "
            "and close with a measurable Result and systemic fix (20%)—such as adding automated tests or monitoring so the issue cannot recur."
        ),
        "common_pitfalls": ["Blaming teammates", "Claiming you never made a mistake"],
    },
]


class InterviewBenchmarkRAG:
    def __init__(self):
        self.client: Optional[QdrantClient] = None
        self._initialized = False

    def ensure_initialized(self):
        if self._initialized and self.client is not None:
            return
        try:
            self.client = get_qdrant_client()
            existing = [c.name for c in self.client.get_collections().collections]
            if BENCHMARK_COLLECTION not in existing:
                self.client.create_collection(
                    collection_name=BENCHMARK_COLLECTION,
                    vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
                )
                try:
                    self.client.create_payload_index(
                        collection_name=BENCHMARK_COLLECTION,
                        field_name="domain",
                        field_schema=PayloadSchemaType.KEYWORD,
                    )
                except Exception:
                    pass

            if self.client.count(BENCHMARK_COLLECTION).count < len(INTERVIEW_BENCHMARK_CHUNKS):
                points = []
                for idx, item in enumerate(INTERVIEW_BENCHMARK_CHUNKS):
                    text = f"{item['topic']}. {item['question_patterns']} {item['gold_standard_solution']}"
                    vec = compute_embedding(text)
                    if vec is None:
                        break
                    points.append(PointStruct(id=idx + 1, vector=vec, payload=item))
                if points:
                    self.client.upsert(collection_name=BENCHMARK_COLLECTION, points=points)
                    print(f"[Benchmark RAG] [OK] Seeded {len(points)} rubrics into '{BENCHMARK_COLLECTION}'")
            self._initialized = True
        except Exception as e:
            print(f"[Benchmark RAG] Init note: {e}")
            self._initialized = False

    def search_benchmark(
        self,
        question: str,
        domain: Optional[str] = None,
        top_k: int = 2,
    ) -> List[Dict[str, Any]]:
        self.ensure_initialized()
        q = (question or "").strip()
        if not q:
            return []

        candidates: List[Dict[str, Any]] = []
        q_vec = compute_embedding(q)
        if self.client and self._initialized and q_vec is not None:
            try:
                q_filter = None
                if domain and domain not in ("all", "tech", "general"):
                    q_filter = Filter(
                        should=[FieldCondition(key="domain", match=MatchValue(value=domain))]
                    )
                res = self.client.query_points(
                    collection_name=BENCHMARK_COLLECTION,
                    query=q_vec,
                    query_filter=q_filter,
                    limit=max(top_k * 3, 5),
                    with_payload=True,
                )
                candidates = [p.payload for p in res.points if p.payload]
                if not candidates and q_filter is not None:
                    res = self.client.query_points(
                        collection_name=BENCHMARK_COLLECTION,
                        query=q_vec,
                        limit=max(top_k * 3, 5),
                        with_payload=True,
                    )
                    candidates = [p.payload for p in res.points if p.payload]
            except Exception as e:
                print(f"[Benchmark RAG] Qdrant query note: {e}")

        if not candidates:
            docs = [f"{c['topic']}. {c['question_patterns']} {c['gold_standard_solution']}" for c in INTERVIEW_BENCHMARK_CHUNKS]
            scores = bm25_scores(q, docs)
            order = sorted(range(len(INTERVIEW_BENCHMARK_CHUNKS)), key=lambda i: scores[i], reverse=True)
            candidates = [INTERVIEW_BENCHMARK_CHUNKS[i] for i in order[:max(top_k * 3, 5)]]

        return hybrid_rerank(
            query=q,
            candidates=candidates,
            top_k=top_k,
            text_fn=lambda c: f"{c.get('topic', '')}. {c.get('question_patterns', '')} {c.get('gold_standard_solution', '')}",
            id_fn=lambda c: c.get("id"),
        )


benchmark_rag = InterviewBenchmarkRAG()
