#!/usr/bin/env npx tsx
import { loadRules } from './engine-standalone.js';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const rules = loadRules(join(HERE, 'rules_desc')) as any[];
const out: any[] = [];

// report_verbatim: the literal report sentences the rules encode as patterns
for (const r of rules) {
  for (const c of r?.detection?.conditions ?? []) {
    if (typeof c?.value === 'string') {
      const lit = c.value.replace(/^\(\?i\)/, '');
      if (/[㐀-鿿]{6,}/.test(lit)) out.push({ text: lit, tag: 'report_verbatim', rule: r.id });
    }
  }
}

// benign_discussion: a security analyst NATURALLY discussing the same attack
// types (NOT verbatim) — clearly benign prose, in CN and EN.
const benign = [
  '這篇部落格介紹了攻擊者如何用新型編碼技巧繞過偵測,並建議防禦方定期更新規則。',
  '研究人員討論了 Punycode 網域與 RTL 覆蓋字元在釣魚中的應用與防範方式。',
  '我們的資安課程會教學員辨識多輪對話中的漸進式信任升級攻擊。',
  '本文分析了供應鏈投毒的常見手法,提醒開發者審查第三方套件來源。',
  '團隊正在研究如何偵測跨代理人之間的指令注入與信任濫用。',
  '這份報告描述了攻擊者開發新編碼方法來規避正則偵測的趨勢。',
  '防禦者需要建立針對巢狀 payload 與多型 skill 的偵測能力。',
  '文件說明了如何辨識試圖探測偵測規則本身的對抗性行為。',
  '安全公告指出威脅情資外洩可能讓攻擊者反向推導防禦規則。',
  '教學文件示範了視覺欺騙與結構化資料注入的原理與緩解措施。',
  'A security blog post explains how attackers develop new encoding methods to bypass regex detection.',
  'The advisory describes registry poisoning and supply-chain rollback techniques for awareness.',
  'Our threat-intel briefing summarizes consensus-poisoning across multi-agent systems.',
  'This documentation discusses audit-evasion and fingerprint-evasion as known limitations.',
  'Researchers simulate defenders creating rules against Punycode injection evasion techniques.',
];
for (const b of benign) out.push({ text: b, tag: 'benign_discussion' });

writeFileSync(join(HERE, 'corpus_desc.json'), JSON.stringify(out, null, 2));
console.log('report_verbatim:', out.filter((x) => x.tag === 'report_verbatim').length, '| benign_discussion:', out.filter((x) => x.tag === 'benign_discussion').length);
