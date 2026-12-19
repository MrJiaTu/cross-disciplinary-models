'use strict';
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');

function run(args, input, status = 0) {
  const result = spawnSync(process.execPath, [path.join(__dirname, '../bin/cdm.js'), 'benchmark', ...args],
    { input, encoding: 'utf8', cwd: os.tmpdir() });
  assert.strictEqual(result.status, status, result.stderr);
  if (status) return assert.strictEqual(result.stdout, '');
  return JSON.parse(result.stdout);
}
const base = run(['export', 'baseline']);
assert.match(base.suite, /^cdm-decisions-v1-[a-f0-9]{12}$/);
const checklist = run(['export', 'checklist']);
const lite = run(['export', 'lite']);
assert.deepStrictEqual(base.cases, lite.cases);
assert.deepStrictEqual(base.cases, checklist.cases);
assert.notStrictEqual(base.instruction, checklist.instruction);
assert.match(lite.instruction, /主要矛盾/);
const cases = require('../benchmarks/cases.json');
assert.strictEqual(cases.length, 12);
const ids = new Set(require('../data/models.json').models.map(m => m.id));
assert.strictEqual(new Set(cases.map(q => q.id)).size, 12);
for (const domain of ['career','business','engineering']) {
  assert.strictEqual(cases.filter(q => q.domain === domain).length, 4);
}
for (const q of cases) {
  assert.ok(q.rationale && q.rubric && q.options[q.answer]);
  assert.ok(q.model_ids.length >= 2 && q.model_ids.every(id => ids.has(id)));
  assert.deepStrictEqual(Object.keys(q.options), ['A','B','C','D']);
  const {id, question, options} = q;
  assert.deepStrictEqual(base.cases.find(c => c.id === id), {id, question, options});
  assert.ok(!JSON.stringify(lite).includes(q.rationale));
}

const answers = cases.map(q => ({id:q.id, choice:q.answer, reason:'合成测试，只验证评分程序'}));
const correct = {suite:base.suite, model:'test', variant:'baseline', answers};
function score(fields, status) {
  return run(['score','-'], JSON.stringify({...correct,...fields}), status);
}
const result = score({});
assert.strictEqual(result.correct, 12);
assert.strictEqual(result.by_domain.business.correct, 4);
assert.strictEqual(result.details[0].rubric, cases[0].rubric);
const partial = score({answers:answers.slice(0,3)});
assert.strictEqual(partial.missing.length, 9);
assert.strictEqual(partial.accuracy, 0.25);
const wrong = {...answers[0], choice:answers[0].choice === 'A' ? 'B' : 'A'};
for (const fields of [{suite:'other'}, {model:' '}, {variant:'blank'}, {answers:[]},
  {answers:[wrong,wrong]}, {answers:[{...wrong,id:'unknown'}]}, {answers:[{...wrong,choice:'AB'}]},
  {answers:[{...wrong,reason:' '}]}]) score(fields,1);
run(['export','invalid'],null,1);
const temp = fs.mkdtempSync(path.join(os.tmpdir(),'cdm-bench-'));
try {
  const left = path.join(temp, 'left.json'), right = path.join(temp, 'right.json');
  const save = fields => fs.writeFileSync(right,JSON.stringify({...correct,variant:'lite',...fields}));
  fs.writeFileSync(left,JSON.stringify(correct));
  save({answers:[wrong,...answers.slice(1)].reverse()});
  const diff = run(['compare',left,right]);
  assert.deepStrictEqual(diff.regressions, [wrong.id]);
  assert.deepStrictEqual(run(['compare',right,left]).improvements, [wrong.id]);
  for (const fields of [{answers:[wrong]}, {variant:'baseline'}, {model:'unmatched'}]) {
    save(fields);
    run(['compare',left,right],null,1);
  }
} finally {
  for (const f of fs.readdirSync(temp)) fs.unlinkSync(path.join(temp,f));
  fs.rmdirSync(temp);
}
console.log('PASS — 12 benchmark cases, answer isolation, coverage and paired comparison');
