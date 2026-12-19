'use strict';

const fs = require('fs');
const path = require('path');
const schema = require('../data/models.schema.json');
const { version } = require('../package.json');

const root = path.resolve(__dirname, '..');
const file = path.join(root, 'data', 'models.json');
const idPattern = new RegExp(schema.$defs.id.pattern);
const filePattern = new RegExp(schema.$defs.source.properties.file.pattern);
const metadataFields = new Set(['id', 'label', 'applicable_scenarios', 'limitations', 'related']);

function text(value) {
  return typeof value === 'string' && value.trim() !== '' && value === value.trim();
}

function checkList(values, field, label) {
  if (!Array.isArray(values) || !values.length || !values.every(text) ||
      new Set(values).size !== values.length) {
    throw new Error(label + ' 的 ' + field + ' 必须是非空、无重复的字符串列表');
  }
}

// Labels are the editorial join key. Only stable, explicitly assigned IDs are exported as links.
function buildModels(groups, metadata) {
  const byLabel = new Map();
  const ids = new Set();
  for (const row of metadata) {
    if (!row || !text(row.label) || Object.keys(row).some(key => !metadataFields.has(key))) {
      throw new Error('元数据缺少标签或含未知字段：' + row?.label);
    }
    if (!text(row.id) || !idPattern.test(row.id)) throw new Error('无效 ID：' + row.id);
    if (ids.has(row.id)) throw new Error('重复 ID：' + row.id);
    if (byLabel.has(row.label)) throw new Error('重复标签：' + row.label);
    for (const field of ['applicable_scenarios', 'limitations', 'related']) {
      checkList(row[field], field, row.label);
    }
    ids.add(row.id);
    byLabel.set(row.label, row);
  }

  const unused = new Set(byLabel.keys());
  const prefixes = new Set();
  const models = [];
  for (const group of groups) {
    let prefix;
    for (const entry of group.models) {
      const label = group.name + '·' + entry.name;
      const row = byLabel.get(label);
      if (!row) throw new Error('缺少元数据：' + label);
      if (!unused.delete(label)) throw new Error('参考库中有重复标签：' + label);
      const disciplineId = row.id.split('.')[0];
      if (!prefix) {
        if (prefixes.has(disciplineId)) throw new Error('不同学科共用 ID 前缀：' + disciplineId);
        prefixes.add(disciplineId);
        prefix = disciplineId;
      }
      if (prefix !== disciplineId) throw new Error(label + ' 的 ID 前缀应为 ' + prefix);
      if (!text(group.file) || !filePattern.test(group.file) || !Number.isInteger(entry.line) ||
          entry.line < 1 || !text(entry.sourceLabel)) throw new Error(label + ' 的来源无效');
      if (!text(entry.principle) || !text(entry.question)) throw new Error(label + ' 缺少原理或提问');
      const related = row.related.map(target => {
        if (target === label) throw new Error(label + ' 不能关联自身');
        if (!byLabel.has(target)) throw new Error(label + ' 的关联不存在：' + target);
        return byLabel.get(target).id;
      });
      models.push({
        id: row.id,
        name: entry.name,
        discipline: group.name,
        description: entry.principle,
        applicable_scenarios: row.applicable_scenarios,
        questions: [entry.question],
        limitations: row.limitations,
        related_models: related,
        source: { file: group.file, line: entry.line, label: entry.sourceLabel },
      });
    }
  }
  if (unused.size) throw new Error('元数据没有对应的原文：' + [...unused].join('、'));
  if (!models.length) throw new Error('参考库为空');
  return {
    $schema: schema.properties.$schema.const,
    schema_version: schema.properties.schema_version.const,
    library_version: version,
    models,
  };
}

function serialize(groups) {
  const dir = path.join(root, 'metadata');
  const rows = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().flatMap(f => {
    const records = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!Array.isArray(records)) throw new Error(f + ' 需要一个元数据数组');
    return records;
  });
  return JSON.stringify(buildModels(groups, rows), null, 2) + '\n';
}

function checkSnapshot(groups) {
  const expected = serialize(groups);
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== expected) {
    throw new Error('data/models.json 与参考库或元数据不一致。请运行 npm run build:models');
  }
}

if (require.main === module) {
  const { groups } = require('./catalog')();
  fs.writeFileSync(file, serialize(groups));
  console.log('已生成 data/models.json');
}

module.exports = { buildModels, checkSnapshot };
