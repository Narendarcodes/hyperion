# Hyperion DPR Workbench: implementation plan (v3, for ARCHITECTURE revision 5)

Status: **ready to code; nothing in this plan is implemented yet** except the Phase A sidecar (M1, M2, M6, M7; 14 pytest tests, commit `c3b6c49a`). Written 2026-12-04 ~13:30 IST.
Design source: `docs/ARCHITECTURE.md` rev 5. Previous plan v2 (rev 4) kept verbatim at `docs/IMPLEMENTATION-PLAN.v2.md`; where a task below says "as v2 §Ax", the v2 spec (signatures, JSON shapes, tests) still holds with the deltas listed here. Phase A plan: `docs/IMPLEMENTATION-PLAN.phase-a.md`.
Owner: Golla Narendar. **Fallback decision end of 2026-12-05. Freeze end of 2026-12-06. Submit 2026-12-07 11:00 IST.**

---

## 0. Ground rules (binding, unchanged from v2 §0 unless stated)
- Repo `Narendarcodes/hyperion`, branch `feat/dpr-extract`. **Never commit to master.** Never push from `repos/hyperion`. Commit prefix `A<n>:` / `B<n>:`. No force-push.
- NHAI data never in git or any remote service; tests on synthetic documents only; models local-only; standards PDFs private (`data/standards/`, gitignored); no secrets.
- **Libraries (delta):** PyMuPDF primary; **pdfplumber allowed only for table geometry on `table_schedule` pages** (open decision O7, confirm MIT licence on PyPI before adding); `pynvml` for VRAM checks on the GPU host. No RapidOCR, no OvisOCR in MVP code paths.
- **Do not hardcode an LLM checkpoint.** Read `llm.profile` from config.
- Result states (findings): `Passed`, `Review required`, `Failed`, `Inconclusive`, `Not applicable`, `Not evaluated`, `Needs extraction`. Applicability outcomes: `MATCHED`, `NEEDS_REVIEW`, `NOT_EVALUATED`. Fact status: `verified`, `ocr_sourced`, `conflict`, `unextracted`.

---

## 1. Task list and dependencies

| Task | Name | Depends on | Effort | MVP? |
|---|---|---|---|---|
| **B0** | DSH discovery spike: installed version, three chat modes, PTC, dsh-fast-mode compatibility | - | 2 h | yes |
| **A0** | JSON schemas + SQL migrations for ARCHITECTURE §6 (26 tables, 3 schemas) | - | 0.75 d | yes |
| A1 | facts/2 export + Postgres loader | A0 | 0.5 d | yes (as v2 §A1; drop `ovis` fallback values) |
| A2 | Registration (`dpr_register`) + project ingestion (`dpr_ingest`) + incremental detector + page classification | A0 | 1 d | yes |
| A3 | Lineage writer, `fact_current`, review events, `lineage_events`, snapshots | A0 | 0.5 d | yes |
| A4 | Selective extraction: Xiaomi + Granite engines, router retarget, reconciliation update, replay import | A2, A3, A4g | 0.75 d | yes |
| **A4g** | GPU lifecycle manager (supervisor + process-per-model + NVML verify) | A0 | 0.5 d | yes |
| A5 | M-T2P checks T2P-01..08 (T2P-08 via `dpr_applicability`) | A3, A11 | 1 d | yes |
| A6 | M-TCS checks TCS-01..09 | A3 | 0.75 d | yes |
| A7 | Project Evidence Corpus: selective chunker, CPU embedder, hybrid search, abstain, `dpr_evidence_search` | A2, A3 | 0.75 d | yes |
| **A10** | Standards pipeline: `std_register`, `std_ingest`, clause hierarchy, clause-aware chunks, `dpr_standards_search` | A0, A7 (shared rag code) | 0.75 d | yes (IRC:37-2018, IRC:SP:84-2019 only) |
| **A11** | Applicability resolver `dpr_applicability` + query router | A7, A10 | 0.5 d | yes |
| **A12** | LLM benchmark + `llm.profile` config (time-boxed) | B0, A4g | 0.5 d | yes (time-boxed) |
| A8 | TS plugin tools (ARCHITECTURE §9.4) + sidecar CLI + workbench wiring + chat-mode config | B0, A1; CLI of others as they land | 1 d | yes |
| A9 | Evals + release gate (EVALS rev 5) | all | 0.5 d | yes |

Order: **B0 ∥ A0 -> (A1, A2, A3, A4g) -> (A4, A6, A7, A12) -> (A10 -> A11) -> A5 -> A8 -> A9.** A8 may start on a fake sidecar on 5 Dec morning.

Task-ID mapping to rev 4 / v2 is unchanged for A0-A9; B0, A4g, A10, A11, A12 are new.

---

## 2. Task specs (deltas and new tasks)

### B0. DSH discovery spike (new, 2 h, read-only)
- On `upgrade/dsh-v0.2.2-rc.5` (fresh clone, read only): find the chat-mode enum/config (search `mode`, `chatMode`, `fast`, `deep`), the PTC / programmatic tool-calling implementation if any, and the plugin engine-range check.
- Measure on the owner's machine (or GPU host) per mode: time-to-first-token and total latency for 5 fixed prompts that call one Hyperion stub tool; tool-call success count.
- Check `dsh-fast-mode@1.7.48` against rc.5 with semver (with and without prerelease) and read its source for network calls.
- Output: `docs/DSH-MODES.md` (mode names, defaults, measurements, recommended default, fallback, deep mode). **No config change in B0.**
- Done when: three modes named with file references; recommendation backed by measurements; marked unverified where not measured.

### A0. Schemas + migrations (delta vs v2 §A0)
- Migrations: `0001_core.sql` (tables 1-10, 17), `0002_standards.sql` (11-16), `0003_validation.sql` (18-26), `0004_views_grants.sql` (`core.fact_current`, `standards.clause_current`, `hyperion_app` role, REVOKE UPDATE/DELETE on immutable tables, column-level UPDATE on run status columns), each with `_down.sql`.
- JSON Schemas: v2 list + `applicability-1`, `standard_clause-1`, `evidence_chunk-1`, `gpu_run-1`, `llm_profile-1`.
- Tests: apply/rollback on empty Postgres 16 + pgvector; insert a full chain (project -> revision -> run -> artefact -> fact -> chunk -> rule -> applicability -> validation run -> finding -> evidence link -> review); UPDATE on an immutable table fails; a standards chunk cannot be inserted without `edition_id`; `(chunk_id, model_id)` PK rejects duplicates.

### A2. Registration + ingestion (delta vs v2 §A2)
- `dpr_register` writes only documents/revisions (`processing_status=registered`); same sha256 = no-op.
- `dpr_ingest` runs ARCHITECTURE §3.2 steps 1-9 and writes `ingestion_runs`, `page_classifications`, `lineage_events`.
- Incremental: new sha256 for an existing document -> new revision, old one `superseded_by`, old chunks `is_active=false`, findings citing them flagged `stale_input`; page content hash reuse for unchanged pages.
- Stage 1 adds pdfplumber table geometry on `table_schedule` pages (if O7 holds).
- Tests (synthetic): register twice = 1 revision; supersede flow; unchanged page reuses artefact; scope filter (NH-113 text dropped) kept from v2.

### A4g. GPU lifecycle manager (new)
- `extract/gpu/supervisor.py`: queue grouped by model; `spawn` a worker per model; timeout -> SIGTERM -> SIGKILL; NVML baseline before load, verify `used <= baseline + tolerance_mb` after exit (poll up to `release_timeout_s`); `dirty` state blocks next load.
- `extract/gpu/worker.py`: load one model from local path, process items, persist each output atomically (artefact + run row), record peak VRAM, call `empty_cache()` (not relied on), exit.
- LLM server handling: adapter interface `stop()/unload()` for the chosen server (Ollama / llama.cpp / other), verified by NVML.
- Tests: CPU-only fake worker (no GPU in CI) covering success, crash, timeout, "VRAM not released" (mocked NVML) -> next model refused; one live smoke on the 16 GB host, recorded as a run with peak VRAM (resolves O6 per engine).

### A4. Selective extraction (delta vs v2 §A4)
- Engines: `xiaomi_ocr0_region`, `granite_docling_2b`, `llm_visual` (Stage 4). Remove RapidOCR/Ovis from router choices; image-only report pages -> Xiaomi if the benchmark shows usable prose, else `Needs extraction` (O10).
- Reconciliation adds pdfplumber and `llm_visual` sources; `llm_visual` never auto-accepted.
- Replay import unchanged (`mode=replay`, `source_run_id`).
- Tests: router retarget on the 20 synthetic routing cases; reconciliation with 3 sources; `llm_visual` uncorroborated stays review.

### A7. Project Evidence Corpus (replaces v2 §A7)
- Chunk types `narrative`, `section_context`, optional `table_summary` (title, headers, page, fact ids, **no values**). No cell/fact/drawing embedding.
- Every chunk: page, bbox list, char_start/char_end, fact_ids, lang (script detection), ocr_confidence, content_sha256, chunker_version, is_active.
- Embedder: EmbeddingGemma 2 fp32 CPU from local path; model row in `embedding_models`; batch; measure docs/sec.
- Search: project + is_active pre-filter -> `simple` tsvector + exact-identifier path + pgvector HNSW -> RRF -> OCR-confidence multiplier -> parent expansion -> abstain below `rag.min_score`; top-k config (default 5); log `retrieval_runs` with per-stage latency.
- Tests (synthetic corpus): known-answer queries; cross-project leakage = 0; inactive chunks never returned; abstain on nonsense query; clause id `4.6.2` and chainage `137+800` found by lexical path.

### A10. Standards pipeline (new)
- `std_register(standard_id, edition, file)`, `std_ingest(edition_id)`; amendments registered as linked documents.
- Clause parser: numbering patterns (`4`, `4.6`, `4.6.2`, `Table 4.1`), heading path, page; tables/formulas linked to clause.
- Chunks one per clause/subclause, never across clause numbers or editions; verification_status default `unverified`.
- Draft rules created from standard cards (rev 4 §7.2 YAML) with `clause_id`; executable only when `expert_confirmed`.
- Scope for MVP: IRC:37-2018 and IRC:SP:84-2019 (private copies). Others -> no edition row -> resolver NOT_EVALUATED.
- Tests: synthetic two-edition standard: same clause number gives two chunks; search pinned to one edition never returns the other; amendment banner flag set.

### A11. Applicability resolver + query router (new)
- `dpr_applicability(parameter_code, value, unit, project_id, context)` per ARCHITECTURE §9.1; writes `project_applicability` with basis.
- Router: deterministic rules (parameter codes, clause-number regex, intent words) -> route `sql | evidence | standards | combined`; LLM may propose, router decides; never all corpora by default.
- Tests: fixtures for each outcome (MATCHED requires expert_confirmed + pinned edition; draft -> NEEDS_REVIEW; missing standard -> NOT_EVALUATED; two candidates -> NEEDS_REVIEW); routing table of 20 example questions incl. the three in the brief.

### A12. LLM benchmark (new, time-boxed 0.5 d)
- Candidates: Qwen3.5-4B (current local route) + any owner-named model (O9).
- Run through the GPU manager on the 16 GB host and, quantised, on the laptop if feasible.
- Measure per EVALS §5.6; write `docs/LLM-BENCHMARK.md`; set `llm.profile` default to the winner. If not finished by end of 5 Dec, keep the current route labelled "candidate, not benchmarked".

### A5 / A6 / A1 / A3 / A8 / A9
- A5 (T2P): as v2 §A5; T2P-08 calls `dpr_applicability`; thresholds only on MATCHED.
- A6 (TCS): as v2 §A6, unchanged.
- A1, A3: as v2 with new tables (`lineage_events`, `stale_input` flag).
- A8: tools per ARCHITECTURE §9.4; chat-mode default per B0 output; Ask sidebar wired through tools with citation guardrail; Model Hub reads `llm.profile` and last GPU runs.
- A9: gates per EVALS rev 5 §6.

---

## 3. Cut order if late
1. `table_summary` chunks. 2. Reranker (already out). 3. TCS-09, TCS-07. 4. LLM visual Stage 4 (regions stay Needs extraction). 5. A12 beyond Qwen3.5-4B. 6. LLM observation drafts. 7. Lineage UI polish. 8. Live GPU runs (keep replay).
Never cut: lineage tables, deterministic checks, scope filters, abstain, edition separation, NOT_EVALUATED behaviour, master untouched.

---

## 4. Day plan (IST)
| When | Work | Exit check |
|---|---|---|
| Thu 4 Dec (afternoon -> night) | B0 ∥ A0; then A1, A2, A3, A4g | A0 tests green; DSH-MODES.md written |
| Fri 5 Dec | A4, A6, A7, A12, A10 -> A11, A5; A8 on fake sidecar; GPU runs on host | **end of day: fallback decision** (DSH plugin green or CLI + workbench fallback) |
| Sat 6 Dec | A8 finish, A9 gate, held-out run once, demo script; **freeze at end of day** | gate report |
| Sun 7 Dec | submit **before 11:00 IST** | nothing changed after freeze |

Realism note [G]: this is ~10 agent-days of work in ~2.5 calendar days; it only fits with 4-5 parallel implementers. With one implementer, the MVP is: A0, A1, A2, A3, A6, A7, A10 (IRC:37 only), A11, A5 compare-only, A8 minimal, A9; B0 and A12 as 1-hour checks; GPU stages replay-only.

---

## 5. Open decisions affecting implementation (defaults let work proceed)
O1 AGPL (private build) · O2 TCS coverage (Inconclusive) · O3 MoRTH (NOT_EVALUATED) · O4 Schedule D (NEEDS_REVIEW) · O5 expert cards (draft) · O6 VRAM (measured by A4g) · O7 pdfplumber (table geometry only) · O8 LLM location (benchmark) · O9 LLM candidates (Qwen only) · O10 image-only report pages (Needs extraction) · O11 Hindi/Gujarati (detect only) · O12 Ask sidebar (in scope).

## 6. Unverified (check before building on it)
DSH chat modes/PTC (B0); full DSH build on >= 16 GB RAM; Xiaomi OCR-0 and Granite Docling 2B model ids, revisions, licences, VRAM; pdfplumber licence; EmbeddingGemma 2 CPU throughput; `simple` tsvector on clause ids; whether Schedules/TCS PDFs are scanned; IRC law.resource.org URLs (not opened).
