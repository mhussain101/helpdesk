#!/usr/bin/env bash
# Turns the relationship sections of an issue's body into GitHub's own links:
#   "## Parent" then "#39"                     -> the issue becomes a sub-issue of #39
#   "## Blocked by" then "- #43" / "- #44"     -> the issue is marked "blocked by" #43 and #44
# Also understands one-line forms: "Parent: #39", "Part of #39", "Blocked by: #43, #44".
# Only adds links, never removes one, so links made by hand stay. Safe to run again.
#
# Usage: REPO=owner/name ISSUE=47 link-issue-relationships.sh
#        DRY_RUN=1 prints what it would do; BODY="..." uses that text instead of the issue's body.
set -euo pipefail
: "${REPO:?}" "${ISSUE:?}"

run() {
  if [ -n "${DRY_RUN:-}" ]; then echo "would run: $*"; else "$@"; fi
}

if [ -z "${BODY+x}" ]; then
  BODY=$(gh api "repos/$REPO/issues/$ISSUE" --jq '.body // ""')
fi

# Lines under a "## <name>" heading, up to the next heading.
section() {
  printf '%s\n' "$BODY" | awk -v want="$1" '
    /^#+[ \t]/ { h = tolower($0); sub(/^#+[ \t]+/, "", h); sub(/[ \t:]+$/, "", h); inside = (h == want); next }
    inside'
}

# Issue numbers written as #N in this repo (skips other-repo refs like owner/repo#N).
numbers() {
  grep -oE '(^|[^A-Za-z0-9_/.-])#[0-9]+' | grep -oE '[0-9]+' | awk '!seen[$0]++' || true
}

parent=$( { section "parent"; printf '%s\n' "$BODY" | grep -iE '^[[:space:]]*(parent:|part of[[:space:]])' || true; } \
  | numbers | grep -vx "$ISSUE" | head -n 1 || true)
blockers=$( { section "blocked by"; printf '%s\n' "$BODY" | grep -iE '^[[:space:]]*blocked by:' || true; } \
  | numbers | grep -vx "$ISSUE" || true)

if [ -n "$parent" ]; then
  current=$(gh api "repos/$REPO/issues/$ISSUE/parent" --jq '.number' 2>/dev/null || true)
  if [ "$current" = "$parent" ]; then
    echo "#$ISSUE is already a sub-issue of #$parent."
  else
    id=$(gh api "repos/$REPO/issues/$ISSUE" --jq '.id')
    if run gh api --method POST "repos/$REPO/issues/$parent/sub_issues" \
         -F sub_issue_id="$id" -F replace_parent=true --silent; then
      echo "#$ISSUE is now a sub-issue of #$parent."
    else
      echo "::warning::Could not make #$ISSUE a sub-issue of #$parent."
    fi
  fi
fi

if [ -n "$blockers" ]; then
  existing=$(gh api "repos/$REPO/issues/$ISSUE/dependencies/blocked_by" --jq '.[].number' 2>/dev/null || true)
  for b in $blockers; do
    if printf '%s\n' "$existing" | grep -qx "$b"; then
      echo "#$ISSUE is already blocked by #$b."
      continue
    fi
    if ! bid=$(gh api "repos/$REPO/issues/$b" --jq '.id' 2>/dev/null); then
      echo "::warning::#$b is not an issue in $REPO, so #$ISSUE can't be marked blocked by it."
      continue
    fi
    if run gh api --method POST "repos/$REPO/issues/$ISSUE/dependencies/blocked_by" \
         -F issue_id="$bid" --silent; then
      echo "#$ISSUE is now blocked by #$b."
    else
      echo "::warning::Could not mark #$ISSUE blocked by #$b."
    fi
  done
fi

if [ -z "$parent" ] && [ -z "$blockers" ]; then
  echo "#$ISSUE names no parent and no blockers."
fi
