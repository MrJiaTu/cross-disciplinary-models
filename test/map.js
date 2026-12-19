'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cdm-map-'));

function run(args, status = 0, dir = root) {
  const result = spawnSync(process.execPath, [path.join(dir, 'bin/cdm.js'), '--map', ...args],
    { cwd: tmp, encoding: 'utf8' });
  assert.strictEqual(result.status, status, result.stdout + result.stderr);
}

function readMap(file) {
  const html = fs.readFileSync(path.join(tmp, file), 'utf8');
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=|<link\b[^>]*\bstylesheet\b|@import\s/i);
  const tag = html.match(/<script\b(?=[^>]*\bid=["']catalog["'])(?=[^>]*\btype=["']application\/json["'])[^>]*>([\s\S]*?)<\/script\s*>/i);
  assert.ok(tag, 'missing embedded model catalog');
  assert.match(html.replace(tag[0], ''), /<script\b[^>]*>\s*[^<\s]/i, 'missing inline script for interactions');
  return JSON.parse(tag[1]);
}

try {
  const file = '模型 图谱.html';
  run([file]);
  const catalog = readMap(file);
  assert.strictEqual(catalog.length, 27);
  assert.strictEqual(new Set(catalog.map(group => group.name)).size, 27);
  const sources = new Set();
  for (const { name, file, models } of catalog) {
    assert.ok(models.length, name);
    const lines = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/);
    for (const model of models) {
      const ref = file + ':' + model.line;
      assert.ok(!sources.has(ref), 'duplicate entry ' + ref);
      sources.add(ref);
      assert.ok(lines[model.line - 1].startsWith('- **' + model.name), ref);
      assert.ok(model.principle && lines[model.line - 1].includes(model.principle), ref);
      const entry = lines.slice(model.line - 1, model.line + 1).join('\n');
      assert.ok(model.question && entry.includes('分析时的提问：「' + model.question + '」'), ref);
    }
  }
  assert.strictEqual(sources.size, 189);
  const entries = catalog.flatMap(group => group.models);
  const ids = new Set(entries.map(m => m.id));
  assert.strictEqual(ids.size, 189);
  for (const model of entries) {
    assert.ok(model.limitations.length && model.applicable_scenarios.length);
    assert.ok(model.related_models.length && model.related_models.every(id => ids.has(id)));
  }
  const accounting = catalog.find(group => group.name === '会计学');
  assert.strictEqual(accounting.file, 'references/02-society-economy-business.md');
  const cash = accounting.models.find(model => model.name === '现金流为王');
  assert.strictEqual(cash.principle, '利润是观点，现金流是事实；企业死于现金流断裂而非账面亏损');
  assert.strictEqual(cash.question, '经营性现金流是否为正且与利润匹配？按当前烧钱速度还能撑几个月？');
  const capital = catalog.find(group => group.name === '资本论');
  assert.ok(capital.models.some(model => model.name === '商品二重性'));

  for (const args of [[], ['--check'], ['out.html', '--global'], ['out.md']]) run(args, 1);
  assert.deepStrictEqual(fs.readdirSync(tmp), [file]);
  const existing = path.join(tmp, file);
  fs.writeFileSync(existing, 'original contents');
  run([file], 1);
  assert.strictEqual(fs.readFileSync(existing, 'utf8'), 'original contents');

  // A literal closing tag must round-trip as data without ending the JSON script.
  fs.mkdirSync(path.join(tmp, 'bin'));
  for (const name of fs.readdirSync(path.join(root, 'bin'))) {
    fs.copyFileSync(path.join(root, 'bin', name), path.join(tmp, 'bin', name));
  }
  fs.mkdirSync(path.join(tmp, 'references'));
  const sample = '示例</script><p>示例</p>';
  fs.writeFileSync(path.join(tmp, 'references/01-demo.md'),
    '## 模块1：工程学\n- **鲁棒性**：' + sample + ' → 分析时的提问：「怎样验证？」\n');
  run(['sample.html'], 0, tmp);
  assert.strictEqual(readMap('sample.html')[0].models[0].principle, sample);
  console.log('PASS — offline map, 189 source entries, safe embedding and file preservation');
} finally {
  if (fs.rmSync) fs.rmSync(tmp, { recursive: true });
  else fs.rmdirSync(tmp, { recursive: true });
}
