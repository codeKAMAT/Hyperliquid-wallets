// Fails the build when the JavaScript a first visit downloads grows past its budget.
//
// "First visit" means the <script> tags in dist/index.html: the runtime, the shared chunk and
// the entry. Every route downloads them before it can render, so they decide time to first
// paint on a slow phone. Route chunks load later and are reported, not budgeted.
//
// Run after `npm run build`. Raise a budget only in the same change that explains why, and
// record the reason in docs/adr/0009-route-level-code-splitting.md.
import { appendFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET = { rawKB: 1860, gzipKB: 530 };

const dist = new URL('../dist/', import.meta.url).pathname;
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const initial = [...html.matchAll(/<script[^>]*\ssrc="([^"]+\.js)"/g)].map((m) => m[1]);
if (initial.length === 0) {
  console.error('No <script src> tags in dist/index.html. Run the web build first.');
  process.exit(1);
}

const kb = (bytes) => Math.round(bytes / 1024);
const measure = (path) => {
  const bytes = readFileSync(join(dist, path));
  return { path, raw: bytes.length, gzip: gzipSync(bytes, { level: 9 }).length };
};

const files = initial.map(measure);
const total = files.reduce((a, f) => ({ raw: a.raw + f.raw, gzip: a.gzip + f.gzip }), { raw: 0, gzip: 0 });

const jsDir = join(dist, '_expo/static/js/web');
const chunks = readdirSync(jsDir).filter((f) => f.endsWith('.js'));
const lazy = chunks.length - files.length;
const largestLazy = chunks
  .filter((f) => !initial.some((p) => p.endsWith(f)))
  .map((f) => ({ f, size: statSync(join(jsDir, f)).size }))
  .sort((a, b) => b.size - a.size)[0];

const over = [];
if (kb(total.raw) > BUDGET.rawKB) over.push(`raw ${kb(total.raw)} KB > ${BUDGET.rawKB} KB`);
if (kb(total.gzip) > BUDGET.gzipKB) over.push(`gzip ${kb(total.gzip)} KB > ${BUDGET.gzipKB} KB`);

const lines = [
  '### First-visit JavaScript',
  '',
  '| File | Raw | Gzip |',
  '|---|---:|---:|',
  ...files.map((f) => `| \`${f.path.split('/').pop()}\` | ${kb(f.raw)} KB | ${kb(f.gzip)} KB |`),
  `| **Total** (budget ${BUDGET.rawKB} / ${BUDGET.gzipKB} KB) | **${kb(total.raw)} KB** | **${kb(total.gzip)} KB** |`,
  '',
  `${lazy} more chunks load on demand${largestLazy ? `; the largest is \`${largestLazy.f}\` at ${kb(largestLazy.size)} KB` : ''}.`,
  '',
  over.length ? `**Over budget:** ${over.join(', ')}.` : 'Within budget.',
];
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
if (over.length) process.exit(1);
