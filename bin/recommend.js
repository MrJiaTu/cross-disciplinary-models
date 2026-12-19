'use strict';

const fallback = ['矛盾论·主要矛盾与次要矛盾', '系统论·要素-连接-目标', '实践论·实践是检验真理的唯一标准'];
const structure = '资本论·价值创造—传递—获取三段分析';
const economicTerms = /雇佣|雇用|用工|劳资|薪酬|薪资|工资|加薪|谈薪|员工|雇主|雇员|赚钱|花钱|金钱|收入|预算|负债|资金|现金流|盈利|分红|分成|利润|分配利益|利益分配|分配收益|收益分配|股权|\b(?:money|salary|wages?|payroll|paychecks?|profits?|income|budgets?|revenues?|hiring|employees?|employers?|employment)\b/;

// SKILL.md 第三步。前三类总要检查雇佣或资金关系，其他场景按问题内容判断。
const routes = [
  ['职业选择', /职业|跳槽|求职|辞职|离职|转行|转岗|面试|找工作|换工作|裁员|晋升|升职|招聘|\b(?:careers?|jobs?|offers?|interviews?|resign|quitting)\b/g,
    ['经济学·机会成本', '系统论·正/负反馈回路', '投资大师思维模型·能力圈'], true],
  ['副业与创业', /副业|创业|商业|生意|开店|电商|兼职|合伙|定价|营销|变现|获客|\b(?:side[ -](?:hustle|business)|start-?ups?|business|marketing|pricing|e-?commerce)\b/g,
    ['营销学·定位', '经济学·供需', '复杂性科学·网络效应'], true],
  ['投资与资产配置', /投资|资产配置|理财|股票|基金|债券|存款|存钱|攒钱|复利|买房|房贷|值得投|\b(?:invest(?:ing|ments?)?|asset allocation|portfolio|stocks?|funds?|savings?|mortgage)\b/g,
    ['金融学·风险收益对称', '概率统计·期望值', '投资大师思维模型·安全边际'], true],
  ['感情与人际', /感情|人际|亲密关系|恋爱|婚姻|结婚|离婚|伴侣|分手|相处|亲子|友情|\b(?:relationships?|marriage|dating|breakup|friendship)\b/g,
    ['心理学·自我决定论', '社会网络学·强弱连接', '古代哲学·控制二分法']],
  ['学习与备考', /学习|备考|考试|考研|复习|自学|读书|考证|提高成绩|个人成长|\b(?:learn(?:ing)?|study(?:ing)?|exams?|revision)\b/g,
    ['脑科学·刻意练习', '自我管理·目标倒推', '函数思维·S曲线']],
  ['健康与生活习惯', /健康|生活习惯|作息|熬夜|睡眠|失眠|健身|锻炼|跑步|减肥|饮食|减脂|戒烟|\b(?:health|fitness|exercise|sleep|diet|workout|habits?)\b/g,
    ['生理学·内稳态', '自我管理·习惯回路', '系统论·正/负反馈回路']],
  ['技术方案', /技术方案|技术栈|选型|工程决策|系统设计|架构|重构|命令行|微服务|代码|数据库|性能优化|可用性|\b(?:engineering|architectures?|databases?|refactor(?:ing)?|tech stack|system design|microservices?|cli)\b/g,
    ['工程学·约束与权衡', '系统论·系统杠杆点', '函数思维·边际']],
  ['趋势判断', /趋势|大环境|宏观|大势|行业前景|行业周期|行业发展|\b(?:trends?|outlook|macroeconomics)\b/g,
    ['历史学·长时段视角', '复杂性科学·相变与临界点', '信息论·信噪比']],
  ['表达与写作', /表达|写作|汇报|演讲|文案|述职|写报告|写文章|\b(?:writing|write|presentations?|speeches|speech|ppt|reports?)\b/g,
    ['语言表达·听众适配', '信息论·编码与压缩', '认知心理学·框架效应']],
  ['价值与情绪', /价值观|价值取向|人生意义|人生的意义|意义感|情绪|焦虑|迷茫|内耗|\b(?:emotions?|anxiety|meaning of life|personal values)\b/g,
    ['古代哲学·控制二分法', '现代哲学·存在先于本质', '脑科学·多巴胺奖赏回路']],
  ['跨文化与圈层', /跨文化|文化差异|圈层|亚文化|组织文化|团队文化|企业文化|\b(?:cross[ -]cultural|subcultures?|cultural differences|team culture)\b/g,
    ['人类学·他者视角', '社会网络学·网络密度与冗余', '历史学·路径依赖']],
  ['系统衰败', /衰败|衰退|衰落|熵增|续命|系统退化|系统崩溃|组织老化|\b(?:decay|entropy|system decline|systems? collapse)\b/g,
    ['熵与热力学·开放系统', '系统论·系统陷阱', '生理学·内稳态']],
];

module.exports = function recommend(question, modules) {
  const text = question.normalize('NFKC').toLowerCase();
  // Repeating the same keyword should not outweigh several distinct signals.
  const matches = routes.map(([topic, pattern, labels, economic]) => ({
    topic, labels, economic, score: new Set(text.match(pattern)).size,
  })).filter(r => r.score).sort((a, b) => b.score - a.score);
  const selected = matches.slice(0, 3);
  const models = [];
  function add(label) {
    const [module, name] = label.split('·');
    if (models.length < 6 && modules.get(module)?.has(name) && !models.some(m => m.module === module)) {
      models.push({ module, name });
    }
  }
  // Interleave the matches so each topic gets a perspective before filling the remaining slots.
  for (const r of selected) add(r.labels[0]);
  if (economicTerms.test(text) || matches.some(r => r.economic)) add(structure);
  for (let i = 1; i < 3; i++) {
    for (const r of selected) add(r.labels[i]);
  }
  if (models.length < 3) fallback.forEach(add);
  return { topics: selected.map(r => r.topic), models };
};
