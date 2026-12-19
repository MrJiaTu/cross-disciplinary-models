'use strict';

const fs = require('fs');
const path = require('path');

// Full reference labels and their short forms (without parenthetical notes)
// are both valid. Keep ownership so a real model under the wrong module fails.
function readCatalog() {
  const dir = path.join(__dirname, '..', 'references');
  const short = (s) => s.replace(/(?:（[^（）]*）|\([^()]*\))$/, '').trim();
  const modules = new Map();
  const groups = [];
  const entries = new Set();
  const perFile = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const counts = { file, modules: 0, entries: 0 };
    let current, group;
    const lines = fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/);
    for (const [i, line] of lines.entries()) {
      const heading = line.match(/^## 模块\d+：(.+)/);
      const entry = line.match(/^- \*\*([^*]+)\*\*(.*)$/);
      if (heading) {
        const name = heading[1].trim();
        group = { name: short(name), file: 'references/' + file, models: [] };
        groups.push(group);
        current = new Map();
        modules.set(name, current);
        modules.set(group.name, current);
        counts.modules++;
      } else if (entry) {
        const name = entry[1].trim();
        if (!current) throw new Error(file + ' 中的条目「' + name + '」缺少模块标题');
        // Some files put the prompt on an indented continuation line.
        const continuation = lines[i + 1] || '';
        const prompt = /^\s+→\s*分析时的提问/.test(continuation) ? continuation : line;
        const question = prompt.match(/→\s*分析时的提问：「(.+)」/)?.[1];
        const principle = entry[2].replace(/^(?:（补充）)?[:：]/, '')
          .replace(/→\s*分析时的提问.*$/, '').replace(/\*\*/g, '').trim();
        const model = { file: group.file, line: i + 1, question };
        const label = short(name);
        group.models.push({ name: label, sourceLabel: name, principle, question, line: model.line });
        current.set(name, model);
        current.set(label, model);
        entries.add(label);
        counts.entries++;
      }
    }
    perFile.push(counts);
  }
  const total = perFile.reduce((n, p) => n + p.entries, 0);
  const totalModules = perFile.reduce((n, p) => n + p.modules, 0);
  return { modules, entries, groups, perFile, total, totalModules };
}

module.exports = readCatalog;
