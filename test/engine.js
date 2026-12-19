'use strict';

const assert = require('assert');
const { models } = require('../data/models.json');
const createEngine = require('../bin/engine');

const engine = createEngine(models);
const opportunity = models.find(m => m.name === '机会成本');
assert.strictEqual(engine.get(opportunity.id), opportunity);
assert.strictEqual(engine.get('unknown.id'), undefined);
for (const query of ['机会成本', '经济学·机会成本', 'ECONOMICS.OPPORTUNITY-COST', 'opportunity cost',
  opportunity.applicable_scenarios[0], opportunity.questions[0]]) {
  assert.strictEqual(engine.search(query, 1)[0], opportunity, query);
}
assert.strictEqual(engine.search('心理学·心流')[0].id, 'psychology.flow');
assert.strictEqual(engine.search('心流', 3).filter(m => m.name === '心流').length, 3);
assert.strictEqual(engine.search('成本').length, 10);
assert.strictEqual(engine.search('成本', 2).length, 2);
assert.strictEqual(engine.search('备用数据库')[0].name, '冗余设计');
const scenario = '定位新用户从注册到首次付费的流失环节';
assert.strictEqual(engine.search(scenario)[0].name, 'AARRR增长漏斗');
assert.deepStrictEqual(engine.search('nomatchxyz'), []);

for (const value of [0, -1, 1.2, NaN, '2', null]) {
  assert.throws(() => engine.search('投资', value), /1.*50/);
  assert.throws(() => engine.related(opportunity.id, value), /1.*3/);
}
assert.throws(() => engine.search('投资', 51), /1.*50/);
assert.throws(() => engine.related(opportunity.id, 4), /1.*3/);
assert.throws(() => engine.related('unknown.id'), /未知.*ID/);
for (const fn of [engine.get, engine.search, engine.route, engine.related]) {
  for (const bad of [' \t\n', undefined, null, 10]) assert.throws(() => fn(bad), /输入|不能为空/);
}

// A diamond with a cycle, a third hop and an inbound-only edge.
const graph = { a: ['b', 'c'], b: ['a', 'd'], c: ['d'], d: ['e'], e: ['b'], f: ['a'] };
const nodes = Object.entries(graph).map(([id, links]) => ({ ...opportunity, id, related_models: links }));
const links = createEngine(nodes);
const paths = [
  { model: nodes[1], depth: 1, path: ['a', 'b'] },
  { model: nodes[2], depth: 1, path: ['a', 'c'] },
  { model: nodes[3], depth: 2, path: ['a', 'b', 'd'] },
  { model: nodes[4], depth: 3, path: ['a', 'b', 'd', 'e'] },
];
assert.deepStrictEqual(links.related('a'), paths.slice(0, 2));
assert.deepStrictEqual(links.related('a', 2), paths.slice(0, 3));
assert.deepStrictEqual(links.related('a', 3), paths);
assert.strictEqual(links.related('a', 3)[3].model, nodes[4]);

function routed(question, router = engine) {
  const result = router.route(question);
  assert.deepStrictEqual(router.route(question), result, question);
  const disciplines = result.models.map(m => m.model.discipline);
  assert.ok(disciplines.length >= 3 && disciplines.length <= 6, question);
  assert.strictEqual(new Set(disciplines).size, disciplines.length);
  for (const { model, reasons } of result.models) {
    assert.strictEqual(router.get(model.id), model);
    assert.ok(reasons.length && reasons.every(s => /[\u3400-\u9fff]/.test(s)));
  }
  return result;
}

const mixed = routed('该辞职做跨境电商副业，还是留在原公司？');
assert.deepStrictEqual(mixed.topics, ['副业与创业', '职业选择']);
assert.ok(mixed.models.some(x => x.model === opportunity));
assert.ok(mixed.models.some(x => x.model.discipline === '营销学' && x.model.name === '定位'));
for (const question of ['投资', '合作方怎么分配收益', '要不要雇佣员工', '资金怎么安排', '要提前还贷吗', 'Should I switch jobs?']) {
  assert.ok(routed(question).models.some(x => x.model.discipline === '资本论'), question);
}
const generic = routed('新项目该怎么想？');
assert.deepStrictEqual(generic.topics, []);
assert.deepStrictEqual(generic.models.map(x => x.model.discipline), ['矛盾论', '系统论', '实践论']);
assert.deepStrictEqual(routed('有没有更好的方法解决这个问题？'), generic);
assert.strictEqual(routed('系统性学习编程，应该怎么做？').models[0].model.discipline, '脑科学');
const many = routed('用鲁棒性、贝叶斯更新和控制二分法分析跳槽、创业、投资');
assert.ok(many.models.some(x => x.model.discipline === '资本论'));
assert.strictEqual(routed('请用沉没成本分析跳槽选择').models[0].model.id, 'economics.sunk-cost');
const flow = routed('用心理学·心流分析练习难度');
assert.strictEqual(flow.models[0].model.id, 'psychology.flow');
assert.strictEqual(flow.models.filter(x => x.model.name === '心流').length, 1);
assert.strictEqual(routed('从 engineering.robustness 的视角看这次架构选型').models[0].model.name, '鲁棒性');
const leverage = routed('系统杠杆点');
assert.strictEqual(leverage.models[0].model.name, '系统杠杆点');
assert.ok(!leverage.models.some(x => x.model.name === '杠杆'));
assert.strictEqual(routed(scenario).models[0].model.name, 'AARRR增长漏斗');
assert.strictEqual(routed('如何给订单服务安排备用数据库？').models[0].model.name, '冗余设计');
assert.ok(routed('如何给订单服务安排备用数据库？').models[0].reasons[0].includes('备用数据库'));

const custom = {
  id: 'research.ferry', name: '轮渡流量观察', discipline: '交通研究',
  applicable_scenarios: ['估算渡口早高峰等候时间'], description: '分段记录进站与离站客流',
  questions: ['候船区还剩多少座位？'], limitations: ['注意季节差异'],
  source: { extension: 'ferry' }, related_models: [opportunity.id],
};
const extended = createEngine([...models, custom]);
for (const query of [custom.id, custom.name, '渡口早高峰', '进站与离站', '候船区还剩多少座位']) {
  assert.strictEqual(extended.search(query)[0], custom, query);
  assert.strictEqual(routed(query, extended).models[0].model, custom, query);
}
assert.strictEqual(extended.related(custom.id)[0].model, opportunity);
assert.ok(routed('怎么用轮渡流量观察制定技术方案？', extended).models.some(x => x.model === custom));
console.log('PASS — model search, directed paths, explained routing and extensions');
