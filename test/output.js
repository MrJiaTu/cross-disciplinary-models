'use strict';

const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const help = spawnSync(process.execPath, ['bin/cdm.js', '--help'], { cwd: root, encoding: 'utf8' });
assert.strictEqual(help.status, 0);
assert.match(help.stdout, /--check-output/);

function check(file, input, status, expected) {
  const run = spawnSync(process.execPath, ['bin/cdm.js', '--check-output', file],
    { cwd: root, input, encoding: 'utf8' });
  const log = run.stdout + run.stderr;
  assert.strictEqual(run.status, status, log);
  assert.match(log, expected);
}

const report = [
  '基准日：2028-02-28',
  '## 结论直断',
  '先试用，**置信度：0.8**。',
  '## 关键假设',
  '未核实：可以回退。',
  '## 矛盾定位',
  '可靠性与交付速度冲突。',
  '## 多模型透视',
  '- 【工程学·鲁棒性】试一下断网。',
  '- 【系统论 · 系统杠杆点（Meadows）】改流程。',
  '- 【信息论·信噪比】先筛掉重复告警。',
  '## 交叉验证',
  '保留关键告警。',
  '## 行动方案',
  '2028-02-28 开始试用。',
  '## 验证与对账（实践论）',
  '1. 2028-02-29 若断网可用则继续，否则回退。',
  '2. 2028-03-01 若能识别异常则采用，否则修订。',
  '## 本分析可能错在哪',
  '测试集不一定覆盖实际故障。',
].join('\r\n');

check('-', report, 0, /PASS/);
check('-', report.replace('## 结论直断', '## 结论直断（置信度 80%）')
  .replace('**置信度：0.8**', '分批切换'), 0, /PASS/);
check('-', report.replace('## 多模型透视', '## 结构层\n分配分析\n## 多模型透视'), 0, /PASS/);
for (const [from, to, expected] of [
  ['2028-02-28', '2027-02-29', /基准日/],
  ['0.8', '高', /置信度/],
  ['0.8', '110%', /置信度/],
  ['关键假设', '随笔', /关键假设/],
  ['## 行动方案', '## 关键假设', /重复/],
  ['## 关键假设', '## 行动方案', /顺序/],
  ['工程学·鲁棒性', '信息论·鲁棒性', /第 9 行.*信息论.*鲁棒性/],
  ['【工程学·鲁棒性】', '鲁棒性', /多模型透视/],
  ['2028-02-29', '三个月后', /第 17 行.*日期/],
  ['2028-03-01', '2028-02-30', /第 18 行.*日期/],
  ['2028-03-01', '2028-03-01 开始，2028-04-31 复查', /第 18 行.*日期/],
  ['2028-03-01', '2028-02-27', /早于基准日/],
  ['2. 2028-03-01', '注：', /至少.*2/],
]) {
  check('-', report.replace(from, to), 1, expected);
}
check('examples/review-demo.md', undefined, 0, /PASS/);
for (const id of ['01', '02']) {
  check('examples/skill-output-qoder-' + id + '.md', undefined, 1, /对账.*日期/);
}
check('missing-report.md', undefined, 1, /无法读取/);
console.log('PASS — output checks, including both historical Qoder reports');
