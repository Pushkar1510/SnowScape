#!/usr/bin/env bash
# Static validation for SnowScape. Does not install, enable or run anything in GNOME Shell.
set -euo pipefail
cd "$(dirname "$0")/.."
fail=0

echo "• metadata.json"
node -e '
const m = require("./metadata.json");
for (const k of ["uuid","name","description","shell-version","settings-schema"])
  if (!(k in m)) { console.error("missing " + k); process.exit(1); }
if (!m["shell-version"].includes("46")) { console.error("shell-version lacks 46"); process.exit(1); }
' || fail=1

echo "• GSettings schema"
glib-compile-schemas --strict --dry-run schemas/ || fail=1

echo "• JavaScript syntax (ES modules)"
while IFS= read -r f; do
    node --input-type=module --check < "$f" || { echo "  syntax error: $f"; fail=1; }
done < <(find . -name '*.js' -not -path './node_modules/*' -not -path './.git/*')

echo "• Architecture rule: no GNOME imports in src/core or src/utils"
if grep -rnE "from ['\"](gi|resource)://" src/core src/utils 2>/dev/null; then fail=1; fi

echo "• Desktop launcher"
desktop-file-validate launcher/io.github.pushkar1510.SnowScape.desktop || fail=1
for f in launcher/snowscape-toggle launcher/install-launcher.sh scripts/*.sh; do
    bash -n "$f" || { echo "  shell syntax error: $f"; fail=1; }
done

[ "$fail" -eq 0 ] && echo "Static validation passed." || { echo "Static validation FAILED."; exit 1; }
