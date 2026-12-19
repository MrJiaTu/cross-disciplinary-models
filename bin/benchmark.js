'use strict';

const fs = require('fs');
const path = require('path');
const cases = require('../benchmarks/cases.json');
const suite = 'cdm-decisions-v1-' + require('crypto').createHash('sha256')
  .update(JSON.stringify(cases)).digest('hex').slice(0, 12);
const variants = ['baseline', 'checklist', 'lite'];
const help = [
  'cdm benchmark export baseline|checklist|lite',
  'cdm benchmark score <作答文件或 ->',
  'cdm benchmark compare <左侧作答文件> <右侧作答文件>',
].join('\n');

function task(variant) {
  if (!variants.includes(variant)) throw new Error(help);
  let guide = '';
  if (variant === 'checklist') {
    guide = '作答前核对假设、约束、计算口径和反例，检查行动是否可验证。';
  } else if (variant === 'lite') {
    // Keep guidance and the closed vocabulary. All arms use the same short answer format.
    const lite = fs.readFileSync(path.join(__dirname, '../prompts/cdm-lite.md'), 'utf8');
    const steps = lite.indexOf('**第一步');
    const format = lite.indexOf('**输出格式**');
    const names = lite.indexOf('**模型封闭名单**');
    if (!(steps >= 0 && steps < format && format < names)) throw new Error('请检查精简版提示词的结构');
    guide = '参考以下方法审题。仅返回最终选项和简短依据。\n' +
      lite.slice(steps, format) + lite.slice(names);
  }
  const example = {suite, variant, model:'实际模型标识', answers:[{id:'题号',choice:'A',reason:'简短依据'}]};
  const instruction = [guide, '仅依据所给题面，从每题四个选项中选出一个最佳答案。每题写一句可核对的理由。' +
    '仅返回一个 JSON 对象，按此格式填写全部题目：' + JSON.stringify(example)].filter(Boolean).join('\n');
  return { suite, variant, instruction, cases: cases.map(({id, question, options}) => ({id, question, options})) };
}

function nonempty(s) {
  return typeof s === 'string' && s.trim().length > 0;
}

function score(run) {
  if (!run || run.suite !== suite || !variants.includes(run.variant) || !nonempty(run.model) ||
      !Array.isArray(run.answers) || !run.answers.length) {
    throw new Error('作答文件需要匹配的 suite、variant、model 及非空 answers 数组');
  }
  const answers = new Map();
  for (const a of run.answers) {
    if (!a || !cases.some(q => q.id === a.id) || !['A','B','C','D'].includes(a.choice) || !nonempty(a.reason)) {
      throw new Error('请检查题号、单选字母和理由：' + a?.id);
    }
    if (answers.has(a.id)) throw new Error('重复作答：' + a.id);
    answers.set(a.id, a);
  }
  const missing = [];
  const by_domain = {};
  let correct = 0;
  const details = cases.map(q => {
    const a = answers.get(q.id);
    const hit = a?.choice === q.answer;
    if (!a) missing.push(q.id);
    if (!by_domain[q.domain]) by_domain[q.domain] = { correct: 0, total: 0 };
    by_domain[q.domain].total++;
    if (hit) {
      by_domain[q.domain].correct++;
      correct++;
    }
    return {id:q.id, correct:hit, choice:a?.choice || null, reason:a?.reason || null,
      expected:q.answer, rationale:q.rationale, rubric:q.rubric, model_ids:q.model_ids};
  });
  return {suite, model:run.model, variant:run.variant, total:cases.length, correct,
    accuracy:correct / cases.length, missing, by_domain, details};
}

function compare(left, right) {
  if (left.model !== right.model || left.variant === right.variant || left.missing.length || right.missing.length) {
    throw new Error('配对比较需要同一模型、不同条件的两份完整作答');
  }
  const improvements = [];
  const regressions = [];
  // score() orders both sides by the canonical case IDs, independent of response order.
  left.details.forEach((a, i) => {
    if (a.correct !== right.details[i].correct) (a.correct ? regressions : improvements).push(a.id);
  });
  return {suite, model:left.model, total:cases.length, left:{variant:left.variant,correct:left.correct},
    right:{variant:right.variant,correct:right.correct}, improvements, regressions};
}

function read(file) {
  return score(JSON.parse(fs.readFileSync(file === '-' ? 0 : file, 'utf8')));
}

module.exports = function benchmark(args) {
  const [action, a, b] = args;
  if (!action || action === '--help') return console.log(help);
  let result;
  if (action === 'export' && args.length === 2) result = task(a);
  else if (action === 'score' && args.length === 2) result = read(a);
  else if (action === 'compare' && args.length === 3) result = compare(read(a), read(b));
  else throw new Error(help);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
};
