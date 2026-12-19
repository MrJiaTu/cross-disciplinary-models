'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'bin', 'cdm.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cdm-install-'));
const skill = 'cross-disciplinary-models';
const files = ['SKILL.md', ...fs.readdirSync(path.join(root, 'references')).map(f => 'references/' + f)];

function install(tool, home, ...args) {
  execFileSync(process.execPath, [cli, '--tool', tool, ...args], {
    cwd: tmp,
    stdio: 'pipe',
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

function checkFiles(dir, base, rule, global) {
  const folder = path.join(base, skill);
  const pointer = (global ? path.join(dir, folder) : folder).split(path.sep).join('/');
  const text = rule && fs.readFileSync(path.join(dir, rule), 'utf8');
  for (const name of ['models.json', 'models.schema.json']) {
    assert.deepStrictEqual(fs.readFileSync(path.join(dir, folder, 'data', name)),
      fs.readFileSync(path.join(root, 'data', name)));
  }
  for (const file of files) {
    const ref = pointer + '/' + file;
    if (rule) assert.ok(text.includes('`' + ref + '`'), rule + ' missing ' + ref);
    assert.deepStrictEqual(fs.readFileSync(path.resolve(dir, ref)), fs.readFileSync(path.join(root, file)));
  }
}

const projectCases = [
  ['windsurf', '.agents', '.windsurf/rules/' + skill + '.md'],
  ['codex', '.agents', 'AGENTS.md'],
  ['cursor', '.agents', '.cursor/rules/' + skill + '.mdc'],
  ['cline', '.agents', '.clinerules/' + skill + '.md'],
  ['gemini', '.agents', 'GEMINI.md'],
  ['qoder', '.agents', '.qoder/rules/' + skill + '.md'],
  ['copilot', '.agents', '.github/copilot-instructions.md'],
  ['claude', '.claude/skills'],
  ['generic', '.agents'],
];
const globalCases = [
  ['codex', '.codex/agents', '.codex/AGENTS.md'],
  ['cursor', '.agents', '.cursor/rules/' + skill + '.mdc'],
  ['gemini', '.gemini/agents', '.gemini/GEMINI.md'],
  ['qoder', '.agents', '.agents/' + skill + '.md'],
  ['claude', '.claude/skills'],
  ['generic', '.agents'],
];

try {
  const home = path.join(tmp, '测试 home');
  install('windsurf', home, '--dir', home, '--dry-run');
  assert.ok(!fs.existsSync(home), 'dry-run wrote to the target directory');

  for (const [tool, base, rule] of projectCases) {
    const project = path.join(home, 'project ' + tool);
    install(tool, home, '--dir', project);
    checkFiles(project, base, rule, false);
  }

  for (const [tool, base, rule] of globalCases) {
    const user = path.join(home, tool);
    install(tool, user, '--global');
    checkFiles(user, base, rule, true);
  }

  const project = path.join(tmp, 'existing');
  const agents = path.join(project, 'AGENTS.md');
  const before = '# User instructions  \r\nKeep this  \r\n';
  const after = 'Keep this too\r\n';
  fs.mkdirSync(project);
  fs.writeFileSync(agents, before);
  install('codex', home, '--dir', project);
  const first = fs.readFileSync(agents, 'utf8');
  assert.ok(first.startsWith(before));
  assert.ok(!/(^|[^\r])\n/.test(first), 'expected CRLF throughout');
  assert.strictEqual(first.split('<!-- BEGIN ' + skill).length, 2);
  const edited = first.trimEnd() + after;
  fs.writeFileSync(agents, edited.replace('.agents/' + skill + '/SKILL.md', 'SKILL.md'));
  install('codex', home, '--dir', project);
  assert.strictEqual(fs.readFileSync(agents, 'utf8'), edited);
  install('codex', home, '--dir', project);
  assert.strictEqual(fs.readFileSync(agents, 'utf8'), edited);

  const installed = path.join(project, '.agents', skill, 'SKILL.md');
  fs.writeFileSync(installed, 'prior version');
  for (const malformed of [first.slice(0, first.indexOf('<!-- END')), first + first]) {
    fs.writeFileSync(agents, malformed);
    assert.throws(() => install('codex', home, '--dir', project), /托管块标记/);
    assert.strictEqual(fs.readFileSync(agents, 'utf8'), malformed);
    assert.strictEqual(fs.readFileSync(installed, 'utf8'), 'prior version');
  }
  console.log('PASS — 9 project installs, 6 global installs, dry-run and managed block preservation');
} finally {
  if (fs.rmSync) fs.rmSync(tmp, { recursive: true });
  else fs.rmdirSync(tmp, { recursive: true }); // Node 14.0–14.13
}
