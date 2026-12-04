# dsh-dpr-extract (Hyperion DPR extraction, Phase A)

Local-only extraction pipeline for NHAI DPR review, following the approved plan
`projects/hyperion/plans/hybrid-extraction-plan.md` in the owner's memory repo
(design: NH753B_Hybrid_DPR_Extraction, sections 5 to 7 and 10).

**Status: Phase A, M1 + M2 + M6 + M7 as a Python sidecar.** The DSH plugin
wrapper (TypeScript provider) and M8 wiring to the workbench UI are not built
yet. This folder is outside the pnpm workspace globs, so `pnpm install
--frozen-lockfile` is not affected.

| Module | File | What it does |
|---|---|---|
| M1 text + coordinate layer | `sidecar/hyperion_extract/textlayer.py` | Tokens with bbox (render space), font, size, colour, flags, render mode; 300 dpi render map; health checks: junk layer, hidden text, superscript loss (re-joined as `^`), image-only page and image-only regions, microtext |
| M2 router | `sidecar/hyperion_extract/router.py` | Rule-based page class (traffic, pavement, formula, TCS schedule, TCS drawing, P&P, Schedule B/C, scanned) and primary/fallback engine + escalations |
| M6 reconciliation | `sidecar/hyperion_extract/reconcile.py` | Every fact gets verified / ocr_sourced (corroborated or not) / conflict / unextracted; hidden-text carriers are never evidence |
| M7 validators | `sidecar/hyperion_extract/validators.py` | Length = To-From, chainage continuity, row/column totals, cumulative MSA, VDF cross-chapter swap, year ranges, title vs drawing, P&P structure labels, required fields, duplicate rows |

## Run

```bash
cd plugins/dsh-dpr-extract/sidecar
python -m pip install pymupdf numpy pillow pytest
python -m pytest -q                      # synthetic fixtures only, no NHAI data
python bench/run_benchmark.py --kit <01_input_kit> --review <02_review_results> \
    --originals <folder with Reports/, Typical Cross Sections/, ...> \
    --sample-pdf <nh753b_20_sample_pages.pdf> --out <dir outside the repo>
```

Rules: NHAI pages, PDFs, renders and `details.json` never enter git (see
`.gitignore`). No module makes a network call. Benchmark numbers are
**AI first-pass review, exploratory, not gold** until a human freezes the gold set.

Latest scored run: `reports/2026-12-04-phase-a-ai-first-pass.md`.

Docs: `docs/IMPLEMENTATION-PLAN.md` (milestones M1-M10, facts.json contract, order to the deadline), `docs/EVALS.md` (tests, benchmark, eval protocol, results), `docs/CODE-REVIEW-dsh-documents.md` (review of @yadsh/dsh-documents 0.9.3).

## A8/A9 quick start (local only)
```bash
export HYPERION_DSN=postgresql://user:pass@127.0.0.1/hyperion   # non-local hosts are refused
cd sidecar && python -m hyperion_extract.cli migrate
python -m hyperion_extract.cli tool dpr_findings '{"project":"NH753B"}'        # JSON in, JSON out
python -m hyperion_extract.cli export-workbench NH753B ../../../ui/workbench/public/data/hyperion-workbench.json  # git-ignored
python -m hyperion_extract.cli gate NH753B /tmp/hyperion-gate --repo-root ../../..   # exit 1 on FAIL
```
DSH plugin: `plugin/` (config `sidecarDir`, `dsn`, `python`). Its tool registration is not yet compiled in DSH; see IMPLEMENTATION-PLAN §0b.
