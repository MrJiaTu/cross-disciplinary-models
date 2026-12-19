#!/usr/bin/env node
/*
 * cdm — installer for the cross-disciplinary-models agent skill.
 * Zero dependencies. Works from a clone or via `npx github:MrJiaTu/cross-disciplinary-models`.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const readCatalog = require('./catalog');

const PKG_ROOT = path.resolve(__dirname, '..');
const SKILL_NAME = 'cross-disciplinary-models';
const MARK_BEGIN = '<!-- BEGIN cross-disciplinary-models (managed block, do not edit inside) -->';
const MARK_END = '<!-- END cross-disciplinary-models -->';

const PAYLOAD = [
  'SKILL.md', 'AGENTS.md', 'prompts', 'references', 'data/models.json', 'data/models.schema.json',
];

// ruleBody: the thin pointer written into vendor rule files.
const ruleBody = (base, global) => [
  '# 跨学科方法通论 (cross-disciplinary-models)',
  '',
  '当用户要求「深度分析 / 多角度分析 / 系统分析 / 用思维模型分析」，或面临要不要做、怎么选、',
  '值不值得的决策（职业、副业、投资、感情、消费、健康、技术方案），或需要拆解复杂局面、',
  '找主要矛盾、排优先级、复盘一段经验时，启用本技能。',
  '',
  '不要启用：单点事实查询、纯执行类任务（写代码、改格式、翻译）、只需一个学科答案的问题。',
  '',
  '执行方式（渐进式披露，禁止一次全读）。以下路径' + (global ? '为绝对路径。' : '相对于项目根目录。'),
  '',
  '1. 读取 `' + base + '/SKILL.md`，严格按其五步工作流与输出模板执行。',
  '2. 每次分析必加载 `' + base + '/references/00-three-methodologies.md`（资本论 / 矛盾论 / 实践论操作流程）。',
  '3. 按第三步的学科路由，只读 `' + base + '/references/01-hard-sciences.md`、',
  '   `' + base + '/references/02-society-economy-business.md`、`' + base + '/references/03-philosophy-and-praxis.md`',
  '   中命中的模块。',
  '',
  '红线：结论先行且带置信度；每个模型产出独立增量；财富类判断用净资产口径；预言写成条件句并',
  '给对账时间；只引用参考文件中真实存在的模型名，库里没有就直说，不编造模型名与统计数字。',
].join('\n');

const TOOLS = {
  claude: {
    label: 'Claude Code / Claude Skills',
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.claude', 'skills') : path.join(dir, '.claude', 'skills')),
    needsRuleFile: false,
    globalSupported: true,
  },
  codex: {
    label: 'OpenAI Codex CLI',
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.codex', 'agents') : path.join(dir, '.agents')),
    needsRuleFile: false,
    blockInto: (global, dir) => (global ? path.join(os.homedir(), '.codex', 'AGENTS.md') : path.join(dir, 'AGENTS.md')),
    globalSupported: true,
  },
  cursor: {
    label: 'Cursor',
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.agents') : path.join(dir, '.agents')),
    needsRuleFile: true,
    ruleFile: (global, dir) => (global ? path.join(os.homedir(), '.cursor', 'rules', SKILL_NAME + '.mdc') : path.join(dir, '.cursor', 'rules', SKILL_NAME + '.mdc')),
    frontmatter: '---\ndescription: 跨学科思维模型深度分析工作流（结论直断 + 主要矛盾 + 可证伪对账）\nglobs: "**/*"\nalwaysApply: false\n---\n\n',
    globalSupported: true,
  },
  windsurf: {
    label: 'Windsurf',
    payloadBase: (global, dir) => path.join(dir, '.agents'),
    needsRuleFile: true,
    ruleFile: (global, dir) => path.join(dir, '.windsurf', 'rules', SKILL_NAME + '.md'),
    frontmatter: '---\ntrigger: model_decision\ndescription: 用户要求深度/多角度/系统分析、决策排序、复盘经验时启用\n---\n\n',
    globalSupported: false,
  },
  cline: {
    label: 'Cline / Roo Code',
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.agents') : path.join(dir, '.agents')),
    needsRuleFile: true,
    ruleFile: (global, dir) => path.join(dir, '.clinerules', SKILL_NAME + '.md'),
    frontmatter: '',
    globalSupported: false,
  },
  gemini: {
    label: 'Gemini CLI',
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.gemini', 'agents') : path.join(dir, '.agents')),
    needsRuleFile: false,
    blockInto: (global, dir) => (global ? path.join(os.homedir(), '.gemini', 'GEMINI.md') : path.join(dir, 'GEMINI.md')),
    globalSupported: true,
  },
  qoder: {
    label: 'Qoder',
    // payload goes to .agents/ so .qoder/rules/ only holds the rule file itself
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.agents') : path.join(dir, '.agents')),
    needsRuleFile: true,
    ruleFile: (global, dir) => (global ? path.join(os.homedir(), '.agents', SKILL_NAME + '.md') : path.join(dir, '.qoder', 'rules', SKILL_NAME + '.md')),
    frontmatter: '---\ndescription: 跨学科思维模型深度分析工作流\n---\n\n',
    globalSupported: true,
  },
  copilot: {
    label: 'GitHub Copilot coding agent',
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.agents') : path.join(dir, '.agents')),
    needsRuleFile: false,
    blockInto: (global, dir) => path.join(dir, '.github', 'copilot-instructions.md'),
    globalSupported: false,
  },
  generic: {
    label: '其他 / 自定义 agent（仅放置文件，自行接入）',
    payloadBase: (global, dir) => (global ? path.join(os.homedir(), '.agents') : path.join(dir, '.agents')),
    needsRuleFile: false,
    globalSupported: true,
  },
};

function parseArgs(argv) {
  const out = { tool: null, output: null, global: false, dir: process.cwd(), print: false, stats: false, check: false, list: false, dry: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tool' || a === '-t') out.tool = argv[++i];
    else if (a === '--all') out.tool = 'all';
    else if (a === '--global' || a === '-g') out.global = true;
    else if (a === '--dir' || a === '-d') out.dir = path.resolve(argv[++i]);
    else if (a === '--print' || a === '-p') out.print = true;
    else if (a === '--stats') out.stats = true;
    else if (a === '--check') out.check = true;
    else if (a === '--map') {
      out.map = argv[++i];
      if (!out.map || out.map.startsWith('-') || !/\.html$/i.test(out.map) || argv.length !== 2) {
        fail('请单独使用 --map <新文件.html>');
      }
    } else if (a === '--check-output') {
      out.output = argv[++i];
      if (!out.output || out.output.startsWith('--') || argv.length !== 2) {
        fail('请单独使用 --check-output <文件路径> 或 --check-output -');
      }
    } else if (a === '--list' || a === '-l') out.list = true;
    else if (a === '--dry-run') out.dry = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (!a.startsWith('-') && !out.tool) out.tool = a;
    else fail('未知参数：' + a);
  }
  return out;
}

function usage(log) {
  log('用法：cdm --tool <' + Object.keys(TOOLS).join('|') + '> [--global] [--dir <path>] [--dry-run]');
  log('     cdm --all          为当前目录已检测到的所有宿主安装');
  log('     cdm --print        输出自包含精简提示词（粘贴进 ChatGPT / 豆包 / DeepSeek 等）');
  log('     cdm --recommend "问题"  显示推荐理由、提问与出处（- 表示标准输入）');
  log('     cdm --route "问题"  输出推荐模型与理由（JSON）');
  log('     cdm --search "查询" [数量]  搜索模型，默认 10 条，最多 50 条（JSON）');
  log('     cdm --related <ID> [深度]   查询有向关联路径，默认 1 层，最多 3 层（JSON）');
  log('     cdm --map <新文件.html>  导出交互式离线模型图谱');
  log('     cdm --stats        统计各参考文件的模块数与模型条目数');
  log('     cdm --models       输出整个结构化模型库（JSON）');
  log('     cdm --model <ID>   按稳定 ID 输出单条模型（JSON）');
  log('     cdm --check        校验结构化模型库、精简版名单、README 计数及相对链接');
  log('     cdm --check-output <文件路径或 ->  校验中文分析报告格式（- 表示标准输入）');
  log('     cdm --extension <扩展包.json> <命令>  可叠加，用于查询、推荐、报告检查、复盘和 MCP');
  log('     cdm mcp            启动本地只读 MCP 服务（stdio）');
  log('     cdm benchmark      导出基准题、评分或比较两份作答');
  log('     cdm review         复盘报告：add / due / list / record / stats（运行 cdm review 查看用法）');
  log('     cdm --list         列出支持的宿主');
}

function fail(msg) {
  console.error('cdm: ' + msg);
  usage(console.error);
  process.exit(1);
}

function ensureDir(d, dry) {
  if (dry) return;
  fs.mkdirSync(d, { recursive: true });
}

function copyTree(src, dest, dry) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    ensureDir(dest, dry);
    for (const name of fs.readdirSync(src)) copyTree(path.join(src, name), path.join(dest, name), dry);
  } else {
    if (dry) return;
    ensureDir(path.dirname(dest), dry);
    fs.copyFileSync(src, dest);
  }
}

function writeFile(file, content, dry) {
  ensureDir(path.dirname(file), dry);
  if (dry) return;
  fs.writeFileSync(file, content, 'utf8');
}

function withManagedBlock(file, body) {
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const eol = cur.includes('\r\n') ? '\r\n' : '\n';
  const block = [MARK_BEGIN, body.replace(/\n/g, eol), MARK_END].join(eol);
  const b = cur.indexOf(MARK_BEGIN);
  const e = cur.indexOf(MARK_END);
  if (b === -1 && e === -1) {
    const prefix = cur || '# ' + path.basename(file);
    return prefix + (prefix.endsWith('\n') ? eol : eol + eol) + block + eol;
  }
  if (b === -1 || e < b || b !== cur.lastIndexOf(MARK_BEGIN) || e !== cur.lastIndexOf(MARK_END)) {
    fail(rel(file) + ' 的托管块标记不完整或重复，请修复后再安装');
  }
  return cur.slice(0, b) + block + cur.slice(e + MARK_END.length);
}

function detectTools(dir) {
  const hits = [];
  const probe = (name, rel) => {
    if (fs.existsSync(path.join(dir, rel))) hits.push(name);
  };
  probe('cursor', '.cursor');
  probe('windsurf', '.windsurf');
  probe('cline', '.clinerules');
  probe('qoder', '.qoder');
  probe('copilot', '.github');
  probe('claude', '.claude');
  probe('gemini', 'GEMINI.md');
  if (fs.existsSync(path.join(dir, 'AGENTS.md'))) hits.push('codex');
  return Array.from(new Set(hits));
}

function install(tool, opts) {
  const spec = TOOLS[tool];
  if (!spec) fail('不支持的宿主：' + tool + '（可选：' + Object.keys(TOOLS).join(', ') + '）');
  if (opts.global && !spec.globalSupported) fail(spec.label + ' 只支持项目级安装，去掉 --global');

  const payloadDest = path.join(spec.payloadBase(opts.global, opts.dir), SKILL_NAME);
  // Project rules must still work after the project is moved or installed via --dir.
  const base = opts.global ? payloadDest : path.relative(opts.dir, payloadDest);
  const body = ruleBody(base.split(path.sep).join('/'), opts.global);
  const target = spec.blockInto && spec.blockInto(opts.global, opts.dir);
  const updated = target && withManagedBlock(target, body);

  for (const item of PAYLOAD) {
    const src = path.join(PKG_ROOT, item);
    if (!fs.existsSync(src)) fail('打包缺文件：' + item + '（请确认从完整仓库或 npx github: 运行）');
    copyTree(src, path.join(payloadDest, item), opts.dry);
  }
  console.log('  写入 ' + rel(payloadDest));

  if (spec.needsRuleFile) {
    const rule = spec.ruleFile(opts.global, opts.dir);
    writeFile(rule, (spec.frontmatter || '') + body + '\n', opts.dry);
    console.log('  写入 ' + rel(rule));
  }

  if (target) {
    writeFile(target, updated, opts.dry);
    console.log('  更新 ' + rel(target) + '（托管块）');
  }
}

function rel(p) {
  const home = os.homedir();
  return p.startsWith(home) ? '~' + p.slice(home.length).replace(/\\/g, '/') : path.relative(process.cwd(), p) || '.';
}

function stats() {
  const { entries, perFile, total, totalModules } = readCatalog();
  for (const p of perFile) {
    console.log('  ' + p.file.padEnd(32) + ' 模块 ' + String(p.modules).padStart(2) + '  条目 ' + String(p.entries).padStart(3));
  }
  console.log('  ' + '-'.padEnd(32) + ' 模块 ' + String(totalModules).padStart(2) + '  条目 ' + String(total).padStart(3));
  console.log('  去重后唯一模型名 ' + entries.size + ' 个（重复条目：见 README 模型清单说明）');
  console.log('\nREADME 引用的数字必须与此一致。改动 references/ 后请重跑 cdm --stats。');
}

function check() {
  const utf8 = (f) => fs.readFileSync(f, 'utf8');
  const { modules, entries, groups, perFile, total, totalModules } = readCatalog();
  const problems = [];
  require('./models').checkSnapshot(groups);

  // 1. The lite prompt may omit entries but must preserve module membership.
  const lite = utf8(path.join(PKG_ROOT, 'prompts', 'cdm-lite.md'));
  let listed = 0;
  for (const m of lite.matchAll(/^- 【([^】\r\n]+)】(.*)$/gm)) {
    const group = modules.get(m[1].trim());
    const names = m[2].split('·').map((s) => s.trim()).filter(Boolean);
    if (!group) problems.push('cdm-lite: 模块名不存在 → ' + m[1]);
    if (!names.length) problems.push('cdm-lite: 模块缺少条目 → ' + m[1]);
    for (const e of names) {
      listed++;
      if (group && !group.has(e)) problems.push('cdm-lite: 条目不属于该模块 → ' + m[1] + ' · ' + e);
    }
  }
  if (!listed) problems.push('cdm-lite: 未找到模型封闭名单');
  console.log('  cdm-lite 封闭名单：' + listed + ' 条条目');

  // 2. both READMEs must carry the measured counts
  for (const rf of ['README.md', 'README_EN.md']) {
    const text = utf8(path.join(PKG_ROOT, rf));
    const rows = [...text.matchAll(/^\|\s*\[[^\]]*\]\((?:examples\/)?[^)]*?(\d\d)-[^)]*\)\s*\|[^|]*\|\s*(\d+)\s*\|/gm)];
    const map = new Map(rows.map((r) => [r[1], Number(r[2])]));
    for (const p of perFile) {
      const code = p.file.slice(0, 2);
      if (!map.has(code)) problems.push(rf + ': 模型清单缺少 ' + p.file + ' 行');
      else if (map.get(code) !== p.entries) problems.push(rf + ': ' + code + ' 条目数写了 ' + map.get(code) + '，实测 ' + p.entries);
    }
    if (!text.includes(String(total))) problems.push(rf + ': 找不到总数 ' + total);
  }

  // 3. every relative link in every markdown file must resolve
  const mds = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) mds.push(p);
    }
  })(PKG_ROOT);
  let links = 0;
  for (const f of mds) {
    for (const l of (utf8(f).match(/\]\(([^)]+)\)/g) || [])) {
      let u = l.slice(2, -1).trim();
      if (/^(http|#|mailto)/.test(u)) continue;
      u = u.split('#')[0];
      if (!u) continue;
      links++;
      if (!fs.existsSync(path.resolve(path.dirname(f), u))) problems.push('断链 ' + path.relative(PKG_ROOT, f) + ' -> ' + u);
    }
  }

  console.log('  references：' + totalModules + ' 个模块 / ' + total + ' 条条目 / ' + entries.size + ' 个唯一条目名');
  console.log('  链接：' + mds.length + ' 个 md 文件，' + links + ' 条相对链接');
  if (problems.length) {
    console.log('\nFAIL — ' + problems.length + ' 处不一致：');
    problems.forEach((p) => console.log('  ✗ ' + p));
    process.exit(1);
  }
  console.log('\nPASS — 结构化模型库、精简版名单、README 计数和相对链接均已核对。');
}

function readReport(file, library) {
  let markdown;
  try {
    markdown = fs.readFileSync(file === '-' ? 0 : file, 'utf8');
  } catch (err) {
    throw new Error('无法读取 ' + file + '（' + err.code + '）');
  }
  const report = library.checkReport(markdown);
  if (report.problems.length) {
    throw new Error('FAIL — ' + report.problems.length + ' 处报告格式问题\n  ✗ ' + report.problems.join('\n  ✗ '));
  }
  return report;
}

function exportMap(file) {
  const template = fs.readFileSync(path.join(__dirname, 'map.html'), 'utf8');
  const recommend = fs.readFileSync(path.join(__dirname, 'recommend.js'), 'utf8');
  const engine = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
  const { groups } = readCatalog();
  // Keep Markdown-only catalogs browsable before the structured export is built.
  if (fs.existsSync(path.join(PKG_ROOT, 'data/models.json'))) {
    const records = require('../data/models.json').models;
    const byLabel = new Map(records.map(m => [m.discipline + '·' + m.name, m]));
    for (const group of groups) {
      for (const entry of group.models) {
        const record = byLabel.get(group.name + '·' + entry.name);
        if (!record) continue;
        const { id, applicable_scenarios, related_models, limitations } = record;
        Object.assign(entry, { id, applicable_scenarios, related_models, limitations });
      }
    }
  }
  const data = JSON.stringify(groups).replace(/</g, '\\u003c');
  const html = template.replace('/* recommend.js */', () => recommend)
    .replace('/* engine.js */', () => engine).replace('<!-- catalog -->', () => data);
  try {
    fs.writeFileSync(file, html, { flag: 'wx' });
  } catch (err) {
    if (err.code === 'EEXIST') throw new Error('目标文件已存在，请换一个文件名：' + file);
    throw err;
  }
  console.log('图谱已生成。用浏览器打开 ' + file + ' 即可离线浏览。');
}

function query(args, engine) {
  const [action, input, option] = args;
  const numbered = action === '--search' || action === '--related';
  if (!input || input.startsWith('--') || args.length > (numbered ? 3 : 2) ||
      (option !== undefined && !/^\d+$/.test(option))) {
    throw new Error('参数错误，请用 cdm --help 查看 ' + action + ' 的用法');
  }
  const fromText = !['--model', '--related'].includes(action);
  const text = fromText && input === '-' ? fs.readFileSync(0, 'utf8') : input;
  const amount = option === undefined ? undefined : Number(option);
  if (action === '--search') return engine.search(text, amount);
  if (action === '--related') return engine.related(text, amount);
  if (action === '--model') {
    const model = engine.get(text);
    if (!model) throw new Error('未知模型 ID：' + text);
    return model;
  }
  return engine.route(text);
}

function showRecommendations({ topics, models }) {
  console.log(topics.length ? '匹配场景：' + topics.join('、') : '结合模型库匹配和通用视角。');
  for (const { model, reasons } of models) {
    const { file, line, extension } = model.source;
    const origin = extension ? '扩展包 ' + extension : file + ':' + line;
    console.log('\n【' + model.discipline + '·' + model.name + '】 ' + origin + '  ' + model.id);
    console.log(reasons.join(' '));
    console.log(model.questions.join('\n'));
  }
}

const queries = ['--model', '--search', '--related', '--route', '--recommend'];

function main() {
  const args = process.argv.slice(2);
  const extensions = [];
  while (args[0] === '--extension') {
    const [, file] = args.splice(0, 2);
    if (!file || file.startsWith('--')) throw new Error('请指定 --extension <扩展包.json>');
    try {
      extensions.push(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch (err) {
      throw new Error('无法读取扩展包 ' + file + '（' + (err.code || 'JSON 格式无效') + '）');
    }
  }
  const usesLibrary = queries.includes(args[0]) || ['mcp', '--check-output', 'review'].includes(args[0]);
  if (extensions.length && !usesLibrary) throw new Error('--extension 只适用于查询、推荐、报告检查、复盘和 MCP');
  const library = usesLibrary ? require('..').createLibrary({ extensions }) : undefined;
  if (args[0] === 'mcp') {
    if (args.length !== 1) throw new Error('请单独使用 cdm mcp');
    return require('./mcp')(library);
  }
  if (args[0] === 'benchmark') return require('./benchmark')(args.slice(1));
  if (args[0] === 'review') return require('./review')(args.slice(1), file => readReport(file, library));
  if (args[0] === '--models') {
    if (args.length !== 1) fail('请单独使用 --models');
    return console.log(JSON.stringify(require('../data/models.json'), null, 2));
  }
  if (queries.includes(args[0])) {
    const result = query(args, library);
    if (args[0] === '--recommend') return showRecommendations(result);
    return console.log(JSON.stringify(result, null, 2));
  }
  const opts = parseArgs(args);
  if (opts.help) return usage(console.log);
  if (opts.map) return exportMap(opts.map);
  if (opts.output) {
    readReport(opts.output, library);
    return console.log('PASS — 章节、置信度、模型归属与对账日期通过格式检查。请人工核对事实和判断。');
  }
  if (opts.print) {
    process.stdout.write(fs.readFileSync(path.join(PKG_ROOT, 'prompts', 'cdm-lite.md'), 'utf8'));
    return;
  }
  if (opts.stats) return stats();
  if (opts.check) return check();
  if (opts.list) {
    console.log('支持的宿主：');
    for (const k of Object.keys(TOOLS)) console.log('  ' + k.padEnd(10) + TOOLS[k].label + (TOOLS[k].globalSupported ? '' : '（仅项目级）'));
    return;
  }
  if (!opts.tool) fail('未指定宿主。用 --list 查看全部，或 --print 取精简提示词');

  let targets = opts.tool === 'all' ? detectTools(opts.dir) : [opts.tool];
  if (targets.length === 0) fail('--all 未在 ' + opts.dir + ' 检测到任何宿主目录');
  console.log('安装 ' + SKILL_NAME + (opts.dry ? '（dry-run）' : '') + '：');
  for (const t of targets) install(t, opts);
  console.log('\n完成。重启该宿主后，提问「用跨学科思维模型帮我深度分析…」即可触发。');
}

try {
  main();
} catch (err) {
  console.error('cdm: ' + err.message);
  process.exitCode = 1;
}
