'use strict';

// Validate the Chinese Markdown template. Leave content quality to human review.
const headings = ['结论直断', '关键假设', '矛盾定位', '结构层', '多模型透视',
  '交叉验证', '行动方案', '验证与对账', '本分析可能错在哪'];

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  // Date accepts some impossible days by rolling them into the next month.
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseReport(markdown, modules) {
  const problems = [];
  const sections = new Map();
  let section;
  let verdictTitle;
  let last = -1;
  let base;
  const lines = markdown.split(/\r?\n/);
  for (const [i, raw] of lines.entries()) {
    const text = raw.trim().replace(/\*\*/g, '');
    if (!text) continue;
    const date = text.match(/^基准日\s*[:：]\s*(\d{4}-\d{2}-\d{2})(?!\d)/);
    if (date && last === -1) base = date[1];
    const heading = text.match(/^##\s+([^\s（(]+)/);
    if (heading) {
      const name = heading[1];
      const index = headings.indexOf(name);
      section = undefined;
      if (index < 0) continue;
      if (name === '结论直断') verdictTitle = text;
      if (sections.has(name)) problems.push('第 ' + (i + 1) + ' 行：重复章节「' + name + '」');
      else if (index < last) problems.push('第 ' + (i + 1) + ' 行：章节顺序错误「' + name + '」');
      last = index;
      section = [];
      sections.set(name, section);
    } else if (section) {
      section.push({ text, line: i + 1 });
    }
  }

  if (!validDate(base)) problems.push('请在结论前写明有效的基准日（YYYY-MM-DD）');
  for (const name of headings) {
    if (name === '结构层' && !sections.has(name)) continue;
    if (!sections.get(name)?.length) problems.push('缺少章节或正文「' + name + '」');
  }

  const verdict = sections.get('结论直断');
  if (verdict) {
    const confidence = [verdictTitle, ...verdict.map((row) => row.text)].join('\n')
      .match(/置信度[ ：:约为是]*(\d+(?:\.\d+)?)(?![\d.])[ ]*([%％]?)/);
    if (!confidence || Number(confidence[1]) > (confidence[2] ? 100 : 1)) {
      problems.push('结论直断需要数值置信度（0–1 或 0%–100%）');
    }
  }

  const views = sections.get('多模型透视');
  if (views) {
    const groups = new Set();
    let count = 0;
    for (const { text, line } of views) {
      for (const match of text.matchAll(/【([^【】·]+)·([^【】]+)】/g)) {
        const group = modules.get(match[1].trim());
        if (!group || !group.has(match[2].trim())) {
          problems.push('第 ' + line + ' 行：请核对模块和条目原名 ' + match[0]);
        } else {
          groups.add(group);
        }
        count++;
      }
    }
    if (groups.size < 3 || count > 6) {
      problems.push('多模型透视需要 3–6 个【模块名·条目名】标签，覆盖至少 3 个模块');
    }
  }

  const checkpoints = [];
  const reviews = sections.get('验证与对账');
  if (reviews) {
    const marker = /^(?:[-*+]|\d+[.)、])\s+/;
    const items = reviews.filter(({ text }) => marker.test(text));
    if (items.length < 2) problems.push('验证与对账至少需要 2 个列表项，每项一行');
    for (const { text, line } of items) {
      const dates = text.match(/\b\d{4}-\d{2}-\d{2}\b/g);
      if (!dates || !dates.every(validDate)) problems.push('第 ' + line + ' 行：对账日期缺失或无效（YYYY-MM-DD）');
      else if (validDate(base) && dates[0] < base) problems.push('第 ' + line + ' 行：对账日期早于基准日');
      else checkpoints.push({ due: dates[0], text: text.replace(marker, '') });
    }
  }
  const title = markdown.match(/^#[ \t]+(.+)$/m)?.[1].trim() || '';
  return { problems, base, title, verdict: verdict?.map(row => row.text).join(' '), checkpoints };
}

module.exports = { parseReport, validDate };
