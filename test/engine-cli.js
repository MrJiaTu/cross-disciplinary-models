'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const cli = require.resolve('../bin/cdm');
const engine = require('../bin/engine')(require('../data/models.json').models);
function run(args, input, status = 0) {
  const child = spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });
  assert.strictEqual(child.status, status, child.stderr || args.join(' '));
  if (status) return assert.strictEqual(child.stdout, '');
  return JSON.parse(child.stdout);
}

const id = 'economics.opportunity-cost';
const question = '如何给订单服务安排备用数据库？';
assert.deepStrictEqual(run(['--search', '-', '3'], '心流\n'), engine.search('心流', 3));
assert.deepStrictEqual(run(['--search', id]), engine.search(id));
assert.deepStrictEqual(run(['--related', id, '2']), engine.related(id, 2));
assert.deepStrictEqual(run(['--route', question]), engine.route(question));
assert.deepStrictEqual(run(['--route', '-'], question), engine.route(question));
for (const args of [['--route'], ['--route', question, '2'], ['--route', '--check'],
  ['--search', '心流', '0'], ['--search', '心流', '1e1'], ['--search', '  '],
  ['--related', id, '4'], ['--related', 'missing.id'], ['--related', id, '2', '--stats']]) {
  run(args, '', 1);
}
console.log('PASS — CLI search, paths, routing, standard input and argument checks');
