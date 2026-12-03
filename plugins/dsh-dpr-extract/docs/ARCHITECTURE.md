# Hyperion DPR Workbench: Architecture (challenge review)

Status: PLAN ONLY. No product code. Author: Hark session 2026-12-04 (IST). Branch: `feat/dpr-extract` (read at `ba1f6fff`).
Labels: **[V]** verified from a page/file opened this session (URL given), **[R]** verified from repo files on this branch, **[G]** guess / inference, not verified.

Inputs read: memory repo AGENTS.md, MEMORY.md, `_index.md`, `projects/hyperion/STATUS.md`, `UI-PLAN.md`, `plans/architecture-direction.md`, `plans/hybrid-extraction-plan.md`; this folder's IMPLEMENTATION-PLAN.md, EVALS.md, CODE-REVIEW-dsh-documents.md, PLATFORM-WORKSTREAMS.md (§5 overrides §1-4); `reports/2026-12-04-phase-a-ai-first-pass.md`; owner handoff `2026-12-03-hyperion-workbench-technical-handoff-chatgpt.docx` (OCR sections superseded).

---

## 0. Headline verdicts

1. **For the hackathon, ship one auditor, not a platform.** The Traffic-to-Pavement (T2P) Consistency Auditor, end to end, with evidence a reviewer can click. The platform (W1-W8) is shown as one architecture slide. [G: judging criteria for 8.0 are not published; https://hackathon.nhai.org/Hackathon showed "Currently no program available" [V]]
2. **No vectors in the demo's critical path.** Every T2P finding is a numeric/date comparison between extracted facts; §5 already bans vector equality for numbers. Clause lookup for a handful of IRC clauses is a SQL clause index plus Postgres full-text. Vectors come after the hackathon, behind a retrieval test.
3. **One store: PostgreSQL (+ pgvector later).** Qdrant is deferred, not rejected. §5's "Postgres is truth, the index is rebuildable" holds; the index just doesn't need a second service yet.
4. **Keep text-layer-first extraction.** It is the only approach here with evidence: 473/473 facts statused, 399 auto-accepted with 0 wrong, 6/6 known issues caught [R, AI first pass, not gold]. Layout models fill office formats and tables; a VLM never becomes the evidence source.
5. **Checks = Python functions + a YAML rule card.** YAML alone cannot express tolerance, units and chainage logic; Python alone loses the citation/edition discipline an engineer audits.
6. **Licence flag to resolve: PyMuPDF is AGPL** (https://pypi.org/pypi/pymupdf/json [V]); the sidecar depends on it. Fine for a private hackathon build [G]; must be decided before any distribution.

---

## 1. Diagram

```mermaid
flowchart LR
  subgraph Inputs["DPR package (private, never in git)"]
    PDF[PDF text-layer pages]
    SCAN[Scanned / image pages]
    XLS[Excel workbooks]
    OFF[DOCX / PPTX]
    DWG[DWG/DXF drawings]
  end

  subgraph Sidecar["Python sidecar hyperion_extract (local only, no network)"]
    M1[M1 text+coords layer + health flags]
    M2[M2 rule router]
    OCR[M4 RapidOCR CPU fallback]
    OFFX[Office adapter: openpyxl x2, python-docx/pptx or Docling localhost]
    M6[M6 reconcile]
    M7[M7 validators]
    SCHED[W2 schedule/chainage parser]
    CHK[Check runner: Python checks + YAML rule cards]
  end

  subgraph Store["PostgreSQL (single service)"]
    SRC[(source_file sha256, immutable)]
    FACT[(fact: page, bbox, status, source_role)]
    CHAIN[(schedule rows: numrange chainage)]
    CLAUSE[(clause index: standard, edition, clause_no, text, tsvector)]
    FIND[(finding + reviewer_decision)]
    VEC[(pgvector chunks: AFTER hackathon)]
  end

  subgraph Plugin["TS plugin dsh-dpr (DSH 0.2.2-rc.5)"]
    T1[dpr_extract]
    T2[dpr_facts_read]
    T3[dpr_validate / dpr_check]
    T4[dpr_eval]
  end

  subgraph UI["ui/workbench"]
    RD[Review Desk: PDF.js bbox evidence]
    REG[Findings Register]
    EVC[Evaluation Centre]
  end

  PDF --> M1 --> M2
  SCAN --> M2 --> OCR --> M6
  M2 --> M6
  XLS --> OFFX --> M6
  OFF --> OFFX
  DWG -. after hackathon .-> OFFX
  M6 --> M7 --> FACT
  M6 --> SCHED --> CHAIN
  FACT --> CHK
  CHAIN --> CHK
  CLAUSE --> CHK
  CHK --> FIND
  Plugin -->|hardened runner: argv, env allow-list, byte cap, timeout| Sidecar
  Plugin --> Store
  UI -->|ui-spec/1 JSON only| Plugin
  LLM[Local LLM: drafts observation text only] -.-> FIND
```

---

## 2. Plugin boundaries and contracts

**Hackathon: one TS plugin + one Python sidecar.** PLATFORM-WORKSTREAMS plans five plugins (dsh-dpr-extract, dsh-standards-kb, dsh-dpr-index, dsh-dpr-checks, dsh-evals) [R]. Five packages, five peer ranges and a lockfile change in three days is pure risk. Keep the five as **modules** inside one plugin with the same schema boundaries, so splitting later is mechanical.

| Module (future plugin) | Owns | Tool API (input -> output) | Contract |
|---|---|---|---|
| extract | sidecar M1-M7, office adapter | `dpr_extract({file_id}) -> {facts_ref, health_ref}` | `hyperion.dpr.facts/1` [R] |
| facts | read API over Postgres | `dpr_facts_read({doc, page?, label?, status?}) -> facts[]` | facts/1 |
| schedules | chainage tables | `dpr_schedule_read({doc, chainage_from, chainage_to}) -> rows[]` | schedule/1 |
| standards | clause index | `std_clause_get({standard, edition, clause}) -> clause` ; `std_clause_search({q, standard?}) -> clause[]` (FTS) | clause/1 |
| checks | rule cards + Python checks | `dpr_check({pack:"t2p", doc_set}) -> finding[]` | rule/1, finding/1 |
| evals | metrics | `dpr_eval({gold_ref, split}) -> metrics` | metrics.json (no NHAI values) [R] |
| ui | ui-spec emitters | `ui_spec_for({finding_id}) -> ui-spec/1` | ui-spec/1 |

Rules for every tool: returns `source_role` (standard / project_requirement / dpr_package) [R §5]; any value without `{file sha256, page, bbox}` or `{sheet, cell}` renders UNVERIFIED; result states Passed / Review required / Failed / Inconclusive / Not applicable / **Not evaluated** (handoff adds the last; it must never render as Passed).

**Sidecar pattern** (keep, it already exists [R]): TS tool -> spawn `python -m hyperion_extract <cmd>` with argv only, env allow-list, stdout byte cap, timeout; sidecar reads files by path, writes JSON to a run dir, returns a path + sha256. No sockets. One GPU worker at a time: load -> run -> save -> unload [R hardware note].

**Shared store:** the plugin owns one Postgres connection config (host plugin config, not env), migrations live in `schemas/sql/` under the plugin, every module writes only its own tables and reads others through views. When split into plugins later, the `extract` plugin owns migrations and the others declare it as a peer. Qdrant, if adopted, is written only by an `index` job reading Postgres, so it is always rebuildable [R §5].

---

## 3. Extraction by format

| Format | Current approach | Alternatives considered | Verdict | Would change my mind |
|---|---|---|---|---|
| PDF with text layer | PyMuPDF words+coords as evidence, health flags, validators [R] | (a) Docling layout-first (MIT, v2.156.0; PDF/DOCX/XLSX/PPTX) https://docling-project.github.io/docling/usage/supported_formats/ [V]; (b) VLM page -> JSON | **Keep text-layer-first.** Evidence: 0 wrong auto-accepts on 473 facts [R]. Use Docling only for table structure on bounded pages, on localhost. VLM output has no trustworthy bbox and cannot be the evidence. | Held-out pages (>=10) show text-layer recall < 80% on tables, or Docling TEDS clearly better on DPR tables. |
| Scanned / image pages | M2 routes to RapidOCR on CPU; GPU engines need >=16 GB [R] | Granite-Docling-258M (Apache, TEDS 0.97 on its benchmark) https://huggingface.co/ibm-granite/granite-docling-258M [V]; v2 500M/2B (handoff) | **Hackathon: RapidOCR CPU, status `ocr_sourced`, never auto-accepted unless corroborated.** After: bake-off Granite-Docling vs RapidOCR on the held-out scanned pages. | A 4 GB run of Granite-Docling-258M fits and beats RapidOCR on cell accuracy. [G: 258M should fit 4 GB] |
| Drawings (plan & profile, 373 MB PDF) | Not handled; dsh-documents caps at 50 MB [R] | ColPali-style page retrieval; VLM region reading | **Out of hackathon scope.** Index page images only after; ColSmol-256M is MIT and small https://huggingface.co/vidore/colSmol-256M [V]; VRAM fit is [G]. | The T2P demo needs a drawing value (it does not [G]). |
| Excel | Not built; handoff says first-class (sheet, cell, formula, cached value) | Recompute formulas (LibreOffice / pycel) | **Load twice with openpyxl: formulas and `data_only=True`.** `data_only` returns the value cached at last Excel save; files written by other tools may have none https://openpyxl.readthedocs.io/en/stable/tutorial.html [V]. Store both; a blank cached value -> `unextracted`, flagged; never recompute for the demo. Evidence anchor = `{sheet, cell}`. | A DPR workbook in scope has no cached values (then recompute after, and label `computed`). |
| DOCX / PPTX | Not built; dsh-documents gives Markdown only, no bboxes [R] | Docling (localhost), python-docx/python-pptx | **python-docx / python-pptx for anchors (paragraph index, table cell, slide no.), Docling as optional structure pass.** Evidence anchor is structural, not bbox; UI shows the quoted text. | Reviewers need visual highlight in Word files (then render to PDF via LibreOffice and re-anchor). |
| DWG | None | LibreDWG (GPL-3+) https://raw.githubusercontent.com/LibreDWG/libredwg/master/README [V]; ODA File Converter -> DXF + ezdxf (MIT, DXF only) [ODA terms not read: G] | **After only.** Prefer ODA->DXF->ezdxf pending ODA licence read; avoid GPL in the plugin. | DWG files actually appear in the NH753B package (not observed [G]). |

**Licence note:** PyMuPDF AGPL or paid commercial https://pypi.org/pypi/pymupdf/json [V]; Marker weights modified OpenRAIL-M and optional LLM mode calls Gemini https://github.com/datalab-to/marker [V] -> reject Marker; MinerU custom licence https://raw.githubusercontent.com/opendatalab/MinerU/master/README.md [V] -> avoid.

---

## 4. Where vectors add value, and where they are a liability

| Use | Vectors? | Reason |
|---|---|---|
| T2P numeric checks (VDF, axle-load dates, traffic growth, MSA) | **No** | Exact SQL over facts; a nearest neighbour can silently match the wrong row. §5 already forbids vector equality for numbers [R]. |
| Chainage-ranged lookups | **No** | Postgres `numrange` + GiST overlap query. A knowledge graph adds a store for what is an interval join [G]. |
| Clause citation for the T2P pack (a few IRC clauses) | **No for hackathon** | Hand-curated `clause` rows, edition-pinned, Postgres FTS for search. Fewer than ~50 rows [G]. |
| "Find where else this value is discussed" across a 1,000-page DPR | **Yes, after** | Hybrid BM25 + dense + rerank with metadata pre-filter [R §5]. |
| Standards QA (free-text questions over IRC/MoRTH) | **Yes, after** | Needs the licensed PDFs first (open owner question [R]). |
| Visual pages / drawings | **Maybe, after** | Late interaction (ColSmol) only if text retrieval misses drawing content on the QA set. |
| Long-context "read the whole section" | **No on 4 GB** | A local model with a long context will not fit 4 GB VRAM at useful speed [G]; use the LLM only to draft observation text from an already-decided finding [R]. |

**Liabilities to remember:** stale index after re-extraction (fix: index keyed by fact sha + model id, rebuild job); embedding model drift (pin model id + revision); "plausible but wrong" retrieval shown as evidence (fix: retrieval output is a lead, only a fact/clause row is evidence).

BM25 note: plain Postgres `ts_rank` is not BM25; ParadeDB `pg_search` gives BM25 but is AGPL-3.0 https://raw.githubusercontent.com/paradedb/paradedb/main/README.md [V]. Hackathon: `ts_rank` is enough for clause search over tens of rows [G].

---

## 5. Stores

| Option | For | Against | Verdict |
|---|---|---|---|
| Postgres + Qdrant (§5) | Mature filters, rebuildable index | Two services on a Windows laptop; Qdrant unused by any demo feature | **Defer Qdrant** |
| **Postgres + pgvector** | One service; HNSW up to 2,000 dims, hybrid via FTS + rank fusion; pgvector v0.8.7 https://github.com/pgvector/pgvector [V] | Postgres must install cleanly on the demo laptop | **Adopt** (vectors off until after) |
| Embedded: LanceDB 0.42.1 (Apache) / sqlite-vec 0.1.9 | Zero-install | sqlite-vec "pre-v1, expect breaking changes" https://raw.githubusercontent.com/asg017/sqlite-vec/main/README.md [V]; §5 already moved off SQLite/LanceDB [R] | Fallback only if Postgres won't run on the laptop |
| Qdrant local mode (`path=`) | No server | Documented for development/testing https://raw.githubusercontent.com/qdrant/qdrant-client/master/README.md [V] | Not for the demo |

Changes my mind: a retrieval test that needs >1M vectors with heavy payload filtering at interactive latency (then Qdrant earns its service).

---

## 6. Embeddings (after hackathon)

| Model | Facts | Source |
|---|---|---|
| **EmbeddingGemma 2** (exists) | Released 2026-10-06, Apache 2.0, 740M total / 270M text-only, 768-d (512/256/128 Matryoshka), 8,192 tokens, prompts `task: search result \| query: …` and `title: … \| text: …`, **no fp16 (NaN)**, MTEB Eng v2 68.46 | https://ai.google.dev/gemma/docs/embeddinggemma/model_card_2 [V] |
| EmbeddingGemma 300M (v1) | Gemma terms (not Apache), 2,048 tokens, 768-d | https://huggingface.co/google/embeddinggemma-300m [V] |
| Qwen3-Embedding-0.6B | Apache, 596M, 1,024-d, 32K ctx | https://leaderboard.mteb.org/models/Qwen/Qwen3-Embedding-0.6B [V] |
| Granite embedding R2 311M multilingual | Apache, 32K ctx, multilingual retrieval 64.0 vs EmbeddingGemma-300M 62.5 in IBM's table | https://github.com/ibm-granite/granite-embedding-models [V] |

CPU speed: **not verified** for any model. GTX 1650 (Turing) has no native bf16 [G]; with fp16 forbidden, run EmbeddingGemma 2 in **fp32 on CPU**, batched.
Verdict: EmbeddingGemma 2 text-only stays the §5 choice, but only after a 50-query technical-retrieval test (standards QA + DPR passages) against Granite R2 311M; pick on recall@10, then measure CPU docs/sec on the owner's laptop. Do not truncate dims before that test [R §5].
Changes my mind: Granite R2 beats it by > 3 points recall@10 on our set, or EmbeddingGemma 2 CPU throughput makes a full-DPR index take > 1 hour [G threshold].

---

## 7. Checks

| Option | Verdict |
|---|---|
| YAML rules only (W5 plan) | Too weak for unit conversion, tolerance bands, chainage joins, date logic. |
| Python check functions only | Expressive but citations/editions drift into code comments. |
| LLM proposes, rules verify | After the hackathon, as a rule *authoring* aid; never at runtime, and never creates a finding [R]. |
| **Adopt: YAML rule card + Python check function** | Card = `id, title, standard, edition, clause, quote_sha256, inputs (fact labels / schedule), tolerance, severity, states`. Function = pure `check(inputs) -> state, evidence[]`. |

Engineer workflow: write the card; pick the clause row (edition-pinned, quote hash); write the function; add two fixtures (one pass, one fail) with synthetic values; `pytest` must show both; CI refuses a card whose clause row or edition is missing. A rule with missing inputs returns **Not evaluated**, never Passed.
First pack (T2P): VDF per vehicle class Traffic report vs Pavement report (the reversal case), axle-load survey dates (23 vs 22 Apr 2026 per handoff [R, page refs unchecked]), growth rate and design period consistency, design MSA recomputation within tolerance.

---

## 8. Generative UI

| Option | Facts | Verdict |
|---|---|---|
| **ui-spec/1 + component registry** (W7) | Server sends JSON only; unknown/evidence-less renders UNVERIFIED [R] | **Keep.** It is the "no source, no claim" enforcement point. |
| assistant-ui 0.15.38 (MIT): tool calls as React components | https://raw.githubusercontent.com/assistant-ui/assistant-ui/main/README.md [V] | After: if a chat sidebar is wanted, render our registry components as its tool UIs. |
| CopilotKit 1.91.0 (MIT), AG-UI / A2UI | https://raw.githubusercontent.com/CopilotKit/CopilotKit/main/README.md [V] | Reject for hackathon: second protocol, more surface. |
| JSON forms (RJSF Apache / JSON Forms MIT) | [V per research file] | Use only for the reviewer decision form. |

Hackathon: **no chat sidebar.** A reviewer in 10 minutes clicks findings, not prompts.

---

## 9. Evals

- Metrics (keep, evidence-based [R]): auto-accepted-but-wrong (gate 0), review share (< 20%), known issues caught / false alarms, per-finding evidence completeness (every finding has >= 2 anchors, both opening on the right bbox), Not-evaluated rate.
- Gold set: owner freezes 473 facts; split **dev** (the current 20 pages) vs **held-out** (>= 10 new pages, list of page sha256 committed, contents not in git). Router and thresholds may be tuned only on dev; held-out runs once per release and is reported separately.
- 6 known issues become 6 regression tests; add >= 6 **negative controls** (consistent pairs) so the auditor proves it does not cry wolf.
- Standards QA set (after): 50 questions with clause answers, edition-pinned, for the embedding test (§6).
- Label everything "AI first pass, not gold" until the freeze [R].

---

## 10. Marketplace plugins, re-verified 2026-12-04

| Package | Fact | Source | Verdict |
|---|---|---|---|
| dsh-documents | npm `latest` **1.2.1** (MIT); versions listed 1.0.0-1.2.1; **0.9.3 is not on npm**; `dsh.engines.dsh: ">=0.2.1-rc.3"`; client injects layout/sidebar UI; update check to npm registries every 6 h unless `updateCheck:false` | https://registry.npmjs.org/dsh-documents [V] | **Do not install for the hackathon.** Version reviewed (0.9.3) ≠ published; under npm semver, `>=0.2.1-rc.3` does not match `0.2.2-rc.5` without includePrerelease [G: rule known, not executed]; 50 MB cap; Docling egress risk [R]. |
| dsh-pdf-reader 0.2.0 | MIT; Python PyMuPDF (AGPL); page crops sent to configured vision model | https://registry.npmjs.org/dsh-pdf-reader [V] | Reject: duplicates M1, adds egress path. |
| @anionex/dsh-vision-toolkit 0.1.54 | MIT; peers allow 0.2.2-rc.5; remote vision provider by default | https://registry.npmjs.org/@anionex%2Fdsh-vision-toolkit [V] | Reject unless pinned to a local endpoint; not needed. |
| @nanmicoder/dsh-agent-teams 0.1.32 | MIT; ~24 peers at `*` | https://registry.npmjs.org/@nanmicoder%2Fdsh-agent-teams [V] | Defer. |
| @wxg-prc-cpg/dsh-weknora 0.1.0 | MIT; client for a self-hosted WeKnora server | https://raw.githubusercontent.com/Tencent/WeKnora/main/packages/dsh-weknora/package.json [V] | Not used [R §5]. |
| @deepseek-ai/dsh host | 0.2.2-rc.5 is `latest` | https://registry.npmjs.org/@deepseek-ai/dsh [V] | Base stays rc.5. |

---

## 11. The reviewing engineer's view (10-minute demo)

What they trust: a value they can see highlighted on the original page, next to the conflicting value in the other report, next to the clause that makes it matter, with a clear state and the reviewer's decision recorded. What they ignore: architecture diagrams, embedding names, chat.

Demo script (proposal): 1) open NH753B package, health summary (30 s); 2) T2P Register: VDF reversal Failed, axle-load date Review required, negative controls Passed (2 min); 3) click finding -> two PDFs side by side, bboxes lit, clause quote (2 min); 4) reviewer accepts, local LLM drafts the observation, engineer edits (2 min); 5) Evaluation Centre: 0 wrong auto-accepts, held-out numbers (2 min); 6) one slide: how the platform scales to other rule packs (1 min).

**Verdict: narrow wins** for the hackathon [G, judged on clarity of evidence]. Changes my mind: published 8.0 criteria weighting breadth/scalability heavily (a 2025 NHAI hackathon reportedly used Innovation 30 / Feasibility 30 / Scalability 20 / Presentation 20, unverified).

---

## 12. Alternatives table (summary)

| Area | Current | Alternative | Verdict |
|---|---|---|---|
| Extraction | Text layer -> OCR | Layout-first (Docling) / VLM->JSON | Keep; Docling for office + tables; VLM never evidence |
| Vectors | EmbeddingGemma 2 + Qdrant for everything (§5) | No vectors in MVP; ColPali; KG; long context | No vectors in demo path; hybrid retrieval after |
| Store | Postgres + Qdrant | Postgres + pgvector; LanceDB/sqlite-vec | Postgres + pgvector (off for demo) |
| Embedding | EmbeddingGemma 2 | Granite R2 311M, Qwen3-0.6B | EmbeddingGemma 2 pending retrieval test; fp32 CPU |
| Checks | YAML rule packs | Python; LLM-propose | YAML card + Python function |
| GenUI | ui-spec + registry, assistant-ui vs CopilotKit open | CopilotKit, JSON forms | ui-spec + registry, no chat for demo |
| Packaging | 5 plugins | 1 plugin + sidecar | 1 plugin, 5 modules, split later |
| Scope | Platform W1-W8 | T2P auditor only | T2P auditor for hackathon |

---

## 13. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| M9 TS plugin not green by end 5 Dec | High [G] | Fallback decision 5 Dec: demo from sidecar CLI + workbench reading facts.json, master untouched [R] |
| Full DSH build needs >= 16 GB RAM; never verified [R] | High | Build on owner's machine 4-5 Dec; record result in STATUS |
| Router/threshold numbers tuned on test pages [R] | Certain today | Held-out split before quoting |
| PyMuPDF AGPL | Medium (only on distribution) | Owner decision; pypdfium2 as later swap [G, licence not checked] |
| Postgres install on Windows demo laptop | Medium [G] | Pre-install 4 Dec; SQLite FTS5 fallback |
| NHAI data leaks via plugin egress (Docling URL, vision providers, npm update checks) | Medium | No marketplace plugins; sidecar no network; firewall check before demo |
| Page reference mismatch (printed vs PDF page) [R handoff vs facts.json] | Medium | Store both `pdf_page` and `printed_page` |
| fp16 NaN in EmbeddingGemma 2 on GTX 1650 | After only | fp32 CPU |

---

## 14. Work breakdown per agent (hackathon, 4-6 Dec)

| Agent | Inputs | Outputs | Done when | Test |
|---|---|---|---|---|
| A1 Facts export (M8) | sidecar, NH753B PDFs (local) | facts.json (facts/1) + Postgres load script | Review Desk opens a fact and highlights its bbox | pytest schema validation on synthetic PDF; manual click on 5 facts |
| A2 Schedules + T2P inputs | facts, TCS schedule (126 chainage rows [R handoff]) | schedule/1 rows with `numrange`, T2P input view | All T2P inputs resolved or Not evaluated | fixture with overlapping chainages |
| A3 T2P rule pack | clause rows (owner-supplied editions) | 4-6 YAML cards + Python checks | 6/6 known issues caught, negative controls Passed, 0 false alarms on dev | pass/fail fixture per rule; held-out run once |
| A4 UI wiring | ui-spec/1, findings | Register + side-by-side evidence + decision form | Demo script steps 2-4 run offline | Playwright smoke [G tool choice] on synthetic data |
| A5 Plugin M9 | sidecar CLI | TS plugin tools `dpr_extract`, `dpr_facts_read`, `dpr_check`, `dpr_eval` | vitest green on DSH 0.2.2-rc.5, lockfile committed with it | vitest + hardened-runner tests (timeout, byte cap) |
| A6 Evals + release gate (M10) | gold freeze, held-out list | metrics.json, report | Gates pass; labels correct | `bench/run_benchmark.py` on dev and held-out |

**After the hackathon:** office adapter (Excel x2 load, DOCX/PPTX anchors), Granite-Docling bake-off, embedding retrieval test, pgvector hybrid search, standards QA, ColSmol for drawings, plugin split, DWG via DXF.
