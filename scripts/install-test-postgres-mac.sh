#!/bin/sh
# Install Zonky's PostgreSQL binaries for local tests only.
set -eu
cd "$(dirname "$0")/../backend"
[ "$(uname -sm)" = "Darwin arm64" ] || { echo "Requires macOS on Apple Silicon" >&2; exit 1; }
[ -d .venv ] && [ ! -e .venv/pg17 ] || { echo 'Create .venv first and check .venv/pg17' >&2; exit 1; }
tmp=$(mktemp -d .venv/pg-install.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT
pkg=embedded-postgres-binaries-darwin-arm64v8
url="https://repo.maven.apache.org/maven2/io/zonky/test/postgres/$pkg/17.12.0/$pkg-17.12.0.jar"
curl -fsSL --retry 3 "$url" -o "$tmp/pg.jar"
echo "31fcf0b329fa909e050c1bc615bdb0fd6180add1043c2612f5acd5a086449c0b  $tmp/pg.jar" | shasum -a 256 -c -
mkdir "$tmp/pg17"
unzip -p "$tmp/pg.jar" '*.txz' | tar xJf - -C "$tmp/pg17"
"$tmp/pg17/bin/postgres" --version
mv "$tmp/pg17" .venv/pg17
