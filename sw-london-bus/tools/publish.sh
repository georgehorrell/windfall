#!/bin/bash
# Builds, then replaces bus/ on gh-pages with the result and touches nothing else. usage: tools/publish.sh "message"
set -euo pipefail
cd "$(dirname "$0")/.."; ROOT=$PWD; REPO=$(git rev-parse --show-toplevel); WT=${BUS_PAGES:-/tmp/claude-0/s/457095916408/scratchpad/pages}
git -C "$REPO" fetch -q origin gh-pages
if [ -e "$WT/.git" ]; then git -C "$WT" checkout -q --detach origin/gh-pages; else git -C "$REPO" worktree add -q --detach "$WT" origin/gh-pages; fi
N=${BUS_VERSION:-$(( $(sed -n "s/^version \([0-9]*\).*/\1/p" "$WT/bus/VERSION" 2>/dev/null || echo 0) + 1 ))}
if [ "${SKIP_BUILD:-}" ]; then grep -q . dist/index.html; else node tools/build.mjs --version "$N"; fi
rm -rf "$WT/bus"; mkdir "$WT/bus"; cp -r dist/. "$WT/bus/"; echo "version $N" > "$WT/bus/VERSION"
cd "$WT"; git add -A bus
if git diff --cached --name-only | grep -qv '^bus/'; then echo "refusing: change outside bus/"; exit 1; fi
git commit -qm "Riverside Buses v$N: $1

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AgfgNcMXAVfLy6EcAofT2r"
git push -q origin HEAD:gh-pages; echo "published v$N $(git rev-parse --short HEAD)"; du -sh bus
