'use strict';

const schema = require('../extensions/extension.schema.json');
const namespacePattern = new RegExp(schema.properties.namespace.pattern);
const idPattern = new RegExp(schema.$defs.id.pattern);
const textPattern = new RegExp(schema.$defs.text.pattern);
const namePattern = new RegExp(schema.$defs.model.properties.name.pattern);
const disciplinePattern = new RegExp(schema.$defs.model.properties.discipline.pattern);

function checkFields(value, shape, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(path + ' 必须是对象');
  }
  for (const key of shape.required) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      throw new Error(path + ' 缺少字段 ' + key);
    }
  }
  for (const key of Object.keys(value)) {
    if (!Object.prototype.hasOwnProperty.call(shape.properties, key)) {
      throw new Error(path + ' 含未知字段 ' + key);
    }
  }
}

function checkString(value, pattern, path) {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(path + ' 必须是符合格式的非空字符串');
  }
}

function readList(values, pattern, path) {
  if (!Array.isArray(values) || !values.length) throw new Error(path + ' 必须是非空数组');
  for (const value of values) checkString(value, pattern, path);
  if (new Set(values).size !== values.length) throw new Error(path + ' 不能有重复项');
  return [...values];
}

// Match the search engine's treatment of case and full-width characters.
const normalize = value => value.normalize('NFKC').toLowerCase().trim();
const label = (discipline, name) => normalize(discipline) + '·' + normalize(name);

module.exports = function loadExtensions(builtins, extensions) {
  if (!Array.isArray(extensions)) throw new Error('extensions 必须是扩展包数组');
  if (!extensions.length) return [];
  // Each full discipline heading and its short form share one group in reports.
  const { modules } = require('./catalog')();
  const names = new Map(builtins.map(m => [modules.get(m.discipline), m.discipline]));
  const disciplines = new Map([...modules].map(([alias, group]) => [normalize(alias), names.get(group)]));
  const builtinIds = new Set(builtins.map(m => m.id));
  const namespaces = new Set(builtins.map(m => m.id.split('.')[0]));
  const labels = new Set();
  for (const m of builtins) {
    labels.add(label(m.discipline, m.name));
    if (m.source?.label) labels.add(label(m.discipline, m.source.label));
  }

  const added = [];
  for (const [i, pack] of extensions.entries()) {
    const path = 'extensions[' + i + ']';
    checkFields(pack, schema, path);
    for (const field of ['$schema', 'schema_version']) {
      const expected = schema.properties[field].const;
      if (pack[field] !== expected) throw new Error(path + '.' + field + ' 必须为 ' + expected);
    }
    const { namespace, models } = pack;
    checkString(namespace, namespacePattern, path + '.namespace');
    if (namespaces.has(namespace)) throw new Error(path + '.namespace 重复：' + namespace);
    namespaces.add(namespace);
    if (!Array.isArray(models) || !models.length) throw new Error(path + '.models 必须是非空数组');

    const localIds = new Set();
    for (const [j, row] of models.entries()) {
      const modelPath = path + '.models[' + j + ']';
      checkFields(row, schema.$defs.model, modelPath);
      const field = modelPath + '.';
      const { id, name, discipline, description } = row;
      checkString(id, idPattern, field + 'id');
      if (!id.startsWith(namespace + '.')) throw new Error(field + 'id 前缀必须与 namespace 一致');
      if (localIds.has(id)) throw new Error(field + 'id 重复：' + id);
      localIds.add(id);
      checkString(name, namePattern, field + 'name');
      checkString(discipline, disciplinePattern, field + 'discipline');
      checkString(description, textPattern, field + 'description');
      const canonical = disciplines.get(normalize(discipline));
      if (canonical && canonical !== discipline) {
        throw new Error(field + 'discipline 请统一使用学科名「' + canonical + '」');
      }
      disciplines.set(normalize(discipline), discipline);
      const key = label(discipline, name);
      if (labels.has(key)) {
        throw new Error(field + 'name 与同一 discipline 的名称或 source.label 重复：' + key);
      }
      labels.add(key);
      const model = { id, name, discipline, description };
      for (const key of ['applicable_scenarios', 'questions', 'limitations', 'related_models']) {
        const pattern = key === 'related_models' ? idPattern : textPattern;
        model[key] = readList(row[key], pattern, field + key);
      }
      model.source = { extension: namespace };
      added.push(model);
    }

    // Resolve forward references only after collecting the whole pack. Pack order is irrelevant.
    for (const { id, related_models } of models) {
      for (const target of related_models) {
        if (id === target) throw new Error(id + ' 的 related_models 不能引用自身');
        if (!localIds.has(target) && !builtinIds.has(target)) {
          throw new Error(id + ' 的 related_models 存在悬空或跨包引用：' + target);
        }
      }
    }
  }
  return added;
};
