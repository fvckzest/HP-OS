// Run from the repository root. Check simple inline Markdown links and pnpm commands offline.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const read = path => readFileSync(path, 'utf8');
const pkg = JSON.parse(read('package.json'));
const hp = pkg.name === 'hpos';
const hub = hp ? '42c13b64432b809dba34d2cddcbe25c7' : '42e13b64432b81a0a6aee4e070650664';
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0').filter(path => path.endsWith('.md') && !path.startsWith('content/') && existsSync(path));
const fail = (file, message) => {
  console.error(file + ': ' + message);
  process.exitCode = 1;
};
const anchors = new Map();
function headings(path) {
  if (!anchors.has(path)) {
    const ids = new Set();
    for (const [, title] of read(path).matchAll(/^#{1,6} +(.+)$/gm)) {
      const base = title.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-');
      let id = base;
      for (let n = 1; ids.has(id); n++) id = base + '-' + n;
      ids.add(id);
    }
    anchors.set(path, ids);
  }
  return anchors.get(path);
}

const version = pkg.packageManager.split('+')[0].replace('@', ' ');
if (!read('README.md').includes(version)) fail('README.md', 'Expected ' + version);
for (const file of ['README.md', 'AGENTS.md']) {
  const body = read(file);
  for (const required of ['https://app.notion.com/p/' + hub, 'node scripts/check-docs.mjs']) {
    if (!body.includes(required)) fail(file, 'Missing ' + required);
  }
}

let links = 0;
for (const file of files) {
  const body = read(file);
  for (const [, url] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:[a-z]+:|\/)/i.test(url)) continue;
    const [target, fragment] = url.split('#');
    const path = target ? join(dirname(file), decodeURIComponent(target)) : file;
    links++;
    if (!existsSync(path)) fail(file, 'Missing ' + url);
    else if (fragment && path.endsWith('.md') && !headings(path).has(decodeURIComponent(fragment))) {
      fail(file, 'Unknown heading ' + url);
    }
  }
  for (const [, dir, command] of body.matchAll(/(?:^|`)pnpm (?:--dir (web) )?(?:run )?([\w:-]+)/gm)) {
    if (['install', 'audit'].includes(command)) continue;
    const manifest = dir ? JSON.parse(read(dir + '/package.json')) : pkg;
    if (!Object.hasOwn(manifest.scripts, command)) fail(file, 'Unknown command ' + command);
  }
}
console.log('Checked ' + files.length + ' documentation files and ' + links + ' local links. Review Notion and behavior separately.');
