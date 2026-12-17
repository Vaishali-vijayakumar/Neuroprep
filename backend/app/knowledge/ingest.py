"""
ingest.py
===============================================================================
Ingestion script for the Pivot Recovery RAG Knowledge Base.
Loads CURATED_KNOWLEDGE_CHUNKS, computes BGE-small embeddings,
and stores vectors + rich metadata into Qdrant.
===============================================================================
"""

import os
import sys
from typing import List, Dict, Any, Optional
import numpy as np

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))

from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct, PayloadSchemaType
from app.knowledge.curated_chunks import CURATED_KNOWLEDGE_CHUNKS
from app.knowledge.rag_utils import (
    EMBEDDING_DIM,
    EMBEDDING_MODEL_NAME,
    get_embedding_model,
    compute_embedding,
    get_qdrant_client,
)

COLLECTION_NAME = "pivot_recovery_rag_v2"


def compute_chunk_embedding(text: str) -> Optional[List[float]]:
    return compute_embedding(text)


def ingest_knowledge_base(client: Optional[QdrantClient] = None) -> QdrantClient:
    """Ingests all curated chunks into Qdrant collection."""
    if client is None:
        client = get_qdrant_client()

    # Create collection if missing
    existing_collections = [c.name for c in client.get_collections().collections]
    if COLLECTION_NAME not in existing_collections:
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE)
        )
        for field in ("category", "support_type"):
            try:
                client.create_payload_index(
                    collection_name=COLLECTION_NAME,
                    field_name=field,
                    field_schema=PayloadSchemaType.KEYWORD,
                )
            except Exception:
                pass
        print(f"[Pivot Ingest] Created Qdrant collection '{COLLECTION_NAME}' with payload indexes")

    # Skip re-embedding if persistent collection already has all curated chunks
    try:
        if client.count(COLLECTION_NAME).count >= len(CURATED_KNOWLEDGE_CHUNKS):
            return client
    except Exception:
        pass

    points = []
    for idx, chunk in enumerate(CURATED_KNOWLEDGE_CHUNKS):
        full_text = f"{chunk['title']}. {chunk['text']}"
        vector = compute_chunk_embedding(full_text)
        if vector is None:
            print("[Pivot Ingest] Embedder unavailable; skipping Qdrant vector upsert (BM25 fallback active)")
            return client

        point = PointStruct(
            id=idx + 1,
            vector=vector,
            payload={
                "id": chunk["id"],
                "title": chunk["title"],
                "text": chunk["text"],
                "category": chunk["category"],
                "support_type": chunk["support_type"],
                "source_title": chunk["source_title"],
                "source_url": chunk.get("source_url"),
                "verified": chunk.get("verified", True),
                "version": chunk.get("version", 1),
            }
        )
        points.append(point)

    client.upsert(
        collection_name=COLLECTION_NAME,
        points=points
    )
    print(f"[Pivot Ingest] [OK] Seeded {len(points)} curated chunks into Qdrant collection '{COLLECTION_NAME}'")
    return client

if __name__ == "__main__":
    print("Running Pivot RAG Knowledge Ingestion...")
    ingest_knowledge_base()
    print("Ingestion completed successfully.")
