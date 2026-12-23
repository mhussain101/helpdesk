#!/usr/bin/env bash
# Deletes the Neon branch "preview/<git branch>" that Vercel's Neon integration made for a pull request's previews,
# in each of our Neon projects. Run by .github/workflows/neon-preview-cleanup.yml when a pull request closes.
#
# Our projects come from the Vercel-managed integration, which deletes a preview branch only when Vercel deletes the
# deployment, months later, so closed PRs filled the free plan's 10 branches per project (22 Dec 2026). The default
# branch is never touched: only a branch named exactly preview/<git branch> is deleted.
#
# NEON_API_KEY: a Neon API key. NEON_PROJECT_IDS: the project IDs, separated by spaces. GIT_BRANCH: the PR's branch.
set -euo pipefail
: "${NEON_API_KEY:?}" "${NEON_PROJECT_IDS:?}" "${GIT_BRANCH:?}"

api="https://console.neon.tech/api/v2"
name="preview/$GIT_BRANCH"

for project in $NEON_PROJECT_IDS; do
  branches=$(curl -fsS -H "Authorization: Bearer $NEON_API_KEY" -H "Accept: application/json" "$api/projects/$project/branches")
  id=$(jq -r --arg name "$name" '.branches[] | select(.name == $name) | .id' <<<"$branches")
  if [ -z "$id" ]; then
    echo "No $name in $project"
    continue
  fi
  curl -fsS -X DELETE -H "Authorization: Bearer $NEON_API_KEY" -H "Accept: application/json" \
    "$api/projects/$project/branches/$id" >/dev/null
  echo "Deleted $name ($id) in $project"
done
