'use strict';

const recommend = require('./recommend');

function input(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(field + '不能为空，请输入文本');
  return value.trim();
}

function range(value, max, field) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(field + '必须是 1 到 ' + max + ' 之间的整数');
  }
}

const normalize = value => value.normalize('NFKC').toLowerCase().trim();
const common = /如何|怎么|什么|是否|问题|这个|那个|这些|可以|还是|需要|应该|能否|为何|分析|想要|方法|解决|\b(?:the|how|what|and|can|should|for|to|is|of)\b/g;
const financial = /借钱|还钱|借款|欠款|贷款|还贷|存款|欠债|债务|还款|融资|报酬|薪水|雇人|聘用|聘请|佣金|劳务费|付费|收款|付款|分账|\b(?:loans?|debts?|hired?|salaries|paying|payments?)\b/;

// Overlapping pairs avoid depending on a Chinese segmenter. Count repeated terms once.
function terms(text) {
  const result = new Set();
  for (const m of text.replace(common, ' ').matchAll(/[a-z0-9]+|(?=([\u3400-\u9fff]{2}))/g)) {
    const term = m[1] || m[0];
    if (term.length > 1) result.add(term);
  }
  return result;
}

function index(model) {
  const fields = [
    ['名称', [model.name, model.source?.label, model.discipline]],
    ['英文 ID', [model.id, model.id.replace(/[.-]/g, ' ')]],
    ['适用场景', model.applicable_scenarios],
    ['提问', model.questions],
    ['原理', [model.description]],
    ['使用边界', model.limitations],
  ].flatMap(([field, values], priority) => (values || []).filter(Boolean).map(value => {
    const text = normalize(value);
    return { field, text, value, priority, words: terms(text) };
  }));
  const label = normalize(model.discipline + '·' + model.name);
  return { model, label, name: normalize(model.name), id: normalize(model.id), fields };
}

function match(row, query, words) {
  const { model, id, label, name } = row;
  if (query === id || query === name || query === label) {
    return { model, score: 1000, reason: '精确匹配模型名称或 ID。', named: true };
  }
  // An explicit discipline disambiguates names such as 心流.
  if (query.includes(label) || query.includes(id)) {
    return { model, score: 950, reason: '问题中指定了模型和所属学科。', named: true, qualified: true };
  }
  let best;
  if (name.length > 1 && query.includes(name)) {
    best = { model, score: 800 + name.length, reason: '问题中提到了「' + model.name + '」。', named: true };
  }
  for (const { field, text, value, priority, words: tokens } of row.fields) {
    // A complete scenario or question outweighs a short incidental name like 定位.
    if (text.length >= 5 && query.includes(text)) {
      return { model, score: 900, reason: '问题直接引用了' + field + '「' + value + '」。', strong: true };
    }
    const phrase = text.includes(query);
    let hits = 0;
    for (const term of tokens) if (words.has(term)) hits++;
    if (!phrase && hits < 2) continue;
    // Prefer whole phrases, then the field with the most distinct shared terms.
    const score = (phrase ? 400 : 0) + Math.min(hits, 35) * 10 + 6 - priority;
    if (best && score <= best.score) continue;
    const strong = field !== '使用边界' && (hits >= 3 || (phrase && query.length >= 4 && hits > 0));
    best = { model, score, strong, reason: '相关' + field + '「' + value + '」。' };
  }
  return best;
}

module.exports = function createEngine(models) {
  const byId = new Map(models.map(m => [m.id, m]));
  const get = id => byId.get(input(id, '模型 ID'));
  const rows = models.map(index);
  const modules = new Map();
  for (const m of models) {
    if (!modules.has(m.discipline)) modules.set(m.discipline, new Map());
    modules.get(m.discipline).set(m.name, m);
  }

  function ranked(text) {
    const query = normalize(text);
    const words = terms(query);
    return rows.map(row => match(row, query, words)).filter(Boolean).sort((a, b) => b.score - a.score);
  }

  function search(query, limit = 10) {
    range(limit, 50, '搜索结果数');
    return ranked(input(query, '搜索词')).slice(0, limit).map(item => item.model);
  }

  function related(id, depth = 1) {
    range(depth, 3, '关联深度');
    const start = get(id);
    if (!start) throw new Error('未知模型 ID：' + id);
    const seen = new Set([start.id]);
    const queue = [{ model: start, depth: 0, path: [start.id] }];
    for (const item of queue) {
      if (item.depth === depth) break;
      for (const next of item.model.related_models) {
        if (seen.has(next) || !byId.has(next)) continue;
        seen.add(next);
        queue.push({ model: byId.get(next), depth: item.depth + 1, path: [...item.path, next] });
      }
    }
    return queue.slice(1);
  }

  function route(question) {
    const text = input(question, '问题');
    const base = recommend(text, modules);
    const picks = new Map();
    const add = (model, reason) => {
      const picked = picks.get(model.discipline);
      if (!picked) picks.set(model.discipline, { model, reasons: [reason] });
      else if (picked.model === model) picked.reasons.push(reason);
    };

    const hits = ranked(text);
    const context = hits.find(r => r.strong);
    for (const hit of hits) {
      if (!hit.named && hit !== context) continue;
      // A longer name such as 系统杠杆点 should not also select the unrelated 杠杆.
      if (hit.named && !hit.qualified && [...picks.values()].some(p => p.model.name.includes(hit.model.name))) continue;
      add(hit.model, hit.reason);
      if (picks.size >= 3) break;
    }
    const distribution = '涉及资金或雇佣，需要检查价值分配。';
    const capital = modules.get('资本论')?.get('价值创造—传递—获取三段分析');
    if (capital && financial.test(normalize(text)) && !base.models.some(m => m.module === '资本论')) {
      add(capital, distribution);
    }
    for (const { module, name } of base.models) {
      const model = modules.get(module).get(name);
      const reason = module === '资本论' ? distribution
        : base.topics.length ? '按「' + base.topics.join('、') + '」场景引入' + module + '视角。'
          : '用' + module + '补充通用分析视角。';
      add(model, reason);
    }
    const selected = [...picks.values()].slice(0, 6);
    const structure = picks.get('资本论');
    if (structure && !selected.includes(structure)) selected[5] = structure;
    return { topics: base.topics, models: selected };
  }

  return { get, search, related, route };
};
