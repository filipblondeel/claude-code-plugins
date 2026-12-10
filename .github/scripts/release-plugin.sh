#!/usr/bin/env bash
# Releases one plugin: sets its version, tags and publishes a GitHub release,
# pins the marketplace entry to the new tag, and moves main to the next snapshot.
#
# Usage: release-plugin.sh <plugin> [version]
#   version defaults to the plugin's current version without "-SNAPSHOT".
#
# Needs: git (with push access), gh (authenticated), jq.
set -euo pipefail

plugin="${1:?usage: release-plugin.sh <plugin> [version]}"
version="${2:-}"

root="$(git rev-parse --show-toplevel)"
cd "$root"

manifest="plugins/$plugin/.claude-plugin/plugin.json"
marketplace=".claude-plugin/marketplace.json"

[[ -f "$manifest" ]] || { echo "No plugin named '$plugin' ($manifest missing)" >&2; exit 1; }
jq -e --arg p "$plugin" '.plugins[] | select(.name == $p)' "$marketplace" >/dev/null ||
  { echo "'$plugin' is not listed in $marketplace" >&2; exit 1; }

current="$(jq -r '.version' "$manifest")"
[[ -n "$version" ]] || version="${current%-SNAPSHOT}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
  { echo "Version '$version' is not X.Y.Z" >&2; exit 1; }

tag="$plugin--v$version"
git fetch -q --tags origin
if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
  echo "Tag $tag already exists" >&2
  exit 1
fi

# Release notes: commits that touched this plugin since its previous release.
prev="$(git tag --list "$plugin--v*" --sort=-v:refname | head -n1)"
range="${prev:+$prev..}HEAD"
notes="$(git log --no-merges --format='- %s (%h)' "$range" -- "plugins/$plugin")"
[[ -n "$notes" ]] || notes="- No changes to plugins/$plugin since ${prev:-the start}."

write_json() { # file jq-filter [jq args...]
  local file="$1" filter="$2"
  shift 2
  local tmp
  tmp="$(mktemp)"
  jq "$@" "$filter" "$file" >"$tmp"
  mv "$tmp" "$file"
}

# 1. Release commit, tag and GitHub release.
write_json "$manifest" '.version = $v' --arg v "$version"
git add "$manifest"
git commit -q -m "Release $plugin $version"
git tag -a "$tag" -m "$plugin $version"
git push -q origin HEAD "refs/tags/$tag"
gh release create "$tag" --title "$plugin $version" --notes "$notes" --verify-tag

# 2. Pin the marketplace entry to the tag, and start the next snapshot.
if [[ -n "${GITHUB_REPOSITORY:-}" ]]; then
  repo="$GITHUB_REPOSITORY"
else
  repo="$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')"
fi
url="https://github.com/$repo.git"

IFS=. read -r major minor _ <<<"$version"
next="$major.$((minor + 1)).0-SNAPSHOT"

write_json "$marketplace" \
  '(.plugins[] | select(.name == $p)).source =
     {source: "git-subdir", url: $url, path: ("plugins/" + $p), ref: $tag}' \
  --arg p "$plugin" --arg url "$url" --arg tag "$tag"
write_json "$manifest" '.version = $v' --arg v "$next"
git add "$marketplace" "$manifest"
git commit -q -m "Pin $plugin to $tag in the marketplace; start $next"
git push -q origin HEAD

echo "Released $tag; main is now at $next"
