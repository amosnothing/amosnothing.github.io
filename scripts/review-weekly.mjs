// Read-only: a maintainer records the digest only after reviewing the issue.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { files } from './prepare-site.mjs';

export function compareIssues(roadmap, issues) {
  const reviewed = new Map();
  for (const [, digest, name] of roadmap.matchAll(/^([a-f0-9]{64})  (ai-weekly\/\d{4}-week\d{2}\.md)\r?$/gm)) {
    if (reviewed.has(name)) throw new Error(`重复登记周报 ${name}`);
    reviewed.set(name, digest);
  }
  const changes = [];
  for (const [file, source] of issues) {
    const content = source.replaceAll('\r\n', '\n');
    const hash = createHash('sha256').update(content).digest('hex');
    if (reviewed.get(file) !== hash) {
      const titles = [...content.matchAll(/^### (.+)$/gm)].map(match => match[1]);
      changes.push({ file, status: reviewed.has(file) ? '有变更' : '新增', hash, titles });
    }
    reviewed.delete(file);
  }
  for (const file of reviewed.keys()) changes.push({ file, status: '文件缺失', titles: [] });
  return changes;
}

async function main() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const log = await readFile(path.join(root, 'AI_CONTENT_ROADMAP.md'), 'utf8');
  const issues = new Map();
  for (const filename of await files(path.join(root, 'ai-weekly'))) {
    if (filename.endsWith('.md')) {
      issues.set(path.relative(root, filename).split(path.sep).join('/'), await readFile(filename, 'utf8'));
    }
  }
  const changes = compareIssues(log, issues);
  console.log(`共 ${issues.size} 期，待复查 ${changes.length} 期。未改动周报和复查记录。`);
  for (const { file, status, hash, titles } of changes) {
    console.log(`\n${status}  ${file}`);
    for (const title of titles) console.log(`- ${title}`);
    if (hash) console.log(`${hash}  ${file}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
