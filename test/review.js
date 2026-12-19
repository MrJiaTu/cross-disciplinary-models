'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'bin', 'cdm.js');
const demo = path.join(root, 'examples', 'review-demo.md');
const report = fs.readFileSync(demo, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cdm-review-'));
const cwd = path.join(tmp, 'project');
const home = path.join(tmp, '个人记录');
const env = { ...process.env, HOME: tmp, USERPROFILE: tmp, CDM_HOME: home };

// Each operation starts a new process so assertions also cover persistence.
function review(args, input, reject = false) {
  const run = spawnSync(process.execPath, [cli, 'review', ...args], { cwd, env, input, encoding: 'utf8' });
  if (run.error) throw run.error;
  const message = args.join(' ') + '\n' + run.stdout + run.stderr;
  assert.strictEqual(run.signal, null, message);
  if (reject) assert.notStrictEqual(run.status, 0, message);
  else assert.strictEqual(run.status, 0, message);
  return run.stdout;
}

try {
  fs.mkdirSync(cwd);
  review(['add', path.relative(cwd, demo)]);
  const first = '扣除候选步骤';
  const second = '若原型总耗时';
  const all = review(['list']);
  assert.ok(all.includes(first) && all.includes(second), all);
  assert.ok(all.includes('先不重写'), all);
  assert.doesNotMatch(review(['stats']), /NaN|Infinity/);
  assert.ok(!review(['due', '2026-12-20']).includes(first));
  const today = review(['due', '2026-12-21']);
  assert.ok(today.includes(first) && !today.includes(second), today);
  const later = review(['due', '2026-12-22']);
  assert.ok(later.includes(first) && later.includes(second), later);

  review(['add', '-'], report);
  assert.strictEqual(review(['list']), all, 'duplicate import added records');
  const next = report.replace(/2026-12-/g, '2027-01-').replace('先不重写', '第二轮仍不重写');
  review(['add', '-'], next.replace('工程学·分解与模块化', '信息论·分解与模块化'), true);
  review(['due', '2027-02-29'], undefined, true);
  for (const args of [
    ['1', 'hit', '   '], ['1', 'miss'], ['1', 'unknown', '结果'],
    ['1x', 'hit', '结果'], ['0', 'miss', '结果'], ['3', 'void', '结果'],
  ]) {
    review(['record', ...args], undefined, true);
  }
  assert.strictEqual(review(['list']), all, 'invalid input changed the ledger');

  review(['record', '1', 'hit', '-'], '剩余耗时两秒\n');
  const pending = review(['due', '2026-12-22']);
  assert.ok(!pending.includes(first) && pending.includes(second), pending);
  assert.match(review(['stats']), /100(?:\.0+)?\s*[%％]/);
  review(['record', '2', 'miss', '输出有差异']);
  const closed = review(['list']);
  assert.ok(closed.includes('剩余耗时两秒') && closed.includes('输出有差异'), closed);
  review(['record', '1', 'miss', '覆盖既有结果'], undefined, true);
  review(['add', '-'], report);
  assert.strictEqual(review(['list']), closed, 'closed records must survive reimport');

  // Two new items leave one void and one pending alongside one hit and one miss.
  review(['add', '-'], next);
  review(['record', '3', 'void', '样本已更换']);
  const remaining = review(['due', '2027-01-22']);
  assert.ok(!remaining.includes(first) && remaining.includes(second), remaining);
  assert.match(review(['stats']), /50(?:\.0+)?\s*[%％]/);
  assert.ok(review(['list']).includes('样本已更换'));
  const ledger = path.join(home, 'reviews.json');
  if (process.platform !== 'win32') assert.strictEqual(fs.statSync(ledger).mode & 0o077, 0);
  const saved = fs.readFileSync(ledger, 'utf8');
  assert.ok(!saved.includes('【工程学·分解与模块化】'), 'should only store the decision and checkpoints');
  const lock = ledger + '.tmp';
  fs.writeFileSync(lock, 'busy');
  review(['record', '4', 'hit', '另一写入正在进行'], undefined, true);
  assert.strictEqual(fs.readFileSync(lock, 'utf8'), 'busy');
  assert.strictEqual(fs.readFileSync(ledger, 'utf8'), saved);
  fs.unlinkSync(lock);
  for (const bad of ['incomplete', '{"version":1,"items":[{}]}']) {
    fs.writeFileSync(ledger, bad);
    review(['add', '-'], report, true);
    assert.strictEqual(fs.readFileSync(ledger, 'utf8'), bad);
    assert.ok(!fs.existsSync(lock));
  }
  env.CDM_HOME = path.join(tmp, '另一用户');
  assert.ok(!review(['list']).includes(first), 'a separate CDM_HOME can read the first ledger');
  assert.deepStrictEqual(fs.readdirSync(cwd), [], 'personal records leaked into the project');
  console.log('PASS — offline review import, due dates, recording, stats and storage isolation');
} finally {
  if (fs.rmSync) fs.rmSync(tmp, { recursive: true });
  else fs.rmdirSync(tmp, { recursive: true }); // Node 14.0–14.13
}
