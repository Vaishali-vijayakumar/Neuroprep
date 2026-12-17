"""
resource_index.py
===============================================================================
Dedicated Qdrant Vector DB (`study_resources_v1`) for Study Material RAG:
  - Indexes curated GOLDEN_BOOKS_CATALOG textbooks for semantic book matching
  - Caches & indexes extracted PDF passages (source_type='pdf_chunk')
  - Caches & indexes YouTube transcript windows (source_type='video_transcript')
===============================================================================
"""

from __future__ import annotations

import hashlib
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
    compute_embedding,
    get_qdrant_client,
    hybrid_rerank,
)

RESOURCE_COLLECTION = "study_resources_v1"


def _stable_int_id(key: str) -> int:
    return int(hashlib.sha1(key.encode("utf-8")).hexdigest()[:12], 16)


class StudyResourceVectorIndex:
    def __init__(self):
        self.client: Optional[QdrantClient] = None
        self._initialized = False
        self._books_seeded = False

    def ensure_collection(self) -> Optional[QdrantClient]:
        if self._initialized and self.client is not None:
            return self.client
        try:
            self.client = get_qdrant_client()
            existing = [c.name for c in self.client.get_collections().collections]
            if RESOURCE_COLLECTION not in existing:
                self.client.create_collection(
                    collection_name=RESOURCE_COLLECTION,
                    vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
                )
                for field in ("source_type", "source_id"):
                    try:
                        self.client.create_payload_index(
                            collection_name=RESOURCE_COLLECTION,
                            field_name=field,
                            field_schema=PayloadSchemaType.KEYWORD,
                        )
                    except Exception:
                        pass
            self._initialized = True
            return self.client
        except Exception as e:
            print(f"[Resource Index] Init note: {e}")
            return None

    def seed_books(self, catalog: List[Dict[str, Any]]) -> None:
        if self._books_seeded:
            return
        client = self.ensure_collection()
        if client is None:
            return
        try:
            existing = client.count(
                collection_name=RESOURCE_COLLECTION,
                count_filter=Filter(
                    must=[FieldCondition(key="source_type", match=MatchValue(value="textbook"))]
                ),
            ).count
            if existing >= len(catalog):
                self._books_seeded = True
                return
        except Exception:
            pass

        points = []
        for idx, item in enumerate(catalog):
            text = (
                f"{item['book_title']} by {item['author']}. "
                f"{item['description']} Topics: {', '.join(item.get('topics_covered', []))}. "
                f"Keywords: {', '.join(item.get('keywords', []))}"
            )
            vec = compute_embedding(text)
            if vec is None:
                return
            points.append(
                PointStruct(
                    id=_stable_int_id(f"textbook:{item['book_title']}"),
                    vector=vec,
                    payload={
                        "id": f"book_{idx}",
                        "source_type": "textbook",
                        "source_id": item["book_title"],
                        "title": item["book_title"],
                        "text": text,
                        "book": item,
                    },
                )
            )
        if points:
            client.upsert(collection_name=RESOURCE_COLLECTION, points=points)
            self._books_seeded = True

    def semantic_book_lookup(self, query: str, catalog: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        self.seed_books(catalog)
        client = self.ensure_collection()
        q_vec = compute_embedding(query)
        if client is None or q_vec is None:
            return None
        try:
            res = client.query_points(
                collection_name=RESOURCE_COLLECTION,
                query=q_vec,
                query_filter=Filter(
                    must=[FieldCondition(key="source_type", match=MatchValue(value="textbook"))]
                ),
                limit=3,
                with_payload=True,
            )
            if res.points and res.points[0].score >= 0.42:
                return res.points[0].payload.get("book")
        except Exception as e:
            print(f"[Resource Index] Book lookup note: {e}")
        return None

    def upsert_chunks(self, source_type: str, source_id: str, chunks: List[Dict[str, Any]]) -> None:
        client = self.ensure_collection()
        if client is None or not chunks:
            return
        points = []
        for c in chunks[:150]:
            vec = compute_embedding(c.get("text", ""))
            if vec is None:
                return
            points.append(
                PointStruct(
                    id=_stable_int_id(f"{source_type}:{source_id}:{c.get('id')}"),
                    vector=vec,
                    payload={
                        **c,
                        "source_type": source_type,
                        "source_id": source_id,
                    },
                )
            )
        if points:
            client.upsert(collection_name=RESOURCE_COLLECTION, points=points)

    def search_cached_chunks(
        self,
        query: str,
        source_type: str,
        source_id: str,
        top_k: int = 4,
    ) -> Optional[List[Dict[str, Any]]]:
        client = self.ensure_collection()
        q_vec = compute_embedding(query)
        if client is None or q_vec is None:
            return None
        try:
            q_filter = Filter(
                must=[
                    FieldCondition(key="source_type", match=MatchValue(value=source_type)),
                    FieldCondition(key="source_id", match=MatchValue(value=source_id)),
                ]
            )
            if client.count(collection_name=RESOURCE_COLLECTION, count_filter=q_filter).count == 0:
                return None
            res = client.query_points(
                collection_name=RESOURCE_COLLECTION,
                query=q_vec,
                query_filter=q_filter,
                limit=max(top_k * 3, 8),
                with_payload=True,
            )
            candidates = [p.payload for p in res.points if p.payload]
            if not candidates:
                return None
            return hybrid_rerank(
                query=query,
                candidates=candidates,
                top_k=top_k,
                text_fn=lambda c: c.get("text", ""),
                id_fn=lambda c: c.get("id"),
            )
        except Exception:
            return None


resource_index = StudyResourceVectorIndex()
