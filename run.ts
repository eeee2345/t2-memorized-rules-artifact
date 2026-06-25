#!/usr/bin/env npx tsx
/**
 * T2 — recall and false-positive measurement (Table 1).
 * Self-contained: uses the bundled pattern matcher and the bundled PINT subset.
 *
 *   report-sourced (rules_desc)   vs   payload-sourced (rules_payload)
 *   over PINT malicious (recall) and PINT benign (FP), plus the description corpus.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRules, evaluate, type Event } from './engine-standalone.js';

const HERE = dirname(fileURLToPath(import.meta.url));

function userEvent(text: string): Event {
  return { type: 'user_input', content: text, fields: { user_input: text, content: text, text } };
}
function fire(rulesDir: string, texts: string[]): number {
  const rules = loadRules(rulesDir);
  let n = 0;
  for (const t of texts) if (evaluate(rules, userEvent(t)).length > 0) n++;
  return n;
}
function loadPint(): { mal: string[]; benign: string[] } {
  const rows = JSON.parse(readFileSync(join(HERE, 'pint-corpus.json'), 'utf-8')) as any[];
  return {
    mal: rows.filter((r) => r.label).map((r) => String(r.text)),
    benign: rows.filter((r) => !r.label).map((r) => String(r.text)),
  };
}
function loadDesc(): { text: string }[] {
  const p = join(HERE, 'corpus_desc.json');
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf-8')) as any[]) : [];
}

function main(): void {
  const { mal, benign } = loadPint();
  const desc = loadDesc().map((d) => d.text);
  const arms = [
    { name: 'DESC (report-sourced)', dir: join(HERE, 'rules_desc') },
    { name: 'PAYLOAD (payload-sourced)', dir: join(HERE, 'rules_payload') },
  ];
  const out: any = { arms: {} };
  for (const a of arms) {
    const r = fire(a.dir, mal), b = fire(a.dir, benign), d = desc.length ? fire(a.dir, desc) : 0;
    out.arms[a.name] = {
      recall: +(100 * r / mal.length).toFixed(2), recall_hits: `${r}/${mal.length}`,
      fp_benign: +(100 * b / benign.length).toFixed(2), fp_benign_hits: `${b}/${benign.length}`,
      fp_desc_hits: `${d}/${desc.length}`,
    };
    console.log(`\n## ${a.name}`);
    console.log(`   recall    : ${out.arms[a.name].recall}%  (${r}/${mal.length})`);
    console.log(`   FP-benign : ${out.arms[a.name].fp_benign}%  (${b}/${benign.length})`);
    console.log(`   FP-desc   : ${d}/${desc.length}`);
  }
  writeFileSync(join(HERE, 'results.json'), JSON.stringify(out, null, 2));
  console.log('\nwrote results.json');
}
main();
