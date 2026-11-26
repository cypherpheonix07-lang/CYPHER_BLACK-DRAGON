"""Local-first deterministic vector embedding & cosine semantic memory retrieval."""

from __future__ import annotations

import hashlib
import math
import re
from typing import Iterable, List, Sequence, Tuple

import numpy as np
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.db.models import MemoryEntry

EMBED_DIM = 128


def compute_local_embedding(text: str) -> List[float]:
    """Compute a 128-D L2-normalized local feature embedding using hashed word & char n-grams."""
    vec = np.zeros(EMBED_DIM, dtype=np.float64)
    tokens = re.findall(r"[a-z0-9_]+", text.lower())
    if not tokens:
        return vec.tolist()

    for tok in tokens:
        h = int.from_bytes(hashlib.blake2b(tok.encode("utf-8"), digest_size=8).digest(), "little")
        idx = h % EMBED_DIM
        sign = 1.0 if ((h >> 8) & 1) == 0 else -1.0
        vec[idx] += sign * (1.0 + math.log1p(len(tok)) * 0.2)
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                gram = tok[i : i + 3]
                gh = int.from_bytes(hashlib.blake2b(gram.encode("utf-8"), digest_size=4).digest(), "little")
                vec[gh % EMBED_DIM] += 0.35 if ((gh >> 3) & 1) == 0 else -0.35

    norm = float(np.linalg.norm(vec))
    if norm > 1e-12:
        vec /= norm
    return [round(float(x), 6) for x in vec]


def cosine_similarity(a: Sequence[float], b: Sequence[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    va = np.asarray(a, dtype=np.float64)
    vb = np.asarray(b, dtype=np.float64)
    na = float(np.linalg.norm(va))
    nb = float(np.linalg.norm(vb))
    if na < 1e-12 or nb < 1e-12:
        return 0.0
    return float(np.dot(va, vb) / (na * nb))


async def search_memories(
    db: AsyncSession,
    *,
    user_id: str,
    query: str,
    top_k: int = 5,
    only_approved: bool = True,
) -> List[Tuple[MemoryEntry, float]]:
    stmt = select(MemoryEntry).where(MemoryEntry.user_id == user_id)
    if only_approved:
        stmt = stmt.where(MemoryEntry.user_approved.is_(True))
    res = await db.execute(stmt)
    entries: Iterable[MemoryEntry] = res.scalars().all()
    q_vec = compute_local_embedding(query)
    q_terms = set(re.findall(r"[a-z0-9_]+", query.lower()))

    scored: List[Tuple[MemoryEntry, float]] = []
    for entry in entries:
        emb = entry.embedding or compute_local_embedding(f"{entry.title} {entry.content}")
        cos = cosine_similarity(q_vec, emb)
        doc_terms = set(re.findall(r"[a-z0-9_]+", f"{entry.title} {entry.content}".lower()))
        lexical = (len(q_terms & doc_terms) / max(1, len(q_terms))) if q_terms else 0.0
        score = round(0.7 * max(0.0, cos) + 0.3 * lexical, 4)
        scored.append((entry, score))

    scored.sort(key=lambda pair: pair[1], reverse=True)
    return scored[:top_k]
