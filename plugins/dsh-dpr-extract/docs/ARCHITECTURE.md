# Hyperion DPR Workbench: Architecture (revision 4)

Status: PLAN ONLY. No product code. Branch `feat/dpr-extract`. Revision 4, 2026-12-04 ~02:40 IST. Implementation tasks: `docs/IMPLEMENTATION-PLAN.md` (start at task A0).

What changed in revision 4 (owner decisions 2026-12-04 ~02:31-02:38 IST):
- **Compute:** a machine with a **16 GB VRAM GPU is available**. Most of the pipeline stays CPU. GPU engines (Xiaomi region mode, OvisOCR3, Granite Docling 2B) run **only** for drawings and scanned / no-text-layer pages, **load-on-demand, one model at a time** (load -> run -> persist outputs -> unload, VRAM freed before the next). Outputs are stored once and replayed elsewhere (`extraction_runs.mode='replay'`); the 4 GB GTX 1650 laptop never runs them (section 3.2).
- **PDF library: PyMuPDF only** (owner). AGPL acceptance not yet explicitly confirmed: open decision (section 14).
- **Standards source fixed** (section 7): the hackathon notice Drive folder carries the project DPR package only, no IRC/MoRTH texts; cited codes are taken from the DPR Reports; IRC:37-2018 and IRC:SP:84-2019 are obtainable from Public.Resource.Org and stored privately. Rule cards may be missing or draft; the engine still runs (Not evaluated).
- **Human review of the 473 facts deferred**; build first. Held-out pages are chosen by the implementer and recorded by SHA-256 page hash; facts stay "candidate gold" (section 10).
- Open-decision list rewritten (section 14).

Revision 3 (2026-12-04 IST): Revision 2 (`6598397e`) followed the owner's direction of 02:23 IST; revision 3 follows the owner's decision at 02:26 IST that **RAG is in hackathon scope** ("rag has to be there"), with the store choice delegated to the architect ("whichever best").

What changed in revision 3:
- **RAG is in the hackathon build** as a shared retrieval layer: hybrid lexical + dense retrieval with citations over standards and project documents.
- **Vector store: pgvector inside the same PostgreSQL** (decision in section 6.3). Qdrant stays a future option.
- Numeric, arithmetic and chainage checks still never use retrieval output as evidence; TCS Schedule Integrity rules stay deterministic (owner §1).
Labels: **[V]** verified from a page opened (URL given), **[R]** verified from repo/handoff files, **[G]** guess or inference, not verified.

What changed from revision 1:
- Scope: **two** functional modules (T2P primary, TCS Schedule Integrity second), not T2P alone.
- **One shared ingestion + extraction pipeline**; modules consume stored artefacts through a manifest. No per-module extraction.
- **Core evidence lineage is in hackathon scope** (was deferred).
- Kept (revision 2): no Qdrant; Postgres single system of record; YAML rule card + pure Python check; one TS plugin + Python sidecar; no marketplace plugins; no chat sidebar.

---

## 1. Product scope and rationale

| Module | Status for hackathon | Why |
|---|---|---|
| M-T2P: Traffic-to-Pavement Design Consistency Auditor | **Primary, functional** | Highest engineering value; known issues already found (VDF reversal, axle-load date gap) [R]. |
| M-TCS: TCS Schedule Integrity Auditor | **Second, functional** | Structured, arithmetic, deterministic; proves the shared pipeline serves a second module without re-extraction. TCS Schedule is 5 pages, ~126 chainage rows; TCS drawings 20 pages [R handoff]. |
| Shared RAG layer: standards + project-document retrieval with citations | **Functional (rev 3)** | Clause grounding and applicability for T2P, related-passage evidence, reviewer search. |
| Visual (ColPali-style) retrieval, geometric/dimensional TCS compliance, cost/BOQ, curves, alignment | **Planned / coming soon** | Shown as distinct, never as passed. |

Claims we will make: two deterministic modules; shared extraction reused across them; core end-to-end evidence lineage implemented; cited hybrid RAG over standards and project documents with a measured retrieval score.
Claims we will NOT make: geometric or dimensional compliance of cross-sections; advanced lineage visualisation; cross-version derivation graphs; project-wide knowledge graph; frozen gold (until independently verified).

---

## 2. Architecture diagram

```mermaid
flowchart TB
  subgraph SRC["Project document set (private; never in git or public services)"]
    TSR[Traffic Survey Report PDF]
    PDR[Pavement Design Report PDF]
    TCSS[TCS Schedule PDF]
    TCSD[TCS drawings PDF]
    SCH[Technical Schedules A-D]
    XLS[Excel workbooks]
    DOC[DOCX / PPTX]
  end

  subgraph ING["Shared ingestion (sidecar, local only)"]
    REG[Register: sha256, type, project, source_role, revision, format, counts]
    CLS[Page / section classification + project-scope filter]
    TXT[Native text + coords + text-layer health]
    OFF[Excel formulas + cached values; DOCX paras; PPTX slides]
    CAN[Canonical document representation]
  end

  subgraph SEL["Selective extraction scheduler"]
    NEED[Artefact requests from module manifests]
    RT[Router: cheapest adequate engine per region]
    E1[RapidOCR CPU: scanned regions]
    E2[Xiaomi region mode: tables/schedules *GPU>=16GB*]
    E3[OvisOCR3: formula/layout failures *GPU>=16GB*]
    E4[Granite Docling 2B: selected drawing regions *GPU>=16GB*]
    REC[Reconcile + validators]
  end

  subgraph PG["PostgreSQL: single system of record"]
    L1[(source_documents / document_revisions)]
    L2[(extraction_runs / extracted_artifacts JSONB)]
    L3[(engineering_facts)]
    L4[(validation_rules / validation_runs)]
    L5[(findings / evidence_links)]
    L6[(review_decisions / report_snapshots)]
  end

  subgraph MOD["Evaluation modules (deterministic Python + SQL)"]
    T2P[M-T2P manifest + checks]
    TCS[M-TCS manifest + checks]
  end

  subgraph UI["ui/workbench (ui-spec/1 registry)"]
    DR[Document register + extraction status]
    MS[Module status]
    EV[Evidence view: two regions, bboxes, values, clause, lineage]
    RV[Review actions]
  end

  SRC --> REG --> CLS --> TXT --> CAN
  CLS --> OFF --> CAN
  CAN --> L1
  CAN --> L2
  T2P -->|missing artefacts| NEED
  TCS -->|missing artefacts| NEED
  NEED --> RT --> E1 & E2 & E3 & E4 --> REC --> L2
  REC --> L3
  L3 --> T2P & TCS
  L4 --> T2P & TCS
  T2P & TCS --> L5
  L5 --> EV
  RV --> L6
  PG --> DR & MS
  subgraph RAG["Shared RAG layer (rev 3)"]
    CHK[Chunker: text_chunk / table_record / formula_record from canonical doc + facts]
    EMB[EmbeddingGemma 2 text-only, fp32 CPU, batched]
    HYB[Hybrid search: tsvector + pgvector HNSW, RRF fusion, metadata pre-filter]
    RR[Optional local reranker]
  end
  CAN --> CHK --> EMB --> L7[(rag_chunks + rag_embeddings pgvector)]
  L7 --> HYB --> RR --> T2P
  HYB --> EV
  FUT[Future: ColPali-style visual retrieval, Qdrant if scale demands]:::future -.-> PG
  classDef future stroke-dasharray: 5 5
```

---

## 3. Shared ingestion and extraction

### 3.1 Always-on, cheap stage (every registered document, once per revision)
1. Register: `sha256`, filename, project_id, document type, `source_role` (standard / project_requirement / dpr_package [R §5]), revision label, format, size.
2. Basic metadata + counts: pages / worksheets / slides.
3. PDF: native text with word coordinates (normalised bbox 0-1, top-left origin [R]) and M1 health flags (junk layer, hidden white text, lost superscripts, image-only pages/regions, microtext) [R].
4. Page/section classification (M2 router classes) and **project-scope filter** (the Pavement report also contains NH-113 text [R handoff]).
5. Physical page index and **printed page label** (both stored; the handoff cites printed pages, facts.json cites PDF pages [R]).
6. Excel: openpyxl loaded twice, formulas and `data_only=True` cached values, stored separately; cached values exist only if last saved by Excel https://openpyxl.readthedocs.io/en/stable/tutorial.html [V]. Blank cached value = warning, never recomputed silently.
7. DOCX: paragraph index, style, table/cell refs. PPTX: slide number, shape/text refs.
8. Canonical representation: `canonical_doc/1` JSON (pages/sheets/slides -> blocks -> spans with anchors), stored as an `extracted_artifact`.

### 3.2 Selective, expensive stage (only on request)
Expensive engines run **only** for regions that a module manifest needs and that the cheap stage could not supply at adequate quality.

| Trigger | Engine | Note |
|---|---|---|
| Image-only page/region | RapidOCR (CPU) | Available on 4 GB laptop [R] |
| Table/schedule region with failed or suspicious text layer | Xiaomi region mode | Needs GPU >= 16 GB [R] |
| Formula/layout failure | OvisOCR3 | Needs GPU >= 16 GB [R] |
| Selected drawing regions (e.g. TCS title blocks) | Granite Docling 2B | Needs GPU >= 16 GB [R] |
| Visual interpretation | Only where a check declares it | none in hackathon checks [G] |

**Compute plan (revision 4, owner 2026-12-04):**
- A **16 GB VRAM machine is available** (the "GPU host"). The 4 GB GTX 1650 laptop never runs the GPU engines.
- **CPU by default:** registration, text layer + health (M1), router (M2), RapidOCR, reconciliation (M6), validators (M7), Excel/DOCX/PPTX, embeddings (fp32 CPU), all module checks.
- **GPU only for** drawing pages and scanned / no-text-layer pages (router classes from M2 + `text_layer_usable=false`), and only for regions a module manifest requests.
- **One model at a time, load-on-demand:** the GPU worker processes a queue grouped by engine: load engine -> run all queued regions for it -> persist each output as an `extracted_artifact` (plus a run record) -> unload and free VRAM (`del model; gc.collect(); torch.cuda.empty_cache()`; assert free VRAM back to the pre-load baseline +-5%) -> next engine. Never two engines resident; no concurrency.
- Each engine reportedly needs ~16 GB on its own [owner, unverified]. **Per-engine peak VRAM is UNVERIFIED until measured**: the worker records `torch.cuda.max_memory_allocated()` and `nvidia-smi` peak per run into `extraction_runs.warnings.peak_vram_mb`. If an engine OOMs, the run is `status=failed`, the region stays **Needs extraction**, and the next engine still runs.
- **Store once, replay elsewhere:** the laptop and demo import those artefacts as `extraction_runs.mode='replay'` with the original engine, engine_version, model_revision, host and `source_run_id`. Lineage never shows a replay as live. Without a run or replay, the dependent check returns **Needs extraction**.

### 3.3 Store once, reuse everywhere
- Every engine output is an `extracted_artifact` keyed by `(revision_id, anchor, artifact_type, engine, engine_version, params_hash)`. Same key = reuse, never re-run.
- A module never re-extracts a document; it asks for missing **regions** only.
- New engine version = new run, old runs kept; reconcile chooses, and the choice is recorded.

### 3.4 Module manifests and activation
Each module ships `module.yaml`:

```yaml
module: tcs_schedule_integrity
version: 0.1.0
requires:
  - artifact: schedule_rows        # from TCS Schedule pages
    doc_role: project_requirement
    doc_type: tcs_schedule
    min_status: [verified, ocr_sourced_corroborated]
  - artifact: drawing_register
    doc_type: tcs_drawings
  - artifact: title_block_metadata
    doc_type: tcs_drawings
    optional: true                 # check TCS-09 returns Not evaluated without it
rules: [TCS-01, TCS-02, TCS-03, TCS-04, TCS-05, TCS-06, TCS-07, TCS-08, TCS-09]
```

Start sequence: (1) resolve each requirement against `extracted_artifacts`; (2) reuse what exists; (3) enqueue only missing/insufficient regions to the selective stage; (4) any requirement still unmet -> rule state **Not evaluated** (input absent) or **Needs extraction** (engine required but not run); (5) never substitute missing data.

---

## 4. Module specifications

### 4.1 M-T2P: Traffic-to-Pavement Design Consistency Auditor
Inputs (manifest): Traffic Survey Report traffic tables (e.g. Table 7-1 VDF, Table 8-1 MSA projection [R handoff]); Pavement Design Report Tables 3-1, 3-2, 5-1 [R handoff]; VDF/LDF records; growth-rate records; MSA and cumulative MSA records; design parameters (design period, construction period, lane/directional distribution); formula records (Excel cells where present); Technical Schedules for applicability.

| Rule | Check | Type |
|---|---|---|
| T2P-01 | VDF per vehicle class: Traffic report vs Pavement report (catches the reversal [R]) | compare, exact/tolerance |
| T2P-02 | LDF / lane distribution factors consistent across reports | compare |
| T2P-03 | Traffic location used for projection (Ch. 137+800 per handoff) matches the counts adopted | compare |
| T2P-04 | Growth rates per vehicle group and year mapping consistent | compare |
| T2P-05 | Yearly MSA recomputed from inputs using the **formula stated in the report or a pinned clause**; compare intermediate and cumulative values | recompute |
| T2P-06 | Cumulative MSA = running sum of yearly values | arithmetic |
| T2P-07 | Survey dates / axle-load survey dates consistent (23 vs 22 Apr 2026 per handoff [R, page refs unchecked]) | compare |
| T2P-08 | Standards cited by the consultant are applicable per Technical Schedules: RAG retrieves candidate clauses/schedule passages with citations; the result is **Review required** with the retrieved passages as leads until an engineer confirms (never auto-Passed) | applicability (RAG-assisted) |

No IRC/MoRTH threshold is written into any rule until the owner supplies the clause, edition and quote. Until then such rules run in **compare-only** mode (inconsistency between documents), never "non-compliant with code".

### 4.2 M-TCS: TCS Schedule Integrity Auditor
Inputs: TCS Schedule rows (serial, chainage from/to, length, TCS id, description), drawing register (from the TCS drawings PDF page list/title blocks, or a separate register if one exists: owner decision D2), optional title-block metadata.

Chainage handling: parse `137+800` -> metres (137800) as numeric; store `numrange(from, to, '[)')`; keep raw string.

| Rule | Check | Result logic |
|---|---|---|
| TCS-01 | From/To parse and From < To | Failed if unparseable or inverted |
| TCS-02 | Stated length = To - From (tolerance 0, or rounding tolerance declared on the card) | Failed / Passed |
| TCS-03 | Rows ordered by chainage (per carriageway/side if the schedule has sides) | Review required on disorder |
| TCS-04 | Duplicate serial numbers / identical rows | Failed |
| TCS-05 | Gaps and overlaps vs **expected coverage** (`project_coverage` range + declared `intentional_discontinuities`, e.g. bypasses, structures, equations) | Gap inside expected coverage and not declared -> Review required; overlap -> Failed unless declared; outside coverage -> Not applicable; unknown coverage -> Inconclusive |
| TCS-06 | Every TCS id referenced in the schedule exists in the drawing register | Failed if missing |
| TCS-07 | Drawings in register never referenced (informational) | Review required |
| TCS-08 | Table continuation across PDF pages: no lost/duplicated rows at page breaks, header repeats ignored, serials contiguous | Failed / Review required |
| TCS-09 | Schedule description vs drawing title-block text (only where title block extracted with status verified) | else Not evaluated |

Out of scope: dimensions, layer thicknesses, geometric compliance. Rules use no retrieval output (owner §1); the shared RAG layer may only show related passages in the UI.

---

## 5. Core evidence lineage (hackathon scope)

### 5.1 Chain
source file -> document revision -> page/sheet/slide -> region + coordinates -> extraction run (engine + version, mode live/replay) -> raw extraction output -> canonical engineering fact -> normalisation -> validation rule (+version) -> validation run -> finding -> evidence link -> review decision/correction -> report snapshot.

### 5.2 Entities (PostgreSQL)

| Table | Key columns | Notes |
|---|---|---|
| `source_documents` | `id`, `project_id`, `filename`, `doc_type`, `source_role`, `format` | logical document |
| `document_revisions` | `id`, `source_document_id`, `revision_label`, `sha256` UNIQUE, `bytes`, `page_count`/`sheet_count`/`slide_count`, `registered_at`, `storage_uri` (local path; never git) | immutable |
| `extraction_runs` | `id`, `revision_id`, `stage` (cheap/selective), `engine`, `engine_version`, `model_revision`, `params_hash`, `mode` (live/replay), `host`, `started_at`, `finished_at`, `status`, `warnings` JSONB | |
| `extracted_artifacts` | `id`, `run_id`, `revision_id`, `artifact_type`, `anchor` JSONB, `payload` JSONB, `payload_sha256` | raw output, immutable |
| `engineering_facts` | `id`, `revision_id`, `label`, `raw_value`, `normalized_value` NUMERIC/TEXT, `unit`, `pdf_page_index`, `printed_page_label`, `sheet`, `cell`, `slide`, `paragraph`, `bbox` (x0,y0,x1,y1 normalised), `artifact_ids` UUID[], `normalization` JSONB (steps + version), `status` (verified/ocr_sourced/conflict/unextracted), `warnings` JSONB, `chainage` NUMRANGE NULL | current value is derived, never edited in place |
| `validation_rules` | `id` (e.g. T2P-05), `version`, `card` JSONB, `card_sha256`, `code_ref` (module:function@git sha), `approval_status`, `approved_by`, `approved_at` | (id, version) PK |
| `validation_runs` | `id`, `module`, `module_version`, `rule_id`, `rule_version`, `input_fact_ids` UUID[], `started_at`, `result_state`, `computed` JSONB | |
| `findings` | `id`, `validation_run_id`, `severity`, `state` (Passed/Review required/Failed/Inconclusive/Not applicable/Not evaluated/Needs extraction), `message` | LLM may draft `observation_text` only |
| `evidence_links` | `id`, `finding_id`, `fact_id`, `role` (lhs/rhs/input/clause), `clause_id` NULL | every finding >= 1 link; comparisons >= 2 |
| `review_decisions` | `id`, `target_type` (fact/finding), `target_id`, `action` (accept/reject/correct/comment), `previous_value`, `corrected_value`, `reviewer`, `reason`, `created_at` | **append-only**; corrections create events, the current fact view applies them |
| `report_snapshots` | `id`, `project_id`, `created_at`, `revision_ids`, `rule_versions` JSONB, `finding_ids`, `payload` JSONB, `payload_sha256` | frozen copy of evaluated data + rule versions |

Integrity: append-only enforced by revoking UPDATE/DELETE on immutable tables for the app role [G: implementation choice]; FK on every arrow in 5.1; a SQL view `fact_current` applies the latest review correction.

### 5.3 Lineage acceptance
Every finding -> facts -> artefacts -> run -> revision (sha256) resolvable by one query; every correction keeps previous value; every snapshot re-renders identically from its payload.

---

## 6. RAG layer (in hackathon scope, revision 3)

### 6.1 What RAG does, and what it may not do
| Use | Hackathon | Evidence status |
|---|---|---|
| Clause grounding: find the clause text for a rule card / a consultant's citation | Yes | Lead; becomes evidence only after the engineer pins it as a `clause` row (edition + quote hash) |
| T2P-08 applicability: retrieve Technical Schedule / contract passages that name governing standards | Yes | Lead; finding stays Review required |
| Related passages for a finding ("where else is this VDF discussed") | Yes | Lead, shown under the evidence view |
| Reviewer search box over project docs + standards (cited results, not a chatbot) | Yes | Lead |
| Numeric comparison, arithmetic, chainage logic (T2P-01..07, TCS-01..09) | **No** | Only extracted facts are evidence; vector similarity never decides a value [R §5] |

Rule: **no source, no claim.** Every retrieved item carries document revision sha256, page/sheet/slide, and region; an answer with no citation is not shown.

### 6.2 Pipeline
1. **Chunking from the canonical doc** (shared ingestion output, so no re-extraction): record types `text_chunk` (section-aware, ~300-500 tokens [G]), `table_record` (one row with header context), `formula_record` (Excel cell with formula + cached value). Each chunk keeps anchors to facts/regions and `source_role`.
2. **Project-scope filter applied before indexing** (drop NH-113 text from the Pavement report [R handoff]).
3. **Embedding:** EmbeddingGemma 2, text-only load (270M), 768-d, 8,192 ctx, prompts `title: … | text: …` for documents and `task: search result | query: …` for queries; **no fp16 (NaN)** https://ai.google.dev/gemma/docs/embeddinggemma/model_card_2 [V]. Run **fp32 on CPU**, batched, once per revision (GTX 1650 has no native bf16 [G]). Keep full 768-d until a retrieval test justifies truncation [R §5].
4. **Lexical:** Postgres `tsvector` (`ts_rank`; not true BM25 [V pgvector/ParadeDB notes]); exact clause numbers and chainages also matched by direct indexed queries.
5. **Hybrid:** metadata pre-filter (project, source_role, doc_type, revision) -> top-k from each of lexical and dense -> reciprocal rank fusion -> optional small local reranker [G: model not yet chosen] -> parent-context expansion [R §5].
6. **Generation (optional):** the local LLM may summarise retrieved passages *with inline citations*; it never creates findings or values [R].
7. Every query is logged as a `retrieval_run` (query, filters, model ids, results with scores) and linked from `evidence_links` when a reviewer attaches a passage.

Fallback: if the embedding model can't run on the demo laptop in time, the same search works lexical-only, labelled "lexical mode"; no claim of dense retrieval is made.

### 6.3 Store decision: pgvector in the same PostgreSQL (not Qdrant)
| Criterion | pgvector | Qdrant |
|---|---|---|
| Services on 4 GB Windows laptop | 0 extra (extension) | +1 service |
| Hybrid with FTS + metadata filters + lineage joins | one SQL query, same transaction | two systems, app-side join |
| Consistency with system of record | same DB, FK to chunk/revision | separate copy to keep in sync |
| Index | HNSW up to 2,000 dims (768 fits), v0.8.7 https://github.com/pgvector/pgvector [V] | HNSW, strong filtering |
| Scale needed | project corpus ~a few hundred thousand chunks at most [G] | built for much larger |

Verdict: **pgvector.** It is simpler, transactional with lineage, and enough at this scale. Qdrant remains a future option, rebuilt from Postgres if ever adopted [R §5]. Would change my mind: > ~1M vectors with heavy filtered queries over 200 ms p95 on the target machine.

### 6.4 Tables (added to section 5.2)
| Table | Key columns |
|---|---|
| `rag_chunks` | `id`, `revision_id`, `record_type`, `text`, `anchor` JSONB, `fact_ids` UUID[], `source_role`, `project_id`, `tsv` tsvector (GIN), `chunker_version` |
| `rag_embeddings` | `chunk_id`, `model_id`, `model_revision`, `dims`, `embedding` vector(768) (HNSW, cosine) |
| `retrieval_runs` | `id`, `query`, `filters` JSONB, `model_ids`, `results` JSONB (chunk_id, lexical/dense/fused scores), `created_at`, `actor` |

### 6.5 Still future
ColPali-style visual retrieval for drawings (ColSmol-256M, MIT https://huggingface.co/vidore/colSmol-256M [V]; VRAM [G]); EmbeddingGemma 2 image embeddings for drawing pages; Qdrant at scale; alternative embedders (Granite R2 311M https://github.com/ibm-granite/granite-embedding-models [V]) after the retrieval test.

---

## 7. Standards and rule cards

### 7.1 Standards sources (revision 4, owner 2026-12-04)
- **Project document set** = hackathon notice Drive folder `1zXd0nnfboLNdb2g6JhrJgfYNMSkz-qnF` ("NH753B Sagbara Netrang"), 5 zips: PATSC, Reports, Technical Schedules A-D, Typical Cross Sections, Plan & Profile (656 MB). It contains **no IRC or MoRTH texts** [R owner/inventory].
- **Codes cited by the DPR Reports** (verified by Drive exact-phrase search, owner session): IRC:37-2018, IRC:108-2015, IRC:64-1990, IRC:SP:84-2019. MoRTH Specifications for Road and Bridge Works, 5th Revision (2013) is **likely but unverified**.
- **Obtainable texts:** IRC:37-2018 https://law.resource.org/pub/in/bis/irc/irc.gov.in.037.2019.pdf and IRC:SP:84-2019 https://law.resource.org/pub/in/bis/irc/irc.gov.in.sp.084.2019.pdf (Public.Resource.Org) [URLs from owner; not opened in this revision]. IRC still prints "All Rights Reserved": store the PDFs **privately** (local `data/standards/`, gitignored; Drive private), **never in git**; cite clause + page + a short quote only.
- **Governing values come from the project Schedules A-D** (contract), not from consultant citations. Schedules and TCS PDFs are likely scanned -> OCR path (section 3.2).
- No other IRC text (IRC:108, IRC:64, MoRTH) is available; rules that would need them are **Not evaluated**.

### 7.2 Standards rule cards (`standard_card/1`)
```yaml
id: STD-IRC37-MSA            # referenced by T2P-05 / T2P-08
status: draft                # draft | expert_confirmed
standard_id: "IRC:37"
edition: "2018"
clause: "TODO-expert"        # exact clause number, read from the text; never guessed
page: null                   # PDF page of the clause in the law.resource.org copy
quote: "TODO-expert"         # <= 50 words, verbatim
quote_sha256: null
threshold: "TODO-expert"     # numeric threshold / formula, if the clause states one
source_url: "https://law.resource.org/pub/in/bis/irc/irc.gov.in.037.2019.pdf"
confirmed_by: null
confirmed_at: null
```
- Thresholds and clause numbers in this revision are **all TODO-expert**; none is invented.
- The engine works with missing or draft cards: a rule that needs a card with `status != expert_confirmed` runs **compare-only** where it can (document-vs-document), and any code-threshold part returns **Not evaluated** with reason `standard_card_missing|draft`.
- The owner's domain expert confirms cards later by editing YAML (clause, page, quote, threshold, `status: expert_confirmed`). **No code change**; card sha256 enters `validation_rules.card_sha256` so findings show which card version applied.

### 7.3 Validation rule cards

```yaml
id: T2P-05
version: 0.1.0
title: Yearly and cumulative MSA reproducible from stated inputs
module: t2p
applicability: {doc_types: [traffic_survey_report, pavement_design_report], project: NH-753B}
reference: {document: "<owner-supplied>", clause: "<exact>", edition: "<pinned>", quote_sha256: "<hash>"}
inputs: [aadt_cv_by_class, vdf_by_class, ldf, growth_rate_by_class, design_period_years, construction_period_years]
units: {vdf: "-", aadt: "veh/day", msa: "million standard axles"}
comparison: "recompute yearly MSA with the formula stated in the referenced source; |reported - computed| <= tolerance"
tolerance: {abs: "<declared>", rel: null}
missing_input: not_evaluated
fixtures: [fixtures/t2p_05_pass.json, fixtures/t2p_05_fail.json]
approval: {status: draft, approved_by: null}
```

- Every field above is mandatory; CI rejects a card without fixtures or with an unpinned edition.
- No IRC/MoRTH threshold or formula is invented; cards stay `draft` and compare-only until the owner pins clause + edition + quote.
- Consultant-cited standards are not presumed governing: T2P-08 checks them against Technical Schedules / contract documents.
- TCS cards are structural/arithmetic and carry `reference: internal-consistency` with no standards lookup.
- Missing inputs -> Not evaluated, never Failed.

---

## 8. User interface (hackathon)

- **Project workspace:** shared document register (registered, extracted OK, pages needing OCR, pages needing visual review, extraction failures, live vs replay runs) and lineage drill-down per document.
- **Module cards:** T2P and TCS with counts per state; future modules visibly "Planned", never green.
- **Finding view (evidence first):** two source regions side by side (PDF.js with bbox highlight), extracted raw + normalised values, pinned clause where relevant, deterministic result and computation, lineage panel (fact -> artefact -> run -> revision sha), reviewer actions (accept/reject/correct with reason).
- **Search (RAG) panel:** a search box with cited results (doc, page, highlighted region) and a "related passages" list on each finding; results can be attached as evidence by a reviewer. Not a chatbot.
- **Report snapshot** export.
- ui-spec/1 + component registry (server sends JSON, unknown or evidence-less renders UNVERIFIED) [R]. **No chat sidebar.** Local LLM only drafts observation text, editable by reviewer [R].

---

## 9. Storage and plugin boundaries

- One PostgreSQL database; migrations in `plugins/dsh-dpr-extract/schemas/sql/`.
- One DSH TypeScript plugin (existing boundary, DSH 0.2.2-rc.5 [R]) exposing tools; one Python sidecar `hyperion_extract` for ingestion, extraction and engineering calculations, called through the hardened runner (argv only, env allow-list, byte cap, timeout, no network) [R].

| Tool | Purpose |
|---|---|
| `dpr_register` | register a revision, run cheap stage |
| `dpr_extract_status` | register + extraction state per document/page |
| `dpr_module_run` | run a module: resolve manifest, request missing regions, execute rules |
| `dpr_facts_read` | facts with lineage |
| `dpr_finding_read` | finding + evidence links + lineage |
| `dpr_review` | append a review decision |
| `dpr_snapshot` | create/read report snapshot |
| `dpr_search` | hybrid RAG search with citations; logs a retrieval_run |
| `dpr_index` | (re)build chunks + embeddings for a revision |
| `dpr_eval` | metrics on dev / held-out (incl. retrieval) |

Internal sidecar packages: `ingest`, `extract` (engines, router, reconcile), `canonical`, `lineage`, `rag` (chunk, embed, search), `modules/t2p`, `modules/tcs`, `rules`, `evals`.

Marketplace plugins: none for the hackathon. Risks recorded:

| Package | Verified fact | Risk |
|---|---|---|
| dsh-documents | npm latest 1.2.1, 0.9.3 not published; `dsh.engines.dsh >=0.2.1-rc.3` https://registry.npmjs.org/dsh-documents [V] | prerelease range likely excludes 0.2.2-rc.5 [G]; Docling egress; 50 MB cap [R] |
| dsh-pdf-reader 0.2.0 | PyMuPDF (AGPL), crops to configured vision model https://registry.npmjs.org/dsh-pdf-reader [V] | licence, egress |
| @anionex/dsh-vision-toolkit 0.1.54 | remote vision provider by default https://registry.npmjs.org/@anionex%2Fdsh-vision-toolkit [V] | egress |
| @nanmicoder/dsh-agent-teams 0.1.32 | peers `*` https://registry.npmjs.org/@nanmicoder%2Fdsh-agent-teams [V] | unpinned peers |
| @wxg-prc-cpg/dsh-weknora 0.1.0 | needs WeKnora server [V research] | extra service |

---

## 10. Evaluation and acceptance

Datasets:
- 473 annotated facts = **candidate gold**, not frozen. **Human verification deferred** (owner 2026-12-04: build first). All metrics on them are labelled "AI first-pass, candidate gold".
- >= 10 **held-out pages chosen by the implementer** (not among the 20 tuning pages), recorded in git as `{document sha256, pdf_page_index, page_sha256}` where `page_sha256` = SHA-256 of the page's PyMuPDF text (`page.get_text("rawdict")` JSON, sorted keys) [implementation choice]; contents never in git; never used for OCR/router tuning; run once per release.
- Drawing sample: >= 15 TCS drawing pages (of 20 [R]) and >= 5 Plan & Profile sheets. TCS claims limited to validated checks.

| Area | Metric | Done-when gate |
|---|---|---|
| Extraction | auto-accepted-but-wrong | 0 on dev and held-out |
| Extraction | review share | < 20% [R] |
| T2P | exact numeric extraction on T2P inputs | 100% of T2P input facts verified or reviewed |
| T2P | VDF/LDF, growth, MSA arithmetic, cumulative MSA | known issues caught (VDF reversal, date gap); 0 false alarms on negative controls |
| T2P | Not evaluated behaviour | removing an input yields Not evaluated in fixture tests |
| TCS | length, ordering, duplicates, gaps/overlaps with expected coverage, drawing reference resolution, page continuity | each rule has seeded-error fixtures (synthetic) with 100% detection and 0 false positives; on the real schedule every row parsed or flagged |
| Lineage | finding -> facts -> artefacts -> run -> revision | 100% resolvable by one SQL query |
| Lineage | corrections | previous value retained; fact_current shows corrected value |
| Lineage | snapshot | re-render equals stored payload hash |
| RAG | recall@10 on a 50-query set (standards + project-doc questions written before indexing, answers = page/region) | target recall@10 >= 0.8 [G target]; reported with lexical-only baseline |
| RAG | citation validity | 100% of shown results open the cited page/region |
| RAG | leakage | 0 retrieved chunks outside project scope filter |

---

## 11. Risks and limitations

| Risk | Mitigation |
|---|---|
| GPU engines (Xiaomi, OvisOCR3, Granite Docling 2B) each reportedly need ~16 GB; laptop has 4 GB [R] | 16 GB VRAM host available (owner 2026-12-04): one engine at a time, load/run/persist/unload; outputs replayed (`mode=replay`) on laptop; per-engine peak VRAM unverified until measured; OOM -> Needs extraction |
| Scope grew (2 modules + lineage + RAG) with freeze 6 Dec | cut order: reranker, TCS-09, TCS-07, LLM summaries, lineage UI polish; never cut lineage tables or cited search |
| Full DSH build needs >= 16 GB RAM, unverified [R] | build on owner machine 4-5 Dec; fallback decision end 5 Dec |
| Clauses/editions not confirmed by expert | cards stay `draft` with TODO-expert fields; compare-only; missing card -> Not evaluated; expert confirms later by editing YAML only |
| Expected coverage for TCS unknown | Inconclusive instead of Failed; owner supplies coverage |
| Drawing register may not exist as separate doc | derive from TCS drawings PDF page index/title blocks |
| Printed vs PDF page mismatch | both stored |
| PyMuPDF AGPL https://pypi.org/pypi/pymupdf/json [V] | PyMuPDF is the only PDF library (owner, 2026-12-04); AGPL acceptance **not yet confirmed**: open decision O1 (section 14); private build assumed OK [G] |
| Data egress | sidecar no network; no marketplace plugins; embedding model loaded from local files; firewall check pre-demo |
| Embedding time on CPU unknown [unverified] | measure docs/sec on owner laptop day 1; index only in-scope docs; lexical-only fallback |
| fp16 NaN in EmbeddingGemma 2 [V] | fp32 on CPU |
| Retrieved passage mistaken for evidence | UI labels retrieval as lead; only pinned clause/fact rows are evidence |
| Standards PDFs not in the notice folder | fetch IRC:37-2018 and IRC:SP:84-2019 from Public.Resource.Org into private storage (never git); others (IRC:108-2015, IRC:64-1990, MoRTH) absent -> Not evaluated |
| Schedules A-D and TCS PDFs likely scanned [G] | route to RapidOCR (CPU) first, GPU engine only on failure; all OCR facts `ocr_sourced` until corroborated |
| Router numbers tuned on dev pages | held-out split |

---

## 12. Work breakdown per implementation agent (4-6 Dec)

| Agent | Inputs | Outputs | Done when | Test |
|---|---|---|---|---|
| A0 Schemas + migrations | this doc | JSON Schemas (canonical_doc/1, facts/2, rule/1, finding/2, module/1, ui-spec/1) + SQL migrations for §5.2 | migrations apply on empty Postgres; FKs + append-only grants in place | pytest: apply/rollback; insert chain; UPDATE on immutable table fails |
| A1 Shared ingestion | sidecar M1/M2, local docs | `dpr_register`, cheap stage, Excel x2, DOCX/PPTX anchors, printed page labels, scope filter | all NH753B docs registered with counts and sha256 | synthetic PDF/XLSX/DOCX/PPTX fixtures |
| A2 Selective extraction + reuse | manifests, artefacts | scheduler, artefact cache key, live/replay runs | second module run triggers 0 re-extraction of existing artefacts | test asserts run count unchanged on reuse |
| A3 Lineage | A0 tables | lineage writer, `fact_current` view, review events, snapshots | §10 lineage gates pass | pytest chain + correction + snapshot hash |
| A4 M-T2P | facts, cards | T2P-01..08 cards + checks + fixtures | known issues caught, negative controls pass, Not evaluated correct | pass/fail fixtures per rule; held-out once |
| A5 M-TCS | schedule rows, register | chainage parser, TCS-01..09 | seeded errors 100% detected, 0 FP; real schedule fully parsed/flagged | synthetic schedules with gaps, overlaps, dups, page breaks |
| A6 TS plugin (M9) | sidecar CLI | tools in §9 | vitest green on DSH 0.2.2-rc.5, lockfile committed with it | vitest + runner hardening tests |
| A7 UI | ui-spec, tools | register, module cards, evidence view, lineage panel, review, snapshot | demo script runs offline end to end | smoke test on synthetic data |
| A9 RAG layer | canonical docs, facts | chunker, EmbeddingGemma 2 CPU embedder, pgvector + tsvector hybrid search, `dpr_search`, `dpr_index`, retrieval_runs | 50-query set recall@10 reported vs lexical baseline; every result cites page/region | pytest on synthetic corpus: known-answer queries, scope filter, citation anchors |
| A8 Evals + release gate (M10) | candidate gold, held-out list | metrics.json, report | §10 gates pass; labels correct | `bench/run_benchmark.py` dev + held-out |

Detailed per-task specs (signatures, JSON shapes, tests, day plan): `docs/IMPLEMENTATION-PLAN.md`.

Order: A0 -> (A1, A3) -> A2 -> (A4, A5, A9) -> A6 -> A7 -> A8. Fallback decision end of 5 Dec: if A6 not green, demo via sidecar CLI + workbench reading Postgres; master untouched.

---

## 13. Alternatives table (revision 2, still valid in revision 4)

| Area | Chosen | Rejected / deferred | Reason |
|---|---|---|---|
| Scope | T2P + TCS Schedule Integrity | T2P only; full platform | owner direction; TCS is deterministic and proves reuse |
| Extraction | shared pipeline, selective engines | per-module pipelines; all engines on all pages | cost, consistency, lineage |
| Lineage | core chain now | defer | owner direction; credibility |
| Retrieval | Hybrid RAG (tsvector + pgvector, EmbeddingGemma 2) for clauses, applicability, related passages; SQL + NUMRANGE for all numeric/chainage checks | Qdrant; RAG deciding values | owner wants RAG; one DB keeps lineage transactional; values stay exact |
| Checks | YAML card + Python | YAML only; LLM runtime | expressiveness + audit |
| UI | evidence-first, no chat | chat sidebar | reviewer trust |
| Packaging | 1 TS plugin + sidecar | marketplace plugins | egress, licence, peers |

---

## 14. Decisions (revision 4)

Closed (owner, 2026-12-04 ~02:31-02:38 IST):
| # | Decision |
|---|---|
| C1 | GPU: a 16 GB VRAM machine is available; GPU engines only for drawings and scanned/no-text-layer pages, one model at a time, outputs replayed elsewhere |
| C2 | PDF library: PyMuPDF only |
| C3 | Standards source: notice Drive folder (project docs) + Public.Resource.Org copies of IRC:37-2018 and IRC:SP:84-2019, stored privately |
| C4 | Review timing: human verification of the 473 facts deferred; build first; candidate gold |
| C5 | (rev 3) RAG in scope, pgvector in the same Postgres |

Open:
| # | Decision | Default until answered |
|---|---|---|
| O1 | PyMuPDF AGPL acceptance (explicit) | private, non-distributed build only |
| O2 | TCS: project chainage coverage, intentional discontinuities (bypasses, structures, equations), and whether a separate drawing register exists | TCS-05 Inconclusive; register derived from TCS drawings PDF |
| O3 | MoRTH Specifications edition (5th Rev 2013 likely) | Not evaluated |
| O4 | Which standards Schedule D actually cites | T2P-08 Review required |
| O5 | Domain expert confirmation of clause numbers, quotes, thresholds | cards draft, compare-only |
| O6 | Measured per-engine peak VRAM on the 16 GB host | unverified; one engine at a time |
