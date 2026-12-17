#!/bin/sh
set -eu
# Build an immutable Lambda@Edge artifact from a reviewed, non-secret host policy.
policy=$(realpath "$1")
archive="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
cd "$(dirname "$0")"
test ! -e "$archive"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp index.js package*.json "$stage/"
cp "$policy" "$stage/sites.json"
cp ../partials/accept_language_tags.json "$stage/tags.json"
cat ../partials/accept_language_lookup.js > "$stage/language.js"
printf '\nmodule.exports = lookup;\n' >> "$stage/language.js"
(cd "$stage" && npm ci --omit=dev --ignore-scripts && zip -qr "$archive" .)
