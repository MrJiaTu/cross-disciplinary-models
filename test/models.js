'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function run(args, status = 0) {
  const result = spawnSync(process.execPath, [path.resolve(__dirname, '../bin/cdm.js'), ...args],
    { cwd: __dirname, encoding: 'utf8' });
  assert.strictEqual(result.status, status, result.stderr);
  if (status) assert.strictEqual(result.stdout, '');
  return result.stdout;
}

const data = JSON.parse(run(['--models']));
assert.deepStrictEqual(data, require('../data/models.json'));
assert.strictEqual(data.schema_version, '1.0.0');
assert.strictEqual(data.library_version, require('../package.json').version);
const models = data.models;
assert.strictEqual(models.length, 189);
const ids = new Set(models.map(m => m.id));
assert.strictEqual(ids.size, models.length);
assert.strictEqual(new Set(models.map(m => m.discipline)).size, 27);
assert.strictEqual(new Set(models.map(m => m.name)).size, 186);
assert.strictEqual(models.filter(m => m.name === '心流').length, 3);
assert.strictEqual(models.filter(m => m.name === '峰终定律').length, 2);

const sources = new Set();
for (const model of models) {
  const { file, line } = model.source;
  const ref = file + ':' + line;
  assert.ok(!sources.has(ref), ref);
  sources.add(ref);
  const lines = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').split(/\r?\n/);
  assert.ok(lines[line - 1].startsWith('- **' + model.name), ref);
  assert.ok(lines[line - 1].includes(model.description), ref);
  assert.ok(lines[line - 1].startsWith('- **' + model.source.label + '**'), ref);
  const body = lines[line - 1] + (/^\s+→/.test(lines[line]) ? lines[line] : '');
  assert.ok(body.includes('分析时的提问：「' + model.questions[0] + '」'), ref);
  for (const field of ['questions', 'applicable_scenarios', 'limitations', 'related_models']) {
    assert.ok(model[field].length > 0 && model[field].every(s => s.trim()), model.id + '.' + field);
  }
  for (const id of model.related_models) assert.ok(ids.has(id) && id !== model.id, model.id + ' -> ' + id);
}

const opportunity = JSON.parse(run(['--model', 'economics.opportunity-cost']));
assert.deepStrictEqual(opportunity, models.find(m => m.id === 'economics.opportunity-cost'));
assert.strictEqual(opportunity.name, '机会成本');
assert.ok(opportunity.related_models.includes('economics.sunk-cost'));
assert.match(run(['--recommend', '要不要换工作']), /economics\.opportunity-cost/);
for (const args of [['--model'], ['--model', 'unknown.id'], ['--models', '--tool', 'codex']]) run(args, 1);

const { buildModels } = require('../bin/models');
const readCatalog = require('../bin/catalog');
const metadata = models.map(m => ({
  id: m.id, label: m.discipline + '·' + m.name,
  applicable_scenarios: m.applicable_scenarios, limitations: m.limitations,
  related: m.related_models.map(id => {
    const other = models.find(x => x.id === id);
    return other.discipline + '·' + other.name;
  }),
}));
const catalog = readCatalog();
assert.deepStrictEqual(buildModels(catalog.groups, metadata.slice().reverse()), data);
const [first, ...rest] = catalog.groups;
assert.throws(() => buildModels([{ ...first, file: '../missing.md' }, ...rest], metadata), /来源/);
const badLine = [{ ...first.models[0], line: 0 }, ...first.models.slice(1)];
assert.throws(() => buildModels([{ ...first, models: badLine }, ...rest], metadata), /来源/);
assert.throws(() => buildModels(catalog.groups, metadata.slice(1)), /缺少/);
for (const [patch, error] of [
  [{ id: metadata[1].id }, /重复/],
  [{ id: 'bad id' }, /ID/],
  [{ label: metadata[1].label }, /重复/],
  [{ related: [metadata[0].label] }, /自身/],
  [{ related: ['不存在·不存在'] }, /关联/],
  [{ limitations: ['   '] }, /limitations/],
  [{ applicable_scenarios: ['重复', '重复'] }, /applicable_scenarios/],
]) {
  const rows = [{ ...metadata[0], ...patch }, ...metadata.slice(1)];
  assert.throws(() => buildModels(catalog.groups, rows), error);
}
console.log('PASS — 189 stable IDs, source fidelity, model lookup and invalid metadata');
