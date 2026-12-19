'use strict';

const assert = require('assert').strict;
const fs = require('fs');
const { spawnSync } = require('child_process');
const { createLibrary } = require('..');
const pkg = require('../package.json');
const records = require('../data/models.json');
const file = require.resolve('../extensions/product-research.json');
const pack = JSON.parse(fs.readFileSync(file, 'utf8'));
const library = createLibrary();
const extra = createLibrary({ extensions: [pack] });
const id = 'product-research.usability-testing';
const question = '如何通过可用性测试找出新用户在注册流程中卡住的步骤？';

assert.equal(library.version, pkg.version);
assert.equal(library.models.length, 189);
assert.equal(extra.models.length, 192);
assert.equal(library.get(id), undefined);
assert.equal(library.get('unknown.id'), undefined);
assert.equal(extra.get(id).source.extension, 'product-research');
assert.deepEqual(library.get(records.models[0].id), records.models[0]);
assert.notEqual(library.models[0], records.models[0]);
assert.ok(!Object.isFrozen(records.models[0]));
assert.throws(() => library.models.pop(), TypeError);
assert.throws(() => { extra.get(id).source.extension = 'changed'; }, TypeError);
assert.throws(() => { library.models[0].questions[0] = ''; }, TypeError);
assert.throws(() => { extra.search(id)[0].name = 'changed'; }, TypeError);
assert.throws(() => createLibrary({ extensions: [pack, pack] }), /namespace/);
assert.throws(() => createLibrary({ extensions: 'file' }), /extensions/);
assert.throws(() => createLibrary({ extension: pack }), /extension/);
pack.models[1].questions[0] = 'changed input';
assert.notEqual(extra.get(id).questions[0], 'changed input');
assert.equal(extra.route(question).models[0].model.id, id);
assert.equal(extra.route('怎样判断简化注册流程能否提高新用户激活率？').models[0].model.id,
  'product-research.ab-testing');
assert.ok(extra.related(id).some(({ model }) => model.source.file));
assert.ok(extra.related(id).some(({ model }) => model.source.extension));

const report = fs.readFileSync(require.resolve('../examples/review-demo.md'), 'utf8');
const custom = report.replace('【系统论·系统边界】', '【产品研究·可用性测试】');
assert.deepEqual(library.checkReport(report).problems, []);
assert.ok(library.checkReport(report).checkpoints.length >= 2);
assert.ok(library.checkReport(custom).problems.length);
assert.deepEqual(extra.checkReport(custom).problems, []);
assert.ok(library.checkReport(custom).problems.length);
assert.throws(() => library.checkReport(null), TypeError);

function cli(args, input = '', status = 0) {
  const result = spawnSync(process.execPath, [require.resolve('../bin/cdm'), ...args],
    { input, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, status, args.join(' ') + result.stderr);
  if (status) assert.equal(result.stdout, '');
  return result.stdout;
}
const option = ['--extension', file];
assert.deepEqual(JSON.parse(cli([...option, '--model', id])), extra.get(id));
assert.deepEqual(JSON.parse(cli([...option, '--search', '可用性测试'])), extra.search('可用性测试'));
assert.deepEqual(JSON.parse(cli([...option, '--route', question])), extra.route(question));
assert.deepEqual(JSON.parse(cli([...option, '--related', id])), extra.related(id));
assert.match(cli([...option, '--recommend', question]), /产品研究·可用性测试】.*product-research/);
assert.match(cli([...option, '--check-output', '-'], custom), /PASS/);
cli(['--check-output', '-'], custom, 1);
cli(['--model', id], '', 1);
cli([...option, '--models'], '', 1);
cli([...option, ...option, 'mcp'], '', 1);
cli(['--extension', require.resolve('../package.json'), '--search', id], '', 1);
cli(['--extension'], '', 1);
console.log('PASS — SDK isolation, report validation and CLI extension parity');
