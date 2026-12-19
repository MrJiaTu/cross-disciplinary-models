'use strict';

const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const pkg = require('../package.json');

function exchange(...messages) {
  const input = messages.map(m => typeof m === 'string' ? m : JSON.stringify(m)).join('\r\n') + '\r\n';
  const child = spawnSync(process.execPath, ['bin/cdm.js', 'mcp'], {
    cwd: path.resolve(__dirname, '..'), input, encoding: 'utf8', timeout: 10000,
  });
  assert.ifError(child.error);
  assert.strictEqual(child.status, 0, child.stderr);
  assert.strictEqual(child.stderr, '');
  assert.ok(child.stdout.endsWith('\n'));
  return child.stdout.slice(0, -1).split('\n').map(line => JSON.parse(line));
}

const request = (id, method, params) => ({ jsonrpc: '2.0', id, method, params });
const initialize = (protocolVersion = '2025-06-18') => request(0, 'initialize', {
  protocolVersion, capabilities: {}, clientInfo: { name: 'cdm-test', version: '1.0' },
});
const ready = request(undefined, 'notifications/initialized');

// Negotiation echoes a supported version and offers the latest one to newer clients.
for (const version of ['2024-11-05', '2025-03-26', '2025-06-18', '2099-01-01']) {
  const replies = exchange(initialize(version), ready, request('ok', 'ping'));
  assert.strictEqual(replies.length, 2);
  const [init, ping] = replies;
  assert.strictEqual(init.jsonrpc, '2.0');
  assert.strictEqual(init.id, 0);
  assert.strictEqual(init.result.protocolVersion, version === '2099-01-01' ? '2025-06-18' : version);
  assert.deepStrictEqual(init.result.serverInfo, { name: pkg.name, version: pkg.version });
  assert.ok(init.result.capabilities.tools);
  assert.deepStrictEqual(ping, { jsonrpc: '2.0', id: 'ok', result: {} });
}

// A bad frame must not terminate the process or contaminate the next reply.
const recovery = exchange(
  '{', null, { jsonrpc: '1.0', id: 1, method: 'ping' }, request(false, 'ping'),
  request(2, 'tools/list'), request(3, 'initialize', { protocolVersion: 42 }),
  initialize(), ready, request(undefined, 'notifications/cancelled', { requestId: 3 }),
  request(4, 'unknown'), request(5, 'tools/list', []), [request(6, 'ping')],
  request(7, 'tools/list', { cursor: 1 }), request(8, 'tools/list', { _meta: 'bad' }),
  request(9, 'ping', { _meta: { progressToken: 'ok' } })
);
assert.deepStrictEqual(recovery.map(r => [r.id, r.error && r.error.code]), [
  [null, -32700], [null, -32600], [null, -32600], [null, -32600],
  [2, -32002], [3, -32602], [0, undefined], [4, -32601], [5, -32602], [null, -32600],
  [7, -32602], [8, -32602], [9, undefined],
]);
assert.deepStrictEqual(recovery[recovery.length - 1].result, {});

// Only the March 2025 protocol accepts batches. Notifications get no reply.
const batch = exchange(initialize('2025-03-26'), ready, [], [ready],
  [request('a', 'ping'), request(undefined, 'ping'), request('b', 'unknown')]);
assert.strictEqual(batch.length, 3);
assert.strictEqual(batch[1].error.code, -32600);
assert.deepStrictEqual(batch[2].map(r => r.id), ['a', 'b']);
assert.deepStrictEqual(batch[2][0].result, {});
assert.strictEqual(batch[2][1].error.code, -32601);

const call = (id, name, args) => request(id, 'tools/call', { name, arguments: args });
const id = 'finance.liquidity';
const responses = exchange(initialize(), ready, request(1, 'tools/list'),
  call(2, 'cdm_get_model', { id }),
  call(3, 'cdm_search', { query: '心流', limit: 2 }),
  call(4, 'cdm_related', { id, depth: 2 }),
  call(5, 'cdm_recommend', { question: '要不要\n换工作？' }),
  call(6, 'cdm_related', { id }),
  call(7, 'cdm_search', { query: '成本' }),
  call(8, 'cdm_search', { query: 'nomatchxyz', limit: 50 })
);
assert.deepStrictEqual(responses.map(r => r.id), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
const tools = responses[1].result.tools;
assert.deepStrictEqual(tools.map(t => t.name).sort(), ['cdm_get_model', 'cdm_recommend', 'cdm_related', 'cdm_search']);
for (const tool of tools) {
  assert.strictEqual(tool.annotations.readOnlyHint, true);
  assert.strictEqual(tool.annotations.openWorldHint, false);
  assert.strictEqual(tool.inputSchema.type, 'object');
  assert.strictEqual(tool.inputSchema.additionalProperties, false);
  const field = { cdm_get_model: 'id', cdm_search: 'query', cdm_related: 'id', cdm_recommend: 'question' }[tool.name];
  assert.deepStrictEqual(tool.inputSchema.required, [field]);
  assert.strictEqual(tool.inputSchema.properties[field].type, 'string');
}

function readTool({ result }, isError = false) {
  assert.strictEqual(!!result.isError, isError);
  assert.strictEqual(result.content.length, 1);
  assert.strictEqual(result.content[0].type, 'text');
  return JSON.parse(result.content[0].text);
}
const record = require('../data/models.json').models.find(m => m.id === id);
assert.deepStrictEqual(readTool(responses[2]), record);
assert.deepStrictEqual(readTool(responses[3]).map(m => m.name), ['心流', '心流']);
const paths = readTool(responses[4]);
assert.ok(paths.some(p => p.depth === 2));
for (const { model, depth, path } of paths) {
  assert.ok(depth <= 2 && path.length === depth + 1);
  assert.strictEqual(path[0], id);
  assert.strictEqual(path[depth], model.id);
}
const result = readTool(responses[5]);
assert.ok(result.topics.includes('职业选择'));
assert.ok(result.models.some(m => m.model.id === 'economics.opportunity-cost' && m.reasons.length));
assert.deepStrictEqual(readTool(responses[6]).map(p => p.model.id), record.related_models);
assert.strictEqual(readTool(responses[7]).length, 10);
assert.deepStrictEqual(readTool(responses[8]), []);

// Malformed calls are protocol errors. An absent model is a tool-level error.
const invalid = [
  ['cdm_write', { id }], ['constructor', {}], ['cdm_get_model'], ['cdm_get_model', null],
  ['cdm_get_model', { id: 'bad id' }], ['cdm_get_model', { id, extra: true }],
  ['cdm_search', []], ['cdm_search', { query: ' \n' }], ['cdm_search', { query: 3 }],
  ['cdm_search', { query: '成本', limit: 0 }], ['cdm_search', { query: '成本', limit: 51 }],
  ['cdm_search', { query: '成本', limit: '1' }], ['cdm_related', { id, depth: 0 }],
  ['cdm_related', { id, depth: 4 }], ['cdm_related', { id, depth: 1.5 }],
  ['cdm_recommend', {}], ['cdm_recommend', { question: null }],
];
const failures = exchange(initialize(), ready, ...invalid.map(([name, args], i) => call(i + 1, name, args)),
  call('missing', 'cdm_get_model', { id: 'unknown.id' }),
  call('related', 'cdm_related', { id: 'unknown.id' }), request('alive', 'ping')).slice(1);
for (const [i, response] of failures.slice(0, invalid.length).entries()) {
  assert.strictEqual(response.id, i + 1);
  assert.strictEqual(response.error.code, -32602, JSON.stringify(invalid[i]));
}
assert.strictEqual(failures.length, invalid.length + 3);
assert.ok(readTool(failures[invalid.length], true).error);
assert.ok(readTool(failures[invalid.length + 1], true).error);
assert.deepStrictEqual(failures[invalid.length + 2].result, {});
console.log('PASS — MCP negotiation, read-only tool calls, input validation and error recovery');
