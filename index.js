'use strict';

const fs = require('fs');
const path = require('path');
const createEngine = require('./bin/engine');
const loadExtensions = require('./bin/extensions');
const { parseReport } = require('./bin/check-output');
const readCatalog = require('./bin/catalog');

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

// Own this snapshot so that loading the SDK never freezes a caller's JSON import.
const snapshot = freeze(JSON.parse(fs.readFileSync(path.join(__dirname, 'data/models.json'), 'utf8')));

function createLibrary(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options) ||
      Object.keys(options).some(key => key !== 'extensions')) {
    throw new TypeError('createLibrary 只接受包含可选 extensions 数组的配置对象');
  }
  const { extensions = [] } = options;
  const added = loadExtensions(snapshot.models, extensions);
  const models = added.length ? freeze(snapshot.models.concat(added)) : snapshot.models;
  let modules;
  function checkReport(markdown) {
    if (typeof markdown !== 'string') throw new TypeError('报告必须是 Markdown 字符串');
    if (!modules) {
      // Use the same short and full discipline aliases as the CLI.
      modules = readCatalog().modules;
      for (const model of added) {
        if (!modules.has(model.discipline)) modules.set(model.discipline, new Map());
        modules.get(model.discipline).set(model.name, model);
      }
    }
    return parseReport(markdown, modules);
  }
  return Object.freeze({ version: snapshot.library_version, models, ...createEngine(models), checkReport });
}

exports.createLibrary = createLibrary;
