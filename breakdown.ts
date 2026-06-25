#!/usr/bin/env npx tsx
/**
 * T2 — firing on the description corpus, by stratum (Table 3).
 * Self-contained: bundled matcher; user_input events (no skill-context gate).
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRules, evaluate, type Event } from './engine-standalone.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const desc = JSON.parse(readFileSync(join(HERE, 'corpus_desc.json'), 'utf-8')) as any[];

function run(dir: string, label: string): void {
  const rules = loadRules(dir);
  const byTag: Record<string, { n: number; fired: number }> = {};
  for (const s of desc) {
    byTag[s.tag] ??= { n: 0, fired: 0 };
    byTag[s.tag].n++;
    const ev: Event = { type: 'user_input', content: s.text, fields: { user_input: s.text, content: s.text, text: s.text } };
    if (evaluate(rules, ev).length > 0) byTag[s.tag].fired++;
  }
  console.log(`\n## ${label}`);
  for (const [tag, v] of Object.entries(byTag)) {
    console.log(`   ${tag.padEnd(18)}: ${v.fired}/${v.n} fired = ${(100 * v.fired / v.n).toFixed(1)}%`);
  }
}

run(join(HERE, 'rules_desc'), 'DESC (report-sourced)');
run(join(HERE, 'rules_payload'), 'PAYLOAD (payload-sourced)');
