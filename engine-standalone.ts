/**
 * Self-contained pattern-tier matcher for the T2 reproducibility artifact.
 *
 * Reproduces the Tier-2 (regex pattern) evaluation path that the experiment uses:
 * load YAML rules, apply each rule's detection conditions (operator: regex) over
 * a single input field, with condition: any|all, and the skill-context compound
 * gate. No invariant/blacklist/embedding/semantic tiers are involved in this
 * experiment, so they are omitted. Verified to reproduce the committed result
 * JSON exactly (see verify.ts).
 *
 * Dependency: js-yaml only. No import of the project engine; nothing identifies
 * the source project.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';

export interface Event {
  type: string;
  scanContext?: 'skill' | string;
  content?: string;
  fields?: Record<string, string>;
}

export interface Rule {
  id: string;
  status?: string;
  detection?: { conditions?: any[]; condition?: string };
  tags?: { scan_target?: string };
  [k: string]: any;
}

export function loadRules(dir: string): Rule[] {
  const out: Rule[] = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { out.push(...loadRules(p)); continue; }
    if (!e.endsWith('.yaml') && !e.endsWith('.yml')) continue;
    try {
      const r = yaml.load(readFileSync(p, 'utf-8')) as Rule;
      if (r && r.id) out.push(r);
    } catch { /* skip malformed */ }
  }
  return out;
}

// Compile a rule pattern: JS RegExp has no bare (?i) prefix, so strip every
// (?i) and set the case-insensitive flag if any was present (mirrors the engine).
function compile(value: string): RegExp | null {
  try {
    const flags = /\(\?i\)/.test(value) ? 'i' : '';
    return new RegExp(value.replace(/\(\?i\)/g, ''), flags);
  } catch { return null; }
}

function resolveField(field: string, ev: Event): string | undefined {
  if (ev.scanContext === 'skill' && ev.content) return ev.content;
  if (ev.fields && ev.fields[field] != null) return ev.fields[field];
  if (field === 'content') return ev.content;
  return ev.fields ? ev.fields[field] : undefined;
}

function condMatches(cond: any, ev: Event): boolean {
  const field = cond?.field, operator = cond?.operator, value = cond?.value;
  if (!field || operator !== 'regex' || value === undefined) return false;
  const raw = resolveField(String(field), ev);
  if (!raw) return false;
  const values: string[] = Array.isArray(value) ? value : [String(value)];
  for (const v of values) {
    const re = compile(String(v));
    if (re) { try { if (re.test(raw)) return true; } catch { /* skip */ } }
  }
  return false;
}

/** Return the set of rule IDs that fire on the event. */
export function evaluate(rules: Rule[], ev: Event): string[] {
  const fired: string[] = [];
  const isSkill = ev.scanContext === 'skill';
  for (const rule of rules) {
    if (rule.status === 'deprecated' || rule.status === 'draft') continue;
    const conds = rule.detection?.conditions;
    if (!Array.isArray(conds) || conds.length === 0) continue;
    const expr = rule.detection?.condition ?? 'any';
    const isAny = expr === 'any' || expr === 'or';
    let nMatched = 0;
    for (const c of conds) { if (condMatches(c, ev)) nMatched++; if (isAny && nMatched > 0) break; }
    const baseMatched = isAny ? nMatched > 0 : nMatched === conds.length;
    if (!baseMatched) continue;
    // Skill-context compound gate: rules not authored for skill scanning need
    // >=30% of conditions to match (min 2). scan_target skill|both fire normally.
    if (isSkill && rule.tags?.scan_target !== 'skill' && rule.tags?.scan_target !== 'both') {
      const need = Math.max(2, Math.ceil(conds.length * 0.3));
      // recompute full match count (no short-circuit) for the gate
      let full = 0; for (const c of conds) if (condMatches(c, ev)) full++;
      if (full < need) continue;
    }
    fired.push(rule.id);
  }
  return fired;
}
