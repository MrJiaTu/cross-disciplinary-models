'use strict';

const fs = require('fs');
const path = require('path');

// Full reference labels and their short forms (without parenthetical notes)
// are both valid. Keep ownership so a real model under the wrong module fails.
function readCatalog() {
  const dir = path.join(__dirname, '..', 'references');
  const short = (s) => s.replace(/（.*?）|\(.*?\)/g, '').trim();
  const modules = new Map();
  const entries = new Set();
  const perFile = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const counts = { file, modules: 0, entries: 0 };
    let current;
    const lines = fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/);
    for (const [i, line] of lines.entries()) {
      const heading = line.match(/^## 模块\d+：(.+)/);
      const entry = line.match(/^- \*\*([^*]+)\*\*/);
      if (heading) {
        const name = heading[1].trim();
        current = new Map();
        modules.set(name, current);
        modules.set(short(name), current);
        counts.modules++;
      } else if (entry) {
        const name = entry[1].trim();
        if (!current) throw new Error(file + ' 中的条目「' + name + '」缺少模块标题');
        // Some files put the prompt on an indented continuation line.
        const prompt = line.includes('分析时的提问') ? line : (lines[i + 1] || '');
        const question = prompt.match(/分析时的提问：「(.+)」/)?.[1];
        const model = { file: 'references/' + file, line: i + 1, question };
        current.set(name, model);
        current.set(short(name), model);
        entries.add(short(name));
        counts.entries++;
      }
    }
    perFile.push(counts);
  }
  const total = perFile.reduce((n, p) => n + p.entries, 0);
  const totalModules = perFile.reduce((n, p) => n + p.modules, 0);
  return { modules, entries, perFile, total, totalModules };
}

module.exports = readCatalog;
