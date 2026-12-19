'use strict';

const assert = require('assert').strict;
const loadExtensions = require('../bin/extensions');
const { models: builtins } = require('../data/models.json');
const example = require('../extensions/product-research.json');
const copy = value => JSON.parse(JSON.stringify(value));

const original = copy(example);
const originalBuiltins = copy(builtins);
assert.deepEqual(loadExtensions(builtins, []), []);
const added = loadExtensions(builtins, [example]);
assert.deepEqual(added, example.models.map(model => ({
  ...model, source: { extension: example.namespace },
})));
assert.equal(Object.isFrozen(added), false);
added[0].name = '修改副本';
for (const key of ['applicable_scenarios', 'questions', 'limitations', 'related_models']) {
  added[0][key].push('修改副本');
}
assert.deepEqual(example, original);
assert.deepEqual(builtins, originalBuiltins);

function rejects(change, error) {
  const pack = copy(example);
  change(pack, pack.models[0]);
  assert.throws(() => loadExtensions(builtins, [pack]), error);
}

assert.throws(() => loadExtensions(builtins, {}), /extensions/);
assert.throws(() => loadExtensions(builtins, [null]), /extensions/);
rejects(pack => { delete pack.$schema; }, /\$schema/);
rejects(pack => { pack.$schema = './other.json'; }, /\$schema/);
rejects(pack => { pack.schema_version = '2.0.0'; }, /schema_version/);
rejects(pack => { pack.extra = true; }, /extra/);
for (const namespace of [null, 'A', '1', 'bad.name', 'bad--name', 'bad-', 'bad_name']) {
  rejects(pack => { pack.namespace = namespace; }, /namespace/);
}
for (const models of [null, [], {}, [null]]) {
  rejects(pack => { pack.models = models; }, /models/);
}
rejects((_, model) => { model.source = {}; }, /source/);
rejects((_, model) => { delete model.description; }, /description/);
for (const key of ['name', 'discipline', 'description']) {
  for (const value of [null, ' \t', 1]) {
    rejects((_, model) => { model[key] = value; }, new RegExp(key));
  }
}
for (const key of ['applicable_scenarios', 'questions', 'limitations', 'related_models']) {
  for (const list of [null, 'x', [], [' '], [1], ['a.b', 'a.b']]) {
    rejects((_, model) => { model[key] = list; }, new RegExp(key));
  }
}
for (const id of ['missing', 'other.example', 'product-research.Bad', 'product-research.1st',
  'product-research..bad', 'product-research.bad--name', 'product-research.bad-']) {
  rejects((_, model) => { model.id = id; }, /id/);
}
rejects((pack, model) => { model.id = pack.models[1].id; }, /id.*重复/);
rejects((pack, model) => { model.name = pack.models[1].name; }, /name/);
rejects(pack => { pack.namespace = builtins[0].id.split('.')[0]; }, /namespace.*重复/);
assert.throws(() => loadExtensions(builtins, [example, example]), /namespace.*重复/);

const annotated = builtins.find(m => m.name !== m.source.label);
for (const name of [annotated.name, annotated.source.label, annotated.source.label.normalize('NFKC')]) {
  rejects((_, model) => Object.assign(model, { discipline: annotated.discipline, name }), /name/);
}
for (const target of ['bad', 'product-research.missing', 'economics.missing', example.models[0].id]) {
  rejects((_, model) => { model.related_models = [target]; }, /related_models/);
}

for (const key of ['discipline', 'name']) {
  for (const value of [' UX', 'UX ', '一\n二', '【保留】', '**名称**']) {
    rejects((_, model) => { model[key] = value; }, new RegExp(key));
  }
}
rejects((_, model) => { model.discipline = '设计·研究'; }, /discipline/);
rejects((_, model) => {
  model.discipline = '资本论（结构层：利益与分配）';
  model.name = '商品二重性';
}, /discipline/);
for (const spelling of ['ux','ＵＸ']) {
  rejects((pack, model) => {
    model.discipline = 'UX';
    pack.models[1].discipline = spelling;
  }, /discipline/);
}

// A second pack can reuse a name in another discipline. Its links must work in isolation.
const other = {
  ...example, namespace: 'other',
  models: [{
    ...example.models[0], id: 'other.task', discipline: '其他研究', related_models: [builtins[0].id],
  }],
};
const both = loadExtensions(builtins, [example, other]);
assert.deepEqual(both.map(m => m.id), [...example.models, ...other.models].map(m => m.id));
other.models[0].discipline = example.models[0].discipline;
assert.throws(() => loadExtensions(builtins, [example, other]), /name/);
other.models[0].discipline = '其他研究';
other.models[0].related_models = [example.models[0].id];
for (const pair of [[example, other], [other, example]]) {
  assert.throws(() => loadExtensions(builtins, pair), /related_models.*跨包/);
}
console.log('PASS — extension schema, isolated namespaces, references and input ownership');
