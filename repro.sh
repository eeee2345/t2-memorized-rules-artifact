#!/usr/bin/env bash
# One command to reproduce every table in the paper from the bundled data.
set -e
cd "$(dirname "$0")"
command -v npx >/dev/null 2>&1 || { echo "Requires Node.js 18+ and npm."; exit 1; }
[ -d node_modules ] || { echo "Installing dependencies (js-yaml, tsx)..."; npm install --silent; }

echo "================ Table 1: recall and false positives ================"
npx tsx run.ts
echo; echo "================ Table 2: literal-pattern mechanism ================="
npx tsx lexical.ts
echo; echo "================ Table 3: firing on descriptions ==================="
npx tsx breakdown.ts
echo; echo "================ Self-check: matcher == committed numbers =========="
npx tsx verify.ts
echo; echo "== Harness sensitivity: single-field vs all-field recall =="
npx tsx field-audit.ts
echo
echo "Table 4 (full production corpus, 471 rules) is not redistributed here for"
echo "size and anonymity; the precomputed result is in lexical-corpus.json."
echo "To recompute: RULES_DIR=/path/to/rules npx tsx lexical-corpus.ts"
