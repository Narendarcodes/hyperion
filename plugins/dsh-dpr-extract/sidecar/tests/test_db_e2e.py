"""End-to-end on Postgres + pgvector (synthetic data, mock inference). Needs HYPERION_TEST_DSN
pointing at a server where the user may create databases; skipped otherwise."""
import json
import os
import uuid

import psycopg
import pytest

from dbfixtures import make_dpr, make_standard, make_tcs
from hyperion_extract import db, registry, rules, rag, t2p, tcs, findings, standards
from hyperion_extract.adapters import GraniteDocling2BAdapter, XiaomiOCR0Adapter, LiveInferenceUnavailable
from hyperion_extract.embed import HashingEmbedder
from hyperion_extract.facts import add_manual_fact
from hyperion_extract.worker import run_engines

DSN = os.environ.get("HYPERION_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="HYPERION_TEST_DSN not set")
PID = "TEST-PRJ"


@pytest.fixture(scope="module")
def conn(tmp_path_factory):
    name = "hyp_test_" + uuid.uuid4().hex[:8]
    with psycopg.connect(DSN, autocommit=True) as admin:
        admin.execute(f"CREATE DATABASE {name}")
    dsn = psycopg.conninfo.make_conninfo(DSN, dbname=name)
    c = db.connect(dsn)
    assert db.migrate(c) == ["0001_core.sql", "0002_standards.sql", "0003_validation.sql", "0004_views_grants.sql"]
    assert db.migrate(c) == []
    yield c
    c.close()
    with psycopg.connect(DSN, autocommit=True) as admin:
        admin.execute(f"DROP DATABASE {name} WITH (FORCE)")


@pytest.fixture(scope="module")
def world(conn, tmp_path_factory):
    d = tmp_path_factory.mktemp("docs")
    emb = HashingEmbedder()
    std = standards.ingest_standard(conn, make_standard(d / "irc37.pdf"), "https://example.invalid/irc.gov.in.037.2019.pdf",
                                    expected={"edition": "IRC:37-2018"}, embedder=emb)
    rules.load_cards(conn)
    tr = make_dpr(d / "traffic.pdf", "traffic", {"MCV": "5.11", "LCV": "1.20"}, "0.50", {"MCV": "5.0"}, "23 Apr 2026")
    pv = make_dpr(d / "pavement.pdf", "pavement", {"MCV": "1.20", "LCV": "5.11"}, "0.40", {"MCV": "4.0"}, "22 Apr 2026", extra=["Design MSA 31.42"])
    rows = [{"sr": 1, "from": "10+000", "to": "10+500", "length": "500", "tcs_id": "TCS-1"},
            {"sr": 2, "from": "10+500", "to": "11+300", "length": "790", "tcs_id": "TCS-2"},
            {"sr": 4, "from": "11+350", "to": "11+600", "length": "250", "tcs_id": "TCS-9"}]
    tc = make_tcs(d / "tcs.pdf", rows)
    revs = {}
    for name, path, dt in (("traffic", tr, "traffic_report"), ("pavement", pv, "pavement_report"), ("tcs", tc, "tcs_schedule")):
        r = registry.register_document(conn, PID, path, dt)
        registry.ingest_revision(conn, r["revision_id"], embedder=emb)
        revs[name] = r
    sha = {k: conn.execute("SELECT sha256 FROM core.document_revisions WHERE id=%s", (v["revision_id"],)).fetchone()["sha256"] for k, v in revs.items()}
    C = lambda key, code, val, label=None: {"fact_key": key, "label": label or key, "parameter_code": code, "raw_value": val}
    fx_tr = {(sha["traffic"], 0): [C("t.vdf.mcv", "traffic.vdf.MCV", "5.11"), C("t.vdf.lcv", "traffic.vdf.LCV", "1.20"), C("t.ldf", "traffic.ldf", "0.50"),
                                   C("t.g", "traffic.growth.MCV", "5.0"), C("t.date", "traffic.survey_date", "23 Apr 2026")]}
    fx_pv = {(sha["pavement"], 0): [C("p.vdf.mcv", "pavement.vdf.MCV", "1.20"), C("p.vdf.lcv", "pavement.vdf.LCV", "5.11"), C("p.ldf", "pavement.ldf", "0.40"),
                                    C("p.g", "pavement.growth.MCV", "4.0"), C("p.date", "pavement.survey_date", "22 Apr 2026"), C("p.msa", "pavement.design_msa", "31.42")]}
    fx_tc = {(sha["tcs"], 0): [C(f"tcs.{r['sr']}", "tcs.row", json.dumps(r)) for r in rows] + [C("dr1", "tcs.drawing", "TCS-1"), C("dr2", "tcs.drawing", "TCS-2")]}
    summ = {}
    for name, fx in (("traffic", fx_tr), ("pavement", fx_pv), ("tcs", fx_tc)):
        summ[name] = run_engines(conn, revs[name]["revision_id"], [XiaomiOCR0Adapter("mock", fixtures=fx), GraniteDocling2BAdapter("mock", fixtures={})])
    pr = revs["pavement"]["revision_id"]
    for k, code, v in (("prj.pt", "project.pavement_type", "flexible"), ("prj.wt", "project.work_type", "new"),
                       ("prj.ct", "project.carriageway_type", "two lane two way"), ("prj.rc", "project.road_category", "NH"), ("prj.dp", "traffic.design_period", "15")):
        add_manual_fact(conn, PID, pr, 0, k, k, code, v)
    conn.commit()
    return {"std": std, "revs": revs, "summ": summ, "emb": emb}


def test_registration_idempotent_and_ingested(conn, world):
    r = world["revs"]["traffic"]
    path = conn.execute("SELECT storage_uri FROM core.document_revisions WHERE id=%s", (r["revision_id"],)).fetchone()["storage_uri"]
    again = registry.register_document(conn, PID, path, "traffic_report")
    assert again["new"] is False and again["revision_id"] == r["revision_id"]
    pc = conn.execute("SELECT class, text_layer_usable FROM core.page_classifications WHERE revision_id=%s", (r["revision_id"],)).fetchone()
    assert pc["text_layer_usable"] is True
    assert conn.execute("SELECT count(*) n FROM core.evidence_chunks WHERE project_id=%s", (PID,)).fetchone()["n"] >= 3


def test_mock_runs_are_labelled(conn, world):
    runs = conn.execute("SELECT DISTINCT mode, vram_check FROM core.extraction_runs").fetchall()
    assert {r["mode"] for r in runs} == {"mock"}
    assert {r["vram_check"] for r in runs} == {"unavailable"}  # no GPU: never 'released'


def test_live_backend_refuses_without_gpu():
    a = XiaomiOCR0Adapter("live")
    with pytest.raises(LiveInferenceUnavailable):
        a.load()


def test_facts_verified_against_text_layer(conn, world):
    rows = conn.execute("SELECT parameter_code, status FROM core.fact_current WHERE parameter_code LIKE 'traffic.vdf%%'").fetchall()
    assert rows and all(r["status"] == "verified" for r in rows)


def test_standard_identity_and_clauses(conn, world):
    s = world["std"]
    assert s["edition"] == "IRC:37-2018" and s["revision_note"] == "Fourth Revision" and s["publication"] == "November 2018"
    nos = {r["clause_no"] for r in conn.execute("SELECT clause_no FROM standards.clauses")}
    assert {"2.1", "4.2.2", "4.5.1.3", "4.6.1"} <= nos and "1.7" not in nos and "5.0" not in nos
    eq = conn.execute("SELECT has_formula, formula_text_layer_ok FROM standards.clauses WHERE clause_no='4.6.1'").fetchone()
    assert eq["has_formula"] is True


def test_card_without_source_phrase_is_rejected(conn, world, tmp_path):
    bad = {"id": "T2P-99", "version": "1", "module": "T2P", "title": "invented", "code_ref": "x", "internal_consistency": False,
           "standard_id": "IRC:37", "edition": "IRC:37-2018", "clause_no": "4.2.2", "evidence_phrases": ["a minimum annual growth rate of 7 per cent"]}
    (tmp_path / "T2P-99.json").write_text(json.dumps(bad))
    with pytest.raises(ValueError, match="evidence phrase not found"):
        rules.load_cards(conn, tmp_path)
    conn.rollback()


def test_t2p_and_lineage(conn, world):
    res = t2p.run(conn, PID)
    tcs_res = tcs.run(conn, PID)
    conn.commit()
    st = {}
    for r in res + tcs_res:
        if r["finding_id"]:
            st.setdefault(conn.execute("SELECT rule_id FROM validation.validation_runs WHERE id=%s", (r["run_id"],)).fetchone()["rule_id"], set()).add(r["state"])
    assert st["T2P-01"] == {"Failed"}                    # VDF swap detected
    assert st["T2P-02"] == {"Failed"} and st["T2P-07"] == {"Failed"}
    assert st["T2P-08"] == {"Review required"}           # draft card: never MATCHED
    assert st["T2P-09"] == {"Review required"}           # would fail (0.40 vs 0.50) but pending expert
    assert st["T2P-10"] == {"Review required"}
    assert "Failed" in st["TCS-02"] and "Failed" in st["TCS-06"] and "Failed" in st["TCS-08"]
    assert findings.lineage_violations(conn, PID) == []
    lin = conn.execute("SELECT * FROM validation.finding_lineage WHERE rule_id='T2P-09'").fetchall()
    assert lin and all(l["clause_no"] == "4.5.1" and l["edition"] == "IRC:37-2018" and l["filename"] and l["revision_sha256"] for l in lin)
    comp = conn.execute("SELECT computed FROM validation.validation_runs WHERE rule_id='T2P-09'").fetchone()["computed"]
    assert comp["deterministic_outcome"] == "Failed"


def test_finding_without_fact_link_is_rejected(conn, world):
    run = conn.execute("SELECT id FROM validation.validation_runs WHERE rule_id='T2P-01' LIMIT 1").fetchone()
    with pytest.raises(psycopg.errors.RaiseException, match="lineage contract"):
        with conn.transaction():
            conn.execute("SET CONSTRAINTS ALL IMMEDIATE")
            conn.execute("INSERT INTO validation.findings (validation_run_id, severity, state, message) VALUES (%s,'error','Failed','orphan')", (run["id"],))
    conn.rollback()


def test_applicability_not_evaluated_without_inputs(conn, world):
    from hyperion_extract.applicability import resolve_irc37
    registry.ensure_project(conn, "EMPTY")
    assert resolve_irc37(conn, "EMPTY")["outcome"] == "NOT_EVALUATED"
    conn.rollback()


def test_two_corpus_rag(conn, world):
    e = world["emb"]
    r = rag.search(conn, "standards", "cl. 4.2.2", edition="IRC:37-2018", embedder=e)
    assert r["route"] == "exact_clause" and r["results"][0]["clause_no"] == "4.2.2"
    r = rag.search(conn, "standards", "minimum annual growth rate commercial vehicles", edition="IRC:37-2018", embedder=e)
    assert not r["abstained"] and r["results"][0]["clause_no"] == "4.2.2" and r["mock_embeddings"]
    assert rag.search(conn, "standards", "growth", edition="IRC:37-2012", embedder=e)["abstained"]   # editions never mixed
    r = rag.search(conn, "evidence", "axle load survey date", project_id=PID, embedder=e)
    assert not r["abstained"]
    assert rag.search(conn, "evidence", "zzqx unrelated", project_id=PID)["abstained"]
    with pytest.raises(ValueError):
        rag.search(conn, "evidence", "x")
    conn.commit()
