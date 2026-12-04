"""Sidecar CLI (local only). Usage: python -m hyperion_extract.cli <command> ...  DSN from HYPERION_DSN."""
from __future__ import annotations

import argparse
import json

from . import db, registry, rules, standards, t2p, tcs, rag, findings
from .embed import HashingEmbedder


def main(argv=None):
    ap = argparse.ArgumentParser(prog="hyperion")
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("migrate")
    a = sp.add_parser("register"); a.add_argument("project"); a.add_argument("pdf"); a.add_argument("doc_type"); a.add_argument("--revision", default="R0"); a.add_argument("--ingest", action="store_true")
    a = sp.add_parser("ingest-standard"); a.add_argument("pdf"); a.add_argument("--source-url", required=True); a.add_argument("--edition", required=True)
    sp.add_parser("load-rules")
    a = sp.add_parser("validate"); a.add_argument("project"); a.add_argument("--coverage", nargs=2)
    a = sp.add_parser("search"); a.add_argument("corpus", choices=["evidence", "standards"]); a.add_argument("query"); a.add_argument("--project"); a.add_argument("--edition")
    a = sp.add_parser("lineage"); a.add_argument("project")
    args = ap.parse_args(argv)
    conn, emb = db.connect(), HashingEmbedder()
    if args.cmd == "migrate":
        out = db.migrate(conn)
    elif args.cmd == "register":
        out = registry.register_document(conn, args.project, args.pdf, args.doc_type, args.revision)
        if args.ingest and out["new"]:
            out["ingest"] = registry.ingest_revision(conn, out["revision_id"], embedder=emb)
    elif args.cmd == "ingest-standard":
        out = standards.ingest_standard(conn, args.pdf, args.source_url, expected={"edition": args.edition}, embedder=emb)
    elif args.cmd == "load-rules":
        out = [c["id"] for c in rules.load_cards(conn)]
    elif args.cmd == "validate":
        out = [r["state"] for r in t2p.run(conn, args.project) + tcs.run(conn, args.project, tuple(args.coverage) if args.coverage else None)]
        conn.commit()
        out = {s: out.count(s) for s in set(out)}
    elif args.cmd == "search":
        out = rag.search(conn, args.corpus, args.query, project_id=args.project, edition=args.edition, embedder=emb)
        conn.commit()
    elif args.cmd == "lineage":
        out = {"violations": findings.lineage_violations(conn, args.project)}
    print(json.dumps(out, default=str, indent=2))


if __name__ == "__main__":
    main()
