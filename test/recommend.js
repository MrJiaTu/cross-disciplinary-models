'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const recommend = require('../bin/recommend');
const { modules } = require('../bin/catalog')();

const lite = new Map();
const prompt = fs.readFileSync(path.join(__dirname, '..', 'prompts', 'cdm-lite.md'), 'utf8');
for (const row of prompt.matchAll(/^- 【([^】]+)】(.+)$/gm)) {
  lite.set(row[1], new Set(row[2].split('·').map(s => s.trim())));
}

function check(question) {
  const result = recommend(question, modules);
  assert.deepStrictEqual(recommend(question, modules), result, question);
  assert.deepStrictEqual(recommend(question, lite), result, question);
  const groups = result.models.map(m => m.module);
  assert.ok(groups.length >= 3 && groups.length <= 6, question);
  assert.strictEqual(new Set(groups).size, groups.length, question);
  for (const model of result.models) {
    assert.ok(lite.get(model.module)?.has(model.name), JSON.stringify(model));
  }
  return { topics: result.topics, groups };
}

const cases = [
  ['职业选择', '经济学', '毕业求职该如何选？', 'Should I switch jobs?'],
  ['副业与创业', '营销学', '做跨境电商副业可行吗', 'Launching a STARTUP'],
  ['投资与资产配置', '金融学', '如何规划第一笔投资', 'What is a sensible asset allocation?'],
  ['感情与人际', '心理学', '如何改善亲密关系', 'How to resolve relationship conflicts?'],
  ['学习与备考', '脑科学', '备考计划怎么制定', 'How to study for exams?'],
  ['健康与生活习惯', '生理学', '改善睡眠质量', 'How to improve sleep?'],
  ['技术方案', '工程学', '系统设计如何选型', 'Comparing two software architectures'],
  ['趋势判断', '历史学', '未来行业趋势如何', 'What are the major trends?'],
  ['表达与写作', '语言表达', '怎样向领导汇报', 'Preparing a presentation'],
  ['价值与情绪', '古代哲学', '如何面对焦虑和迷茫', 'What is the meaning of life?'],
  ['跨文化与圈层', '人类学', '理解团队文化差异', 'Managing a cross-cultural team'],
  ['系统衰败', '熵与热力学', '系统为何衰败', 'Why do systems decay?'],
];
for (const [topic, group, zh, en] of cases) {
  for (const question of [zh, en]) {
    const { topics, groups } = check(question);
    assert.deepStrictEqual(topics, [topic], question);
    assert.ok(groups.includes(group), question);
  }
}

assert.deepStrictEqual(check('小团队要重写一个运行慢的命令行工具吗？').topics, ['技术方案']);
const mixed = check('辞职，辞职，辞职做跨境电商副业，怎么评估？');
assert.deepStrictEqual(mixed.topics, ['副业与创业', '职业选择']);
for (const group of ['资本论', '营销学', '经济学']) assert.ok(mixed.groups.includes(group));
for (const question of ['跳槽', '理财', '雇佣员工', '利润分配', '资金分配', '如何谈薪资', 'profit sharing', '创业、求职、投资与健康']) {
  assert.ok(check(question).groups.includes('资本论'), question);
}
for (const question of ['这个项目怎么办？', '分析这个系统', 'a stable object with a placeholder']) {
  assert.deepStrictEqual(check(question).topics, [], question);
}
assert.ok(!check('技术方案如何分配内存').groups.includes('资本论'));
console.log('PASS — bilingual recommendations for 12 topics, mixed and unknown questions');
