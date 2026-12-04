"""Embeddings for both corpora (768 dims, ARCHITECTURE C-embeddings: EmbeddingGemma 2).

``HashingEmbedder`` is a MOCK: a deterministic feature-hashing vector so pgvector storage,
indexing and fusion can be tested without a model. It is registered with is_mock=true and
retrieval results computed with it are labelled mock. The real EmbeddingGemma 2 adapter is a
configured model (HYPERION_EMBED_MODEL) whose CPU throughput is still unverified (EVALS §5.5).
"""
from __future__ import annotations

import hashlib
import math
import re

DIMS = 768
_TOK = re.compile(r"[a-z0-9]+(?:\.[0-9]+)*")


class HashingEmbedder:
    model_id = "mock-hashing-768"
    name = "feature-hashing (MOCK, not EmbeddingGemma)"
    is_mock = True

    def embed(self, text: str) -> list[float]:
        v = [0.0] * DIMS
        toks = _TOK.findall(text.lower())
        for t in toks + [a + "_" + b for a, b in zip(toks, toks[1:])]:
            h = int(hashlib.md5(t.encode()).hexdigest(), 16)
            v[h % DIMS] += 1.0 if (h >> 9) & 1 else -1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / n for x in v]

    def register(self, conn):
        conn.execute("INSERT INTO core.embedding_models (id, name, revision, dims, is_mock) VALUES (%s,%s,'1',%s,true) ON CONFLICT (id) DO NOTHING",
                     (self.model_id, self.name, DIMS))

    def store(self, conn, table: str, chunk_id, text: str):
        assert table in ("core.evidence_embeddings", "standards.embeddings")
        self.register(conn)
        conn.execute(f"INSERT INTO {table} (chunk_id, model_id, embedding) VALUES (%s,%s,%s::vector) ON CONFLICT DO NOTHING",
                     (chunk_id, self.model_id, "[" + ",".join(f"{x:.6f}" for x in self.embed(text)) + "]"))

    def literal(self, text: str) -> str:
        return "[" + ",".join(f"{x:.6f}" for x in self.embed(text)) + "]"
