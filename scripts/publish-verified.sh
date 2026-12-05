#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
repository=mymortgai/Maskanta-
production=ccr-6e23b343-hm2zdj
candidate=${1:-}
mode=${2:---check}
if [[ -z "$candidate" || $# -gt 2 || ( "$mode" != --check && "$mode" != --publish ) ]]; then
  echo "Usage: bash scripts/publish-verified.sh <commit-or-ref> [--check|--publish]" >&2
  exit 2
fi

sha=$(git rev-parse --verify --end-of-options "$candidate^{commit}")
endpoint="repos/$repository/actions/workflows/ci.yml/runs?head_sha=$sha&event=push&per_page=1"
expected_origin="https://github.com/$repository.git"
if [[ $(git remote get-url --push origin) != "$expected_origin" ]]; then
  echo "Unexpected origin push URL. Publication stopped." >&2
  exit 1
fi

run=$(gh api "$endpoint" --jq '.workflow_runs[0] | select(. != null) | [.head_sha,.status,(.conclusion // "-"),.html_url] | @tsv')
if [[ -z "$run" ]]; then
  echo "No push-triggered CI run found for $sha. Publication stopped." >&2
  exit 1
fi
IFS=$'\t' read -r checked status conclusion url <<< "$run"
if [[ "$checked" != "$sha" || "$status" != completed || "$conclusion" != success ]]; then
  echo "CI must pass for $sha (status: $status, conclusion: $conclusion)." >&2
  echo "$url" >&2
  exit 1
fi

printf 'Verified GitHub CI for %s\n%s\n' "$sha" "$url"
if [[ "$mode" == --publish ]]; then
  current=$(git ls-remote --exit-code origin "refs/heads/$production" | cut -f1)
  if ! git merge-base --is-ancestor "$current" "$sha"; then
    echo "Candidate does not include the current production commit. Publication stopped." >&2
    exit 1
  fi
  git push origin "$sha:refs/heads/$production"
fi
