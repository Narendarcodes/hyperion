// node --test tests/llm-ask.test.mjs  (synthetic data; fake chat endpoint; no model, no NHAI data)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {askLlm, llmConfig, scopedArgs, toLlmParts} from '../server/llm-ask.mjs';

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
