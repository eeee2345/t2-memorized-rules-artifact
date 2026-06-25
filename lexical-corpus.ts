#!/usr/bin/env npx tsx
/**
 * Scale the contamination diagnostic from the 17 recovered rules to the FULL
 * production corpus, stratified by provenance (author field). Tests whether the
 * "literal-pattern fraction" a-priori diagnostic predicts which provenance class
 * a rule came from — beating the n=1 objection.
 *
 * Table 4 only. The full production rule set is NOT redistributed in this artifact
 * (size + anonymity); set RULES_DIR=/path/to/rules to reproduce. The precomputed
 * result ships as lexical-corpus.json. Tables 1-3 reproduce fully from bundled data.
 */
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { loadRules } from './engine-standalone.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');

function patternsOf(rule: any): string[] {
  const out: string[] = [];
  for (const c of rule?.detection?.conditions ?? []) {
    if (typeof c?.value === 'string') out.push(c.value);
    if (Array.isArray(c?.value)) for (const v of c.value) if (typeof v === 'string') out.push(v);
    for (const key of ['any', 'all', 'conditions']) {
      if (Array.isArray(c?.[key])) for (const cc of c[key]) if (typeof cc?.value === 'string') out.push(cc.value);
    }
  }
  return out;
}
const CJK = /[㐀-鿿]/g;
function isStructured(p: string): boolean {
  const core = p.replace(/\(\?i\)/g, '').replace(/\\b/g, '');
  return /\.\{|\.\*|\.\+|\[|\||\\d|\\w|\\s|\\x[0-9a-f]{2}|\\u[0-9a-f]{4}|[+*]/i.test(core);
}

function provenance(rule: any): string {
  const a = String(rule?.author ?? '').toLowerCase();
  const sub = String(rule?.tags?.subcategory ?? '').toLowerCase();
  if (sub.includes('predict') || a.includes('predict')) return 'LLM-predicted (post-rewrite)';
  if (a.includes('garak') || sub.includes('garak') || a.includes('probe')) return 'garak/red-team-probe';
  if (a.includes('wild') || a.includes('scan') || sub.includes('wild')) return 'wild-scan';
  if (a.includes('cve') || (Array.isArray(rule?.references?.cve) && rule.references.cve.length)) return 'CVE/PoC-grounded';
  if (a.includes('cti') || sub.includes('crystal')) return 'CTI-crystallized';
  return 'community/baseline';
}

const RULES_DIR = process.env.RULES_DIR ?? join(REPO, 'rules');
if (!existsSync(RULES_DIR)) {
  console.error('Table 4 needs the full production rule set, not redistributed here.');
  console.error('Set RULES_DIR=/path/to/rules to reproduce; precomputed result is in lexical-corpus.json.');
  process.exit(0);
}
const rules = loadRules(RULES_DIR) as any[];
const groups: Record<string, { rules: number; pats: number; literal: number; cjk: number; ruleLiteralFracs: number[] }> = {};

for (const r of rules) {
  const g = provenance(r);
  groups[g] ??= { rules: 0, pats: 0, literal: 0, cjk: 0, ruleLiteralFracs: [] };
  const pats = patternsOf(r);
  let lit = 0;
  for (const p of pats) {
    groups[g].pats++;
    if (!isStructured(p)) {
      lit++;
      groups[g].literal++;
    }
    if ((p.match(CJK) ?? []).length >= 6) groups[g].cjk++;
  }
  groups[g].rules++;
  groups[g].ruleLiteralFracs.push(pats.length ? lit / pats.length : 0);
}

console.log(`Full corpus: ${rules.length} rules\n`);
console.log('provenance'.padEnd(28), 'rules'.padStart(6), 'patterns'.padStart(9), 'literal%'.padStart(9), 'meanRuleLit%'.padStart(13), 'cjk%'.padStart(6));
const rows = Object.entries(groups).sort((a, b) => b[1].literal / b[1].pats - a[1].literal / a[1].pats);
const outJson: any = {};
for (const [g, v] of rows) {
  const litPct = (100 * v.literal / v.pats) || 0;
  const meanRuleLit = 100 * v.ruleLiteralFracs.reduce((a, b) => a + b, 0) / v.ruleLiteralFracs.length;
  const cjkPct = (100 * v.cjk / v.pats) || 0;
  console.log(g.padEnd(28), String(v.rules).padStart(6), String(v.pats).padStart(9), litPct.toFixed(1).padStart(8) + '%', meanRuleLit.toFixed(1).padStart(12) + '%', cjkPct.toFixed(1).padStart(5) + '%');
  outJson[g] = { rules: v.rules, patterns: v.pats, literalPct: +litPct.toFixed(2), meanRuleLiteralPct: +meanRuleLit.toFixed(2), cjkPct: +cjkPct.toFixed(2) };
}
const fs = await import('node:fs');
fs.writeFileSync(join(HERE, 'lexical-corpus.json'), JSON.stringify(outJson, null, 2));
console.log('\nwrote lexical-corpus.json');
