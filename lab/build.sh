#!/usr/bin/env bash
set -euo pipefail
mkdir -p dist/lab out
dir=$(mktemp -d)
root=$PWD
cd "$dir"
base=https://github.com/godotengine/godot/releases/download/4.4.1-stable
for file in SHA512-SUMS.txt Godot_v4.4.1-stable_linux.x86_64.zip Godot_v4.4.1-stable_export_templates.tpz; do
  curl -fsSL --retry 3 "$base/$file" -o "$file"
done
sha512sum --ignore-missing -c SHA512-SUMS.txt
unzip -q '*.zip'
dest="$HOME/.local/share/godot/export_templates/4.4.1.stable"
mkdir -p "$dest"
unzip -qo -j '*.tpz' 'templates/web*release*.zip' 'templates/windows*release*x86_64.exe' -d "$dest"
engine="$dir/Godot_v4.4.1-stable_linux.x86_64"
cd "$root/lab"
"$engine" --headless --import
timeout 55 xvfb-run -a "$engine" --rendering-method gl_compatibility --audio-driver Dummy --script tests.gd 2>&1 | tee "$dir/test.log"
grep -q LAB_PASS "$dir/test.log"
if grep -E 'SCRIPT ERROR|ERROR:' "$dir/test.log"; then exit 1; fi
"$engine" --headless --export-release Web ../dist/lab/index.html
"$engine" --headless --export-release Windows ../out/Wildsplice.exe
test -s ../dist/lab/index.wasm
test -s ../out/Wildsplice.exe
cp ../out/Wildsplice.exe ../dist/lab/
timeout 45 node smoke.mjs
