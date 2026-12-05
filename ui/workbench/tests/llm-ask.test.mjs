// node --test tests/llm-ask.test.mjs  (synthetic data; fake chat endpoint; no model, no NHAI data)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {askLlm, llmConfig, mintSources, scopedArgs, toLlmParts, ASK_SYSTEM_PROMPT} from '../server/llm-ask.mjs';

const ctx = {project: 'SYN1', edition: 'IRC:37-2018'};
const reply = message => ({ok: true, json: async () => ({choices: [{message}]})});

test('no LLM env -> null config (deterministic router stays the default)', () => {
  assert.equal(llmConfig({}), null);
  assert.deepEqual(llmConfig({HYPERION_LLM_BASE_URL: 'http://x/v1/', HYPERION_LLM_MODEL: 'm'}), {baseUrl: 'http://x/v1', model: 'm', apiKey: 'injected'});
});

test('scope comes from env, never from the model', () => {
  assert.deepEqual(scopedArgs('dpr_evidence_search', {query: 'q', project: 'OTHER'}, ctx), {project: 'SYN1', query: 'q'});
  assert.deepEqual(scopedArgs('dpr_standards_search', {query: 'cl. 4.5', edition: 'IRC:37-2012'}, ctx), {query: 'cl. 4.5', edition: 'IRC:37-2018'});
});

test('model-chosen tool call -> cited part; uncited sentence stays unsourced (UNVERIFIED)', async () => {
  const seen = [];
  const replies = [
    reply({content: '', tool_calls: [{id: 't1', function: {name: 'dpr_evidence_search', arguments: '{"query":"design traffic"}'}}]}),
    reply({content: '{"answer":[{"text":"Design traffic is 20 msa.","sources":["S1"]},{"text":"Made-up claim.","sources":["S9"]}]}'}),
  ];
  const out = await askLlm('design traffic?', ctx, async (n, a) => { seen.push([n, a]); return {ok: true, result: {abstained: false, results: [{page: 4, chunk_type: 'narrative', text: 'design traffic 20 msa'}]}}; },
    {cfg: {baseUrl: 'http://fake', model: 'fake', apiKey: 'injected'}, fetchImpl: async () => replies.shift(), log: () => {}});
  assert.deepEqual(seen, [['dpr_evidence_search', {project: 'SYN1', query: 'design traffic'}]]);
  assert.deepEqual(out.parts[0].sources, [{doc: 'SYN1 evidence', page: 5, cell: 'narrative'}]);
  assert.equal(out.parts[1].sources, undefined);
});

test('unparseable model text is unsourced', () => {
  assert.equal(toLlmParts('Hans Zimmer composed it.', {})[0].sources, undefined);
});

test('A21: system prompt routes check questions to dpr_findings first', () => {
  assert.match(ASK_SYSTEM_PROMPT(), /call dpr_findings FIRST/);
});

test('A21: finding sources carry docId + bbox + printed page so Ask chips open the evidence viewer', () => {
  const f = {state: 'FAIL', rule_id: 'T2P-01', title: 'VDF match', message: 'differs', lineage_problem: null,
    evidence: [{document: 'Traffic.pdf', revision: 'R0', pdf_page_index: 133, printed_page: '79', label: 'VDF', raw_value: '2.009', unit: null,
      doc_id: '11111111-2222-3333-4444-555555555555', bbox: [0.1, 0.2, 0.3, 0.25]}]};
  const m = mintSources('dpr_findings', {project: 'SYN1'}, {findings: [f]}, 0);
  assert.deepEqual(m.sources.S1, {doc: 'Traffic.pdf (R0)', page: 134, printed: '79', cell: 'T2P-01', docId: '11111111-2222-3333-4444-555555555555', bbox: [0.1, 0.2, 0.3, 0.25]});
  assert.match(m.digest, /VDF=2\.009 \(Traffic\.pdf p\.134\)/);
});
