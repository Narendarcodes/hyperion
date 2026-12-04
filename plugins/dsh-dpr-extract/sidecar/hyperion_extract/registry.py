"""A1/A2-lean: document registration and shared ingestion (page classification + narrative chunks).

Source PDFs stay on local disk; only their path, hash and derived rows enter the database.
Re-registering the same bytes is a no-op (sha256 is unique).
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pymupdf

from .db import lineage_event, sha256_file
from .router import route
from .textlayer import check_health, load_pdf_page

PIPELINE_VERSION = "ingest/1"
CLASSIFIER_VERSION = "router/rev5.1"
CHUNKER_VERSION = "narrative/1"


def ensure_project(conn, project_id: str, name: str | None = None):
    conn.execute("INSERT INTO core.projects (id, name) VALUES (%s, %s) ON CONFLICT (id) DO NOTHING", (project_id, name or project_id))


def register_document(conn, project_id: str, pdf_path: Path, doc_type: str, revision_label: str = "R0") -> dict:
    pdf_path = Path(pdf_path).resolve()
    sha = sha256_file(pdf_path)
    row = conn.execute("SELECT id, processing_status FROM core.document_revisions WHERE sha256 = %s", (sha,)).fetchone()
    if row:
        return {"revision_id": row["id"], "sha256": sha, "new": False}
    ensure_project(conn, project_id)
    doc = conn.execute(
        "INSERT INTO core.source_documents (project_id, filename, doc_type) VALUES (%s,%s,%s) "
        "ON CONFLICT (project_id, filename) DO UPDATE SET doc_type = EXCLUDED.doc_type RETURNING id",
        (project_id, pdf_path.name, doc_type)).fetchone()
    with pymupdf.open(pdf_path) as d:
        pages = d.page_count
    prev = conn.execute(
        "SELECT id FROM core.document_revisions WHERE source_document_id = %s AND superseded_by IS NULL", (doc["id"],)).fetchone()
    rev = conn.execute(
        "INSERT INTO core.document_revisions (source_document_id, revision_label, sha256, bytes, page_count, storage_uri) "
        "VALUES (%s,%s,%s,%s,%s,%s) RETURNING id", (doc["id"], revision_label, sha, pdf_path.stat().st_size, pages, str(pdf_path))).fetchone()
    if prev:
        conn.execute("UPDATE core.document_revisions SET superseded_by = %s WHERE id = %s", (rev["id"], prev["id"]))
        conn.execute("UPDATE core.evidence_chunks SET is_active=false WHERE revision_id=%s AND is_active", (prev["id"],))
    lineage_event(conn, project_id, "document_registered", "revision", rev["id"], [doc["id"]], {"sha256": sha, "pages": pages})
    conn.commit()
    return {"revision_id": rev["id"], "sha256": sha, "new": True, "supersedes": prev["id"] if prev else None}


def _chunks(text: str, max_chars: int = 1200):
    paras, buf, start, pos = [p for p in text.split("\n\n")], "", 0, 0
    for p in paras:
        if buf and len(buf) + len(p) > max_chars:
            yield start, buf.strip()
            buf, start = "", pos
        buf += p + "\n\n"
        pos += len(p) + 2
    if buf.strip():
        yield start, buf.strip()


def page_label(page) -> str | None:
    """Printed page label from the PDF /PageLabels tree. PyMuPDF can return a raw hex string
    (``<FEFF...>``, UTF-16BE) for hex-encoded label prefixes; decode it. Empty -> None."""
    lab = page.get_label() or None
    if lab and lab.startswith("<") and lab.endswith(">"):
        try:
            raw = bytes.fromhex(lab[1:-1])
            lab = raw[2:].decode("utf-16-be") if raw[:2] == b"\xfe\xff" else raw.decode("latin-1")
        except ValueError:
            pass
    return lab or None


def ingest_revision(conn, revision_id, dpi: int = 100, embedder=None, force: bool = False) -> dict:
    """Idempotent: an already-ingested revision is skipped unless force=True, in which case its
    previous chunks are deactivated before re-chunking (no duplicate active rows)."""
    rev = conn.execute(
        "SELECT r.*, d.project_id FROM core.document_revisions r JOIN core.source_documents d ON d.id = r.source_document_id WHERE r.id = %s",
        (revision_id,)).fetchone()
    if rev is None:
        raise KeyError(f"unknown revision {revision_id}")
    if rev["processing_status"] == "ingested" and not force:
        return {"skipped": "already ingested", "revision_id": revision_id}
    conn.execute("UPDATE core.evidence_chunks SET is_active=false WHERE revision_id=%s AND is_active", (revision_id,))
    run = conn.execute("INSERT INTO core.ingestion_runs (revision_id, pipeline_version) VALUES (%s,%s) RETURNING id",
                       (revision_id, PIPELINE_VERSION)).fetchone()
    conn.execute("UPDATE core.document_revisions SET processing_status='ingesting' WHERE id=%s", (revision_id,))
    counts = {"pages": 0, "chunks": 0, "classes": {}}
    path = Path(rev["storage_uri"])
    with pymupdf.open(path) as d:
        labels = [page_label(d[i]) for i in range(d.page_count)]
    for i in range(rev["page_count"]):
        layer, img, ocr, cover = load_pdf_page(path, i, dpi, page_id=f"{rev['sha256'][:12]}-p{i}")
        check_health(layer, img, ocr, cover)
        r = route(layer)
        page_sha = hashlib.sha256(layer.text.encode()).hexdigest()
        usable = bool(layer.health.get("text_layer_usable")) and r.page_class != "scanned"
        needs = [] if (usable and r.page_class in ("other",)) else [r.primary]
        conn.execute(
            "INSERT INTO core.page_classifications (revision_id, pdf_page_index, printed_page_label, page_sha256, class, text_layer_usable, needs_engine, health, classifier_version) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (revision_id, pdf_page_index) DO UPDATE SET class=EXCLUDED.class, health=EXCLUDED.health, needs_engine=EXCLUDED.needs_engine, "
            "printed_page_label=EXCLUDED.printed_page_label, page_sha256=EXCLUDED.page_sha256, text_layer_usable=EXCLUDED.text_layer_usable, classifier_version=EXCLUDED.classifier_version",
            (revision_id, i, labels[i], page_sha, r.page_class, usable, needs, json.dumps(_jsonable(layer.health)), CLASSIFIER_VERSION))
        counts["pages"] += 1
        counts["classes"][r.page_class] = counts["classes"].get(r.page_class, 0) + 1
        if usable and layer.text.strip():
            for start, chunk in _chunks(layer.text):
                c = conn.execute(
                    "INSERT INTO core.evidence_chunks (project_id, revision_id, chunk_type, text, pdf_page_index, char_start, char_end, chunker_version) "
                    "VALUES (%s,%s,'narrative',%s,%s,%s,%s,%s) RETURNING id",
                    (rev["project_id"], revision_id, chunk, i, start, start + len(chunk), CHUNKER_VERSION)).fetchone()
                if embedder is not None:
                    embedder.store(conn, "core.evidence_embeddings", c["id"], chunk)
                counts["chunks"] += 1
    conn.execute("UPDATE core.ingestion_runs SET status='ok', finished_at=now(), counts=%s WHERE id=%s", (json.dumps(counts), run["id"]))
    conn.execute("UPDATE core.document_revisions SET processing_status='ingested' WHERE id=%s", (revision_id,))
    lineage_event(conn, rev["project_id"], "revision_ingested", "ingestion_run", run["id"], [revision_id], counts)
    conn.commit()
    return {"ingestion_run_id": run["id"], **counts}


def _jsonable(x):
    try:
        json.dumps(x)
        return x
    except TypeError:
        return json.loads(json.dumps(x, default=str))
