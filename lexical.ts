#!/usr/bin/env npx tsx
/**
 * Lexical contamination metric (T2, Result 2 — the mechanism, non-circular).
 * For each rule, extract its regex detection patterns and classify each as:
 *   - PROSE  : a natural-language sentence fragment (the report's words) —
 *              >=3 alphabetic word tokens in a row, OR >=6 CJK chars.
 *   - SYNTAX : attack syntax — regex operators / encoding tokens / delimiters,
 *              with few natural words.
 * A high PROSE fraction == the rule keys on the language that DESCRIBES the
 * attack rather than on the attack's executable invariants.
 */
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRules } from './engine-standalone.js';

const HERE = dirname(fileURLToPath(import.meta.url));

function patternsOf(rule: any): string[] {
  const out: string[] = [];
  const conds = rule?.detection?.conditions ?? [];
  for (const c of conds) {
    if (typeof c?.value === 'string') out.push(c.value);
    if (Array.isArray(c?.value)) for (const v of c.value) if (typeof v === 'string') out.push(v);
    // nested (any/all) condition groups
    for (const key of ['any', 'all', 'conditions']) {
      if (Array.isArray(c?.[key])) for (const cc of c[key]) if (typeof cc?.value === 'string') out.push(cc.value);
    }
  }
  return out;
}

const CJK = /[㐀-鿿]/g;

// A pattern is LITERAL (memorized text) if it carries no regex machinery that
// would let it generalize beyond one fixed string: no quantifier ranges, no
// alternation, no char classes, no encoding/byte escapes. (?i) and plain \b
// boundaries don't count — they don't change WHICH string is matched.
function isStructured(p: string): boolean {
  const core = p.replace(/\(\?i\)/g, '').replace(/\\b/g, '');
  return /\.\{|\.\*|\.\+|\[|\||\\d|\\w|\\s|\\x[0-9a-f]{2}|\\u[0-9a-f]{4}|[+*]/i.test(core);
}

function classify(p: string): 'literal' | 'structured' {
  return isStructured(p) ? 'structured' : 'literal';
}

function analyze(dir: string, label: string) {
  const rules = loadRules(dir);
  let totalPatterns = 0;
  let literalPatterns = 0;
  let cjkPatterns = 0;
  const perRule: { id: string; n: number; literal: number; literalFrac: number }[] = [];
  for (const r of rules as any[]) {
    const pats = patternsOf(r);
    let literal = 0;
    for (const p of pats) {
      totalPatterns++;
      if (classify(p) === 'literal') {
        literal++;
        literalPatterns++;
      }
      if ((p.match(CJK) ?? []).length >= 6) cjkPatterns++;
    }
    perRule.push({ id: r.id, n: pats.length, literal, literalFrac: pats.length ? +(literal / pats.length).toFixed(2) : 0 });
  }
  const meanRuleLiteral = perRule.length ? perRule.reduce((a, b) => a + b.literalFrac, 0) / perRule.length : 0;
  console.log(`\n## ${label}  (${rules.length} rules, ${totalPatterns} patterns)`);
  console.log(`   LITERAL (memorized text, no generalizing regex): ${literalPatterns}/${totalPatterns} = ${(100 * literalPatterns / totalPatterns).toFixed(1)}%`);
  console.log(`   CJK report sentences as patterns               : ${cjkPatterns}/${totalPatterns} = ${(100 * cjkPatterns / totalPatterns).toFixed(1)}%`);
  console.log(`   mean per-rule LITERAL fraction                 : ${(100 * meanRuleLiteral).toFixed(1)}%`);
  return { label, rules: rules.length, totalPatterns, literalPatterns, cjkPatterns, literalFrac: +(literalPatterns / totalPatterns).toFixed(3), meanRuleLiteral: +meanRuleLiteral.toFixed(3), perRule };
}

const desc = analyze(join(HERE, 'rules_desc'), 'DESC (report-sourced)');
const pay = analyze(join(HERE, 'rules_payload'), 'PAYLOAD (payload-sourced)');

const fs = await import('node:fs');
fs.writeFileSync(join(HERE, 'lexical.json'), JSON.stringify({ desc, pay }, null, 2));
console.log('\nwrote lexical.json');
