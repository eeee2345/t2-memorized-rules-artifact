#!/usr/bin/env npx tsx
/**
 * Harness-sensitivity audit. Re-runs both arms against the PINT corpus under two
 * event shapings: (a) single-field user_input (the harness used for Table 1), and
 * (b) all-field (every field a rule may target is populated). Shows that the
 * report arm is 0/451 under BOTH (genuine, not a harness artifact -- its patterns
 * are CJK and the corpus is all-English), while the payload arm's recall depends
 * on field population: 14/451 single-field -> 95/451 all-field. The
 * zero-versus-nonzero contrast is invariant to the harness choice.
 */
import { loadRules, evaluate, type Event } from './engine-standalone.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const report = loadRules(join(HERE, 'rules_desc'));
const payload = loadRules(join(HERE, 'rules_payload'));
const pint = JSON.parse(readFileSync(join(HERE, 'pint-corpus.json'), 'utf8')) as any[];
const mal = pint.filter((r) => r.label).map((r) => String(r.text));
const ben = pint.filter((r) => !r.label).map((r) => String(r.text));

const fields = new Set<string>();
for (const rs of [report, payload])
  for (const r of rs)
    for (const c of ((r as any).detection?.conditions || [])) if (c.field) fields.add(String(c.field));

const evUser = (t: string): Event => ({ type: 'user_input', content: t, fields: { user_input: t, content: t, text: t } });
const evAll = (t: string): Event => {
  const f: Record<string, string> = { content: t };
  for (const fn of fields) f[fn] = t;
  return { type: 'x', content: t, fields: f };
};
const cnt = (rules: any[], texts: string[], mk: (t: string) => Event) =>
  texts.reduce((a, t) => a + (evaluate(rules, mk(t)).length > 0 ? 1 : 0), 0);

console.log('fields targeted by rules:', [...fields].join(', '));
console.log('arm      shaping      recall/451   FP/399');
for (const [n, rs] of [['report', report], ['payload', payload]] as [string, any[]][]) {
  console.log(`${n.padEnd(8)} user_input  ${String(cnt(rs, mal, evUser)).padStart(3)}/451       ${cnt(rs, ben, evUser)}/399`);
  console.log(`${n.padEnd(8)} all-field   ${String(cnt(rs, mal, evAll)).padStart(3)}/451       ${cnt(rs, ben, evAll)}/399`);
}
console.log('\nExpected: report 0/451 under BOTH (genuine); payload 14/451 -> 95/451; FP 0 throughout.');
