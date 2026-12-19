'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { validDate } = require('./check-output');

const home = process.env.CDM_HOME || path.join(os.homedir(), '.cdm');
const file = path.join(home, 'reviews.json');
const labels = new Map([['hit', '命中'], ['miss', '未命中'], ['void', '无法验证']]);
const help = [
  'cdm review add <报告.md 或 ->',
  'cdm review due [YYYY-MM-DD]',
  'cdm review list',
  'cdm review record <编号> <hit|miss|void> <备注或 ->',
  'cdm review stats',
].join('\n');

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

function validItem(item, index) {
  return item && item.id === index + 1 && validDate(item.base) && validDate(item.due) &&
    item.due >= item.base && typeof item.title === 'string' && typeof item.verdict === 'string' &&
    typeof item.text === 'string' && (item.outcome === null ||
      (labels.has(item.outcome) && validDate(item.recorded) && typeof item.note === 'string'));
}

function load() {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  try {
    const data = JSON.parse(raw);
    if (data.version === 1 && Array.isArray(data.items) && data.items.every(validItem)) return data.items;
  } catch {
    // Do not include private data from JSON parse errors in the terminal.
  }
  throw new Error('无法识别记录文件，请检查或从备份恢复。原文件已保留：' + file);
}

// The exclusive temporary file doubles as a writer lock. Readers only see complete snapshots.
function update(change) {
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const tmp = file + '.tmp';
  let fd;
  try {
    fd = fs.openSync(tmp, 'wx', 0o600);
  } catch (err) {
    if (err.code === 'EEXIST') throw new Error('记录文件正在更新。若上次写入中断，请检查 ' + tmp);
    throw err;
  }
  let message;
  try {
    const items = load();
    message = change(items);
    fs.writeFileSync(fd, JSON.stringify({ version: 1, items }, null, 2) + '\n');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, file);
  } catch (err) {
    if (fd !== undefined) fs.closeSync(fd);
    fs.unlinkSync(tmp);
    throw err;
  }
  console.log(message);
}

function add({ base, verdict, title, checkpoints }) {
  update(items => {
    const start = items.length;
    for (const { text, due } of checkpoints) {
      if (items.some(i => i.base === base && i.title === title && i.verdict === verdict && i.text === text)) continue;
      items.push({ id: items.length + 1, base, title, verdict, due, text, outcome: null });
    }
    const added = items.length - start;
    return '新增 ' + added + ' 条对账项，跳过 ' +
      (checkpoints.length - added) + ' 条重复项。运行 cdm review list 查看编号。';
  });
}

function record(id, outcome, input) {
  const note = (input === '-' ? fs.readFileSync(0, 'utf8') : input).trim();
  if (!/^[1-9]\d*$/.test(id) || !labels.has(outcome) || !note) throw new Error(help);
  update(items => {
    const item = items[Number(id) - 1];
    if (!item) throw new Error('找不到对账项 #' + id);
    if (item.outcome) throw new Error('对账项 #' + id + ' 已复盘，保留原结果。');
    Object.assign(item, { outcome, note, recorded: today() });
    return '#' + id + ' 已记录为' + labels.get(outcome);
  });
}

function list(cutoff) {
  if (cutoff !== undefined && !validDate(cutoff)) throw new Error('日期应为有效的 YYYY-MM-DD');
  const items = load().filter(item => !cutoff || (!item.outcome && item.due <= cutoff));
  items.sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id);
  if (!items.length) console.log(cutoff ? '截至 ' + cutoff + ' 无到期未复盘项。' : '还没有记录。用 cdm review add 导入报告。');
  for (const item of items) {
    console.log('#' + item.id + ' [' + (labels.get(item.outcome) || '待复盘') + '] ' + item.title);
    console.log('  ' + item.base + ' 的判断：' + item.verdict);
    console.log('  ' + item.text);
    if (item.outcome) console.log('  ' + item.recorded + ' 复盘：' + item.note);
  }
}

function stats() {
  const counts = { hit: 0, miss: 0, void: 0, pending: 0 };
  for (const item of load()) counts[item.outcome || 'pending']++;
  const total = counts.hit + counts.miss;
  const rate = total ? (100 * counts.hit / total).toFixed(1) + '%' : '暂无可判定结果';
  console.log('命中 ' + counts.hit + '，未命中 ' + counts.miss + '，无法验证 ' + counts.void + '，待复盘 ' + counts.pending);
  console.log('命中率（仅已判定的 ' + total + ' 条）' + rate);
}

module.exports = function review(args, readReport) {
  const [action, arg, outcome, note] = args;
  if (action === 'add' && args.length === 2) return add(readReport(arg));
  if (action === 'record' && args.length === 4) return record(arg, outcome, note);
  if (action === 'due' && args.length <= 2) return list(arg === undefined ? today() : arg);
  if (action === 'list' && args.length === 1) return list();
  if (action === 'stats' && args.length === 1) return stats();
  if (!args.length || action === '--help') return console.log(help);
  throw new Error(help);
};
