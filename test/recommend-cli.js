'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
function run(args, input, status = 0) {
  const result = spawnSync(process.execPath, ['bin/cdm.js', '--recommend', ...args],
    { cwd: root, input, encoding: 'utf8' });
  assert.strictEqual(result.status, status, result.stdout + result.stderr);
  return result.stdout;
}

const question = '该辞职做副业，还是换工作？';
const text = run([question]);
assert.strictEqual(run(['-'], question + '\n'), text);
assert.match(text, /【资本论·/);
assert.match(text, /【(营销学|经济学)·/);
assert.match(run(['新项目该怎么想']), /通用/);
run([], '', 1);
run(['-'], '  \n', 1);
run([''], '', 1);
run(['--check'], '', 1);
run([question, '--global'], '', 1);

// Every rendered question must come from the entry at the advertised source line.
const tags = text.match(/【[^】]+·[^】]+】/g);
const refs = [...text.matchAll(/(references\/[\w-]+\.md):(\d+)/g)];
assert.ok(tags.length >= 3 && tags.length <= 6);
assert.strictEqual(refs.length, tags.length);
for (const [i, [, file, line]] of refs.entries()) {
  const lines = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/);
  const name = tags[i].split('·')[1].slice(0, -1);
  assert.ok(lines[line - 1].startsWith('- **' + name), tags[i]);
  const prompt = lines.slice(line - 1, Number(line) + 1).join('\n').match(/分析时的提问：「(.+)」/);
  assert.ok(text.includes(prompt[1]), name);
}

const { modules, total, groups, totalModules } = require('../bin/catalog')();
const entries = new Set();
for (const group of modules.values()) {
  for (const model of group.values()) {
    assert.ok(model.question, model.file + ':' + model.line);
    entries.add(model);
  }
}
assert.strictEqual(entries.size, total);
// The map lists each source entry exactly once, even if its lookup has aliases.
assert.strictEqual(groups.length, totalModules);
const listed = new Set();
for (const group of groups) {
  for (const model of group.models) {
    const match = modules.get(group.name).get(model.name);
    assert.ok(entries.has(match) && !listed.has(match), model.name);
    listed.add(match);
    assert.strictEqual(group.file, match.file);
    assert.strictEqual(model.line, match.line);
    assert.strictEqual(model.question, match.question);
    assert.ok(model.principle, model.name);
    assert.doesNotMatch(model.principle, /^\s*[:：]|（补充）|\*\*|→\s*$|分析时的提问/);
  }
}
assert.strictEqual(listed.size, total);
const marketing = groups.find(g => g.name === '营销学').models;
assert.ok(marketing.some(m => m.name === '定位'));
assert.match(marketing.find(m => m.name === 'STP').principle, /\(Segmentation\)→.*定位\(Positioning\).*再定打法/);
console.log('PASS — recommendation input, source locations and ' + total + ' reference questions');
