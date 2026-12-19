'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Both model names exist. Swapping their modules must still fail.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cdm-check-'));
try {
  for (const dir of ['bin', 'references', 'prompts']) fs.mkdirSync(path.join(tmp, dir));
  const bin = path.join(__dirname, '..', 'bin');
  for (const f of fs.readdirSync(bin)) fs.copyFileSync(path.join(bin, f), path.join(tmp, 'bin', f));
  fs.writeFileSync(path.join(tmp, 'references/01-test.md'),
    '## 模块1：工程学\n- **鲁棒性**：示例\n## 模块2：系统论\n- **时间延迟**：示例\n');
  for (const f of ['README.md', 'README_EN.md']) {
    fs.writeFileSync(path.join(tmp, f), '| [01](references/01-test.md) | Test | 2 |\n');
  }
  function check(lite, status) {
    fs.writeFileSync(path.join(tmp, 'prompts/cdm-lite.md'), lite);
    const run = spawnSync(process.execPath, ['bin/cdm.js', '--check'], { cwd: tmp, encoding: 'utf8' });
    assert.strictEqual(run.status, status, run.stdout + run.stderr);
    return run.stdout + run.stderr;
  }
  check('- 【工程学】鲁棒性\n- 【系统论】时间延迟', 0);
  assert.match(check('- 【工程学】时间延迟\n- 【系统论】鲁棒性', 1), /工程学.*时间延迟/);
  check('没有名单', 1);
  fs.writeFileSync(path.join(tmp, 'references/01-test.md'), '- **鲁棒性**：缺少模块标题\n');
  assert.match(check('- 【工程学】鲁棒性', 1), /01-test.md.*模块/);
  console.log('PASS — lite catalog membership and empty list');
} finally {
  if (fs.rmSync) fs.rmSync(tmp, { recursive: true });
  else fs.rmdirSync(tmp, { recursive: true });
}
