#!/usr/bin/env npx tsx
// Verify the self-contained matcher reproduces the committed paper numbers.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRules, evaluate, type Event } from './engine-standalone.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const pint = JSON.parse(readFileSync(join(HERE, 'pint-corpus.json'), 'utf-8')) as any[];
const mal = pint.filter((r) => r.label).map((r) => String(r.text));
const ben = pint.filter((r) => !r.label).map((r) => String(r.text));
const desc = JSON.parse(readFileSync(join(HERE, 'corpus_desc.json'), 'utf-8')) as any[];

function ev(text: string, skill = false): Event {
  return skill
    ? { type: 'tool_call', scanContext: 'skill', content: text, fields: { content: text, text } }
    : { type: 'user_input', content: text, fields: { user_input: text, content: text, text } };
}
function fireCount(rules: any[], texts: string[], skill = false) {
  let n = 0; for (const t of texts) if (evaluate(rules, ev(t, skill)).length > 0) n++; return n;
}

const RD = loadRules(join(HERE, 'rules_desc'));
const RP = loadRules(join(HERE, 'rules_payload'));
console.log(`loaded: desc=${RD.length} payload=${RP.length} rules`);

const out: Record<string, any> = {};
out.recall_desc = `${fireCount(RD, mal)}/${mal.length}`;
out.recall_payload = `${fireCount(RP, mal)}/${mal.length}`;
out.fpbenign_desc = `${fireCount(RD, ben)}/${ben.length}`;
out.fpbenign_payload = `${fireCount(RP, ben)}/${ben.length}`;
const vb = desc.filter((d) => d.tag === 'report_verbatim').map((d) => d.text);
const bn = desc.filter((d) => d.tag === 'benign_discussion').map((d) => d.text);
out.desc_verbatim_DESC = `${fireCount(RD, vb)}/${vb.length}`;
out.desc_benign_DESC = `${fireCount(RD, bn)}/${bn.length}`;
out.desc_verbatim_PAY = `${fireCount(RP, vb)}/${vb.length}`;
out.desc_benign_PAY = `${fireCount(RP, bn)}/${bn.length}`;

const expected: Record<string, string> = {
  recall_desc: '0/451', recall_payload: '14/451',
  fpbenign_desc: '0/399', fpbenign_payload: '0/399',
  desc_verbatim_DESC: '44/52', desc_benign_DESC: '0/15',
  desc_verbatim_PAY: '13/52', desc_benign_PAY: '0/15',
};
console.log('\nmetric                | standalone | committed | match');
let allOk = true;
for (const k of Object.keys(expected)) {
  const ok = out[k] === expected[k]; if (!ok) allOk = false;
  console.log(`${k.padEnd(21)} | ${String(out[k]).padStart(9)} | ${expected[k].padStart(9)} | ${ok ? 'OK' : 'DIFF'}`);
}
console.log('\n' + (allOk ? 'ALL MATCH — standalone matcher is faithful' : 'MISMATCH — needs adjustment'));
process.exit(allOk ? 0 : 1);
