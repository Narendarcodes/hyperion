# Tests and evaluations: dsh-dpr-extract

All numbers are **AI first-pass review, exploratory, not gold** until a human-frozen gold set exists.

## 1. Unit tests (in git, synthetic data only)
Run: `cd plugins/dsh-dpr-extract/sidecar && python -m pytest -q` → **14 passed** (2026-12-04, Python 3.12, PyMuPDF 1.28.6, Hark sandbox; not yet on the owner's machine or in CI).

| File | Covers |
|---|---|
| `tests/fixtures.py` | builds a 4-page synthetic PDF: clean page with a real superscript, white-on-white hidden text, a junk layer of stacked single glyphs, an image-only page |
| `test_m1_textlayer.py` (5) | clean page has no red flags; superscript re-joined as `10^-08`; hidden text flagged and excluded from evidence; junk layer marks the layer unusable; image-only page |
| `test_m2_router.py` (1) | pavement/formula, TCS drawing (always review), scanned → RapidOCR; hidden text escalates |
| `test_m6_reconcile.py` (1) | verified, conflict (dropped digit), hidden-only value → conflict, OCR-sourced corroborated / uncorroborated, unextracted, fallback engine used |
| `test_m7_validators.py` (7) | chainage length + continuity, row and column totals, cumulative MSA, VDF swap, year range, title vs drawing, structure labels, required fields |

## 2. Benchmark (local data only, never in git)
Inputs: `NH753B_benchmark_package.zip` (Drive Agent Workspace/hyperion) and the original PDFs from Drive folder "NH753B Sagbara Netrang" (Reports, Typical Cross Sections, Technical Schedules, Plan & Profile zips). The harness checks SHA-256 against `selected_pages.csv`.

```bash
python bench/run_benchmark.py --kit <pkg>/01_input_kit --review <pkg>/02_review_results \
  --originals <unzipped originals> --sample-pdf <nh753b_20_sample_pages.pdf> --out <outside repo>
python bench/make_report.py <out>/metrics.json ../reports/<date>-phase-a-ai-first-pass.md
```
Runtime is about 16 s on CPU. Outputs: `metrics.json` (no NHAI values) and `details.json` (NHAI values; Drive only).

## 3. Results, 2026-12-04 (commit c3b6c49a)
| Gate | Result |
|---|---|
| M1 done-when (TD_p014 junk, PV_p033 hidden; no other page) | **Met**. PV_p033 is white-on-white in the PDF |
| Sample PDF image-only | 20/20 pages |
| M2 routing | 20/20 (tuned on the same pages, not held-out) |
| M6 facts with a status | 473/473: 374 verified, 29 OCR-sourced (25 corroborated), 44 conflict, 26 unextracted |
| M6 auto-accept | 399 (84.4%), **0 wrong** vs reference; the routed engine's 1 silent error was caught |
| M6 review queue | 74 facts (15.6%); 43 of 44 conflicts are correct values missed by string matching |
| M7 known issues | 6/6 (VDF swap, TD_p014 title, SB_p008 row 20, PV_p019 period, PP_p012 label, PV_p021 granite MSA); 0 extra findings |

Full report: `reports/2026-12-04-phase-a-ai-first-pass.md`. Run archive: Drive `Agent Workspace/hyperion/2026-12-04-dpr-extract-phase-a-run.zip`.

## 4. Eval protocol (what "good" means before submission)
1. **Safety metric first:** auto-accepted-but-wrong must stay 0. A regression blocks merge.
2. **Review load:** report the share of facts going to humans. Target under 20% on text-layer pages.
3. **Validators:** all 6 known issues caught, and every new finding reviewed by a human (true or false positive) and logged here.
4. **Held-out check:** before quoting router or threshold numbers, run on ≥10 pages not used for tuning.
5. **Gold freeze:** the owner confirms the 473 facts (or a subset). Only then drop the "not gold" label.
6. Every eval run records the commit SHA, the input SHA-256s and the date in the report.

## 5. Known gaps
- Matching is by value, not bbox (fixed after M3/M4).
- Engine values are replayed from the review JSONs, not live engines.
- The 1,253 transcribed cells feed validators only; there's no cell-accuracy score yet (M5).
- There's no CI job yet; add `pytest` to the upgrade branch pipeline in M10.
