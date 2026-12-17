"""
retrieval.py
===============================================================================
RAG Retrieval Service for Pivot.
Embeds student queries with BGE-small, retrieves candidate chunks from Qdrant,
applies category filtering and precision reranking, returning grounded evidence.
===============================================================================
"""

import os
import re
from typing import List, Dict, Any, Optional
from qdrant_client import QdrantClient
from qdrant_client.models import Filter, FieldCondition, MatchValue

from app.knowledge.curated_chunks import CURATED_KNOWLEDGE_CHUNKS
from app.knowledge.rag_utils import bm25_scores, hybrid_rerank
from app.knowledge.ingest import (
    COLLECTION_NAME,
    get_qdrant_client,
    compute_chunk_embedding,
    ingest_knowledge_base
)

class KnowledgeRetrievalService:
    def __init__(self):
        self.client: Optional[QdrantClient] = None
        self._initialized = False

    def ensure_initialized(self):
        if not self._initialized:
            try:
                self.client = get_qdrant_client()
                # Check if collection exists and has all curated chunks
                existing = [c.name for c in self.client.get_collections().collections]
                if COLLECTION_NAME not in existing or self.client.count(COLLECTION_NAME).count < len(CURATED_KNOWLEDGE_CHUNKS):
                    print("[Pivot RAG] Seeding/updating collection on initialization...")
                    ingest_knowledge_base(self.client)
                self._initialized = True
            except Exception as e:
                print(f"[Pivot RAG] Initialization note: {e}")
                self._initialized = False

    def retrieve(
        self,
        query: str,
        category: Optional[str] = None,
        confidence: float = 0.5,
        top_k: int = 3
    ) -> List[Dict[str, Any]]:
        """
        Retrieves top relevant evidence chunks.
        Workflow:
          1. Vector search with BGE-small embedding in Qdrant
          2. Soft category filtering (broadens if confidence is low)
          3. Rerank candidates
          4. Returns top_k distinct chunks with rich metadata
        """
        self.ensure_initialized()
        query_clean = query.strip()
        if not query_clean:
            return []

        # Check for explicit named exercise references first (e.g. RESET-17)
        upper_query = query_clean.upper()
        if "RESET-17" in upper_query or "RESET 17" in upper_query:
            match = next((c for c in CURATED_KNOWLEDGE_CHUNKS if "reset_17" in c["id"]), None)
            if match:
                return [match]

        candidates: List[Dict[str, Any]] = []

        if self.client and self._initialized:
            try:
                query_vector = compute_chunk_embedding(query_clean)
                if query_vector is not None:
                    search_filter = None
                    # Apply filter only if confidence is high (>= 0.70)
                    if category and confidence >= 0.70:
                        search_filter = Filter(
                            should=[
                                FieldCondition(key="category", match=MatchValue(value=category))
                            ]
                        )

                    results = self.client.query_points(
                        collection_name=COLLECTION_NAME,
                        query=query_vector,
                        query_filter=search_filter,
                        limit=top_k * 2,
                        with_payload=True
                    )

                    candidates = [p.payload for p in results.points if p.payload]

                    # If filtered search yielded fewer than 2 results, run broad query
                    if len(candidates) < 2 and search_filter is not None:
                        broad_results = self.client.query_points(
                            collection_name=COLLECTION_NAME,
                            query=query_vector,
                            limit=top_k * 2,
                            with_payload=True
                        )
                        candidates = [p.payload for p in broad_results.points if p.payload]
            except Exception as e:
                print(f"[Pivot RAG] Qdrant query note: {e}, falling back to BM25 lexical search")
                candidates = []

        # Fallback to BM25 lexical search over curated chunks if Qdrant/embedder unavailable
        if not candidates:
            candidates = self._bm25_search_fallback(query_clean, category, limit=top_k * 3)

        # Hybrid Rerank (CrossEncoder + BM25 + RRF) and select top diverse chunks
        ranked = self._rerank(query_clean, candidates, top_k)
        return ranked

    def _rerank(self, query: str, candidates: List[Dict[str, Any]], top_k: int) -> List[Dict[str, Any]]:
        """Hybrid Cross-Encoder + BM25 + RRF reranker."""
        return hybrid_rerank(
            query=query,
            candidates=candidates,
            top_k=top_k,
            text_fn=lambda c: f"{c.get('title', '')}. {c.get('text', '')}",
            id_fn=lambda c: c.get("id") or c.get("title"),
        )

    def _bm25_search_fallback(self, query: str, category: Optional[str], limit: int = 8) -> List[Dict[str, Any]]:
        """BM25 lexical fallback over curated chunks when vector search is unavailable."""
        pool = CURATED_KNOWLEDGE_CHUNKS
        if category:
            cat_pool = [c for c in CURATED_KNOWLEDGE_CHUNKS if c.get("category") == category]
            if len(cat_pool) >= 2:
                pool = cat_pool

        docs = [f"{c.get('title', '')}. {c.get('text', '')}" for c in pool]
        scores = bm25_scores(query, docs)
        ranked_idx = sorted(range(len(pool)), key=lambda i: scores[i], reverse=True)
        matched = [pool[i] for i in ranked_idx[:limit] if scores[i] > 0]
        return matched if matched else pool[:min(limit, len(pool))]

knowledge_retriever = KnowledgeRetrievalService()
