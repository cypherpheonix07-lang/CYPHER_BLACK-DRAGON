"""Local-first deterministic vector embedding & cosine/pgvector semantic memory retrieval."""

from __future__ import annotations

import hashlib
import logging
import math
import re
from typing import Iterable, List, Optional, Sequence, Tuple

import numpy as np
from sqlalchemy import select, text as sa_text
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.db.models import MemoryEntry

logger = logging.getLogger("aether.memory")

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


def _format_pgvector(vec: Sequence[float]) -> str:
    return "[" + ",".join(f"{float(x):.6f}" for x in vec) + "]"


def _is_postgres_session(db: AsyncSession) -> bool:
    try:
        bind = db.get_bind()
        return bind is not None and bind.dialect.name == "postgresql"
    except Exception:
        return False


async def sync_memory_embedding_vec(
    db: AsyncSession,
    *,
    entry_id: str,
    embedding: Sequence[float],
) -> bool:
    """Best-effort sync of MemoryEntry.embedding into pgvector `embedding_vec` on PostgreSQL."""
    if not _is_postgres_session(db) or len(embedding) != EMBED_DIM:
        return False
    qvec = _format_pgvector(embedding)
    try:
        async with db.begin_nested():
            await db.execute(
                sa_text(
                    "UPDATE memory_entries "
                    "SET embedding_vec = CAST(:qvec AS extensions.vector) "
                    "WHERE id = :entry_id"
                ),
                {"qvec": qvec, "entry_id": entry_id},
            )
        return True
    except Exception as exc:
        logger.debug("pgvector sync skipped for memory_entries.%s: %s", entry_id, exc)
        return False


async def _search_memories_pgvector(
    db: AsyncSession,
    *,
    user_id: str,
    q_vec: Sequence[float],
    q_terms: set[str],
    top_k: int,
    only_approved: bool,
) -> Optional[List[Tuple[MemoryEntry, float]]]:
    """Query pgvector cosine similarity; return None to fall back to NumPy cosine if unavailable."""
    qvec_lit = _format_pgvector(q_vec)
    approved_clause = "AND user_approved IS TRUE " if only_approved else ""
    sql = sa_text(
        "SELECT id, (1 - (embedding_vec <=> CAST(:qvec AS extensions.vector))) AS cos_sim "
        "FROM memory_entries "
        f"WHERE user_id = :user_id AND embedding_vec IS NOT NULL {approved_clause}"
        "ORDER BY embedding_vec <=> CAST(:qvec AS extensions.vector) ASC "
        "LIMIT :cand_limit"
    )
    cand_limit = max(top_k * 4, 20)
    try:
        async with db.begin_nested():
            rows = (
                await db.execute(
                    sql,
                    {"qvec": qvec_lit, "user_id": user_id, "cand_limit": cand_limit},
                )
            ).all()
    except Exception as exc:
        logger.debug("pgvector search unavailable, falling back to NumPy cosine: %s", exc)
        return None

    if not rows:
        return None

    cos_by_id = {str(row[0]): float(row[1] or 0.0) for row in rows}
    entry_res = await db.execute(
        select(MemoryEntry).where(MemoryEntry.user_id == user_id, MemoryEntry.id.in_(list(cos_by_id.keys())))
    )
    scored: List[Tuple[MemoryEntry, float]] = []
    for entry in entry_res.scalars().all():
        cos = cos_by_id.get(entry.id, 0.0)
        doc_terms = set(re.findall(r"[a-z0-9_]+", f"{entry.title} {entry.content}".lower()))
        lexical = (len(q_terms & doc_terms) / max(1, len(q_terms))) if q_terms else 0.0
        score = round(0.7 * max(0.0, cos) + 0.3 * lexical, 4)
        scored.append((entry, score))

    scored.sort(key=lambda pair: pair[1], reverse=True)
    return scored[:top_k]


async def search_memories(
    db: AsyncSession,
    *,
    user_id: str,
    query: str,
    top_k: int = 5,
    only_approved: bool = True,
) -> List[Tuple[MemoryEntry, float]]:
    q_vec = compute_local_embedding(query)
    q_terms = set(re.findall(r"[a-z0-9_]+", query.lower()))

    if _is_postgres_session(db):
        pg_results = await _search_memories_pgvector(
            db,
            user_id=user_id,
            q_vec=q_vec,
            q_terms=q_terms,
            top_k=top_k,
            only_approved=only_approved,
        )
        if pg_results is not None:
            return pg_results

    stmt = select(MemoryEntry).where(MemoryEntry.user_id == user_id)
    if only_approved:
        stmt = stmt.where(MemoryEntry.user_approved.is_(True))
    res = await db.execute(stmt)
    entries: Iterable[MemoryEntry] = res.scalars().all()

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
