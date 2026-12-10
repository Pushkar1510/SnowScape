#!/usr/bin/env bash
# Build the release zip for extensions.gnome.org into dist/ and check its contents.
# Only runtime files are packed: no docs, tests, scripts or build artefacts.
set -euo pipefail
cd "$(dirname "$0")/.."
./scripts/validate.sh
node --test >/dev/null
UUID=$(node -p 'require("./metadata.json").uuid')
mkdir -p dist
gnome-extensions pack --force --out-dir=dist \
    --extra-source=src --extra-source=assets --extra-source=LICENSE \
    --schema=schemas/org.gnome.shell.extensions.snowscape.gschema.xml .
ZIP="dist/$UUID.shell-extension.zip"
echo "Built $ZIP ($(du -h "$ZIP" | cut -f1))"
unzip -Z1 "$ZIP" | sort
if unzip -Z1 "$ZIP" | grep -E '^(docs|tests|scripts|build|dist|node_modules)/|\.md$|\.gitkeep$'; then
    echo "ERROR: development files found in the zip" >&2
    exit 1
fi
echo "Zip contents OK."
LAUNCHER="dist/snowscape-launcher.tar.gz"
tar -czf "$LAUNCHER" --transform 's|^launcher|snowscape-launcher|' \
    launcher/install-launcher.sh launcher/snowscape-toggle launcher/snowscape.svg \
    launcher/io.github.pushkar1510.SnowScape.desktop
echo "Built $LAUNCHER"
