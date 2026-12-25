// Writes src/names.js from the game itself, so that server and game judge names alike.
// node tools/names.mjs <web/index.html or s4.js>          node tools/names.mjs --check <file>: only compares
import fs from 'node:fs';
const check = process.argv[2] === '--check', file = process.argv[check ? 3 : 2];
function cut(text) {
  const L = text.split(/\r?\n/), a = L.findIndex(l => l.startsWith('const WL=[')), b = L.findIndex((l, i) => i > a && l.startsWith('function cleanName('));
  if (a < 0 || b < 0) throw new Error('the name filter is not where it was in the game');
  return '// Made by tools/names.mjs from the game. Do not edit here: change the game, then run the tool.\n' +
    '// The word lists are encoded so that nobody has to read them: each letter XOR 7, then base64.\n' +
    L.slice(a, b + 1).join('\n') + '\nexport { cleanName, badChunk };\n';
}
const out = new URL('../src/names.js', import.meta.url), now = cut(fs.readFileSync(file, 'utf8'));
if (check) { const same = fs.readFileSync(out, 'utf8') === now; console.log(same ? 'names.js is up to date' : 'names.js differs from the game: run tools/names.mjs'); process.exit(same ? 0 : 1); }
fs.writeFileSync(out, now); console.log('written');
