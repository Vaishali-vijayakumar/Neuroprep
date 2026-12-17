"""
rag_utils.py
===============================================================================
Shared RAG infrastructure for NeuroPrep / Pivot:
  1. Unified BGE-small-en-v1.5 (384-dim) SentenceTransformer singleton
     (shared across Pivot, Vent Recovery, and SemanticGate).
  2. Persistent Qdrant client (remote QDRANT_URL -> local disk .qdrant_data -> :memory:).
  3. Real Cross-Encoder + BM25 Hybrid Reranker with Reciprocal Rank Fusion (RRF).
  4. Zero random-vector fallback: returns None when embedder is unavailable so
     callers cleanly fall back to BM25 lexical retrieval.
===============================================================================
"""

from __future__ import annotations

import math
import os
import re
from collections import Counter
from typing import Any, Callable, Dict, List, Optional

from qdrant_client import QdrantClient

EMBEDDING_DIM = 384
EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "BAAI/bge-small-en-v1.5")
RERANKER_MODEL_NAME = os.getenv("RERANKER_MODEL_NAME", "cross-encoder/ms-marco-MiniLM-L-6-v2")
DEFAULT_QDRANT_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "../../.qdrant_data")
)

_embedder = None
_cross_encoder = None
_qdrant_client: Optional[QdrantClient] = None


def get_embedding_model():
    """Returns shared SentenceTransformer singleton or False if unavailable."""
    global _embedder
    if _embedder is None:
        try:
            from sentence_transformers import SentenceTransformer

            _embedder = SentenceTransformer(EMBEDDING_MODEL_NAME)
            print(f"[RAG] [OK] Loaded shared SentenceTransformer '{EMBEDDING_MODEL_NAME}'")
        except Exception as e:
            print(f"[RAG] SentenceTransformer unavailable ({e}); using BM25 lexical fallback")
            _embedder = False
    return _embedder


def compute_embedding(text: str) -> Optional[List[float]]:
    """
    Encodes text into a normalized 384-dim vector.
    Returns None when the neural embedder is unavailable (no random-vector fallback).
    """
    if not text or not text.strip():
        return None
    model = get_embedding_model()
    if model and hasattr(model, "encode"):
        try:
            vec = model.encode(text, normalize_embeddings=True)
            return vec.tolist()
        except Exception as e:
            print(f"[RAG] Encode error: {e}")
    return None


def get_qdrant_client() -> QdrantClient:
    """
    Returns a shared QdrantClient:
      1. Remote QDRANT_URL if configured
      2. Persistent local disk storage (.qdrant_data)
      3. In-memory (:memory:) as last resort
    """
    global _qdrant_client
    if _qdrant_client is not None:
        return _qdrant_client

    qdrant_url = os.getenv("QDRANT_URL", "").strip()
    qdrant_api_key = os.getenv("QDRANT_API_KEY", "").strip() or None

    if qdrant_url and qdrant_url.startswith("http"):
        try:
            _qdrant_client = QdrantClient(url=qdrant_url, api_key=qdrant_api_key)
            print(f"[RAG] Connected to remote Qdrant at {qdrant_url}")
            return _qdrant_client
        except Exception as e:
            print(f"[RAG] Remote Qdrant connection failed ({e}), trying local disk")

    qdrant_path = os.getenv("QDRANT_PATH", DEFAULT_QDRANT_PATH)
    try:
        os.makedirs(qdrant_path, exist_ok=True)
        _qdrant_client = QdrantClient(path=qdrant_path)
        print(f"[RAG] [OK] Persistent local Qdrant initialized at {qdrant_path}")
        return _qdrant_client
    except Exception as e:
        print(f"[RAG] Local Qdrant disk init failed ({e}), using :memory:")

    _qdrant_client = QdrantClient(":memory:")
    print("[RAG] [OK] In-memory Qdrant client initialized")
    return _qdrant_client


def get_cross_encoder():
    """Lazy-loads CrossEncoder reranker; returns False if unavailable."""
    global _cross_encoder
    if _cross_encoder is None:
        if os.getenv("DISABLE_CROSS_ENCODER", "").lower() in ("1", "true"):
            _cross_encoder = False
            return _cross_encoder
        try:
            from sentence_transformers import CrossEncoder

            _cross_encoder = CrossEncoder(RERANKER_MODEL_NAME)
            print(f"[RAG] [OK] Loaded CrossEncoder '{RERANKER_MODEL_NAME}'")
        except Exception as e:
            print(f"[RAG] CrossEncoder unavailable ({e}); using BM25 + RRF reranking")
            _cross_encoder = False
    return _cross_encoder


def _tokenize(text: str) -> List[str]:
    return [w for w in re.findall(r"\w+", (text or "").lower()) if len(w) > 2]


def bm25_scores(
    query: str,
    docs: List[str],
    k1: float = 1.5,
    b: float = 0.75,
) -> List[float]:
    """Computes Okapi BM25 scores for a list of document strings."""
    if not docs:
        return []
    query_terms = _tokenize(query)
    if not query_terms:
        return [0.0] * len(docs)

    tokenized_docs = [_tokenize(d) for d in docs]
    n_docs = len(tokenized_docs)
    avgdl = sum(len(d) for d in tokenized_docs) / max(n_docs, 1)

    df: Counter[str] = Counter()
    for d in tokenized_docs:
        for term in set(d):
            df[term] += 1

    scores: List[float] = []
    for d in tokenized_docs:
        dl = len(d)
        tf = Counter(d)
        score = 0.0
        for term in query_terms:
            if term not in tf:
                continue
            idf = math.log(1.0 + (n_docs - df[term] + 0.5) / (df[term] + 0.5))
            freq = tf[term]
            denom = freq + k1 * (1.0 - b + b * (dl / max(avgdl, 1.0)))
            score += idf * (freq * (k1 + 1.0)) / max(denom, 1e-9)
        scores.append(score)
    return scores


def hybrid_rerank(
    query: str,
    candidates: List[Dict[str, Any]],
    top_k: int,
    text_fn: Optional[Callable[[Dict[str, Any]], str]] = None,
    id_fn: Optional[Callable[[Dict[str, Any]], Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Reranks candidates using CrossEncoder (when available) + BM25 + original
    vector rank via Reciprocal Rank Fusion (RRF), deduplicating by id.
    """
    if not candidates:
        return []

    if text_fn is None:
        text_fn = lambda c: f"{c.get('title', '')}. {c.get('text') or c.get('content', '')}"
    if id_fn is None:
        id_fn = lambda c: c.get("id") or c.get("doc_id") or c.get("title")

    docs = [text_fn(c) for c in candidates]
    bm25 = bm25_scores(query, docs)
    bm25_order = sorted(range(len(candidates)), key=lambda i: bm25[i], reverse=True)
    bm25_rank = {idx: rank for rank, idx in enumerate(bm25_order)}

    # Optional Cross-Encoder scoring
    ce_rank: Optional[Dict[int, int]] = None
    cross_encoder = get_cross_encoder()
    if cross_encoder and hasattr(cross_encoder, "predict"):
        try:
            pairs = [(query, d[:512]) for d in docs]
            ce_scores = cross_encoder.predict(pairs)
            ce_order = sorted(range(len(candidates)), key=lambda i: float(ce_scores[i]), reverse=True)
            ce_rank = {idx: rank for rank, idx in enumerate(ce_order)}
        except Exception as e:
            print(f"[RAG] CrossEncoder predict error: {e}")

    # Reciprocal Rank Fusion (k=60)
    rrf_k = 60.0
    fused_scores: List[float] = []
    for idx in range(len(candidates)):
        score = 1.0 / (rrf_k + idx + 1)  # original vector/retrieval rank
        score += 1.0 / (rrf_k + bm25_rank[idx] + 1)
        if ce_rank is not None:
            score += 2.0 / (rrf_k + ce_rank[idx] + 1)  # higher weight for cross-encoder
        fused_scores.append(score)

    ranked_indices = sorted(range(len(candidates)), key=lambda i: fused_scores[i], reverse=True)

    seen_ids = set()
    final_list: List[Dict[str, Any]] = []
    for idx in ranked_indices:
        item = candidates[idx]
        cid = id_fn(item)
        if cid not in seen_ids:
            seen_ids.add(cid)
            final_list.append(item)
            if len(final_list) >= top_k:
                break
    return final_list
