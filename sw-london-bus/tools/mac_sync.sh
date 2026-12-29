#!/bin/bash
# Sends the whole working tree to the development branch as one snapshot, so that the Mac can test it. One at a time; not a release. usage: tools/mac_sync.sh "who: what"
set -euo pipefail
cd "$(dirname "$0")/.."; exec 9>/tmp/claude-0/s/457095916408/scratchpad/mac_sync.lock; flock -w 90 9
bad=0; while read -r f; do [ -f "$f" ] || continue; case "$f" in *.gz) gzip -t "$f" 2>/dev/null || { echo "half written: $f"; bad=1; };; *.js|*.mjs) node --check "$f" 2>/dev/null || { echo "does not parse: $f"; bad=1; };; esac; done < <({ git diff --relative --name-only HEAD -- .; git ls-files -o --exclude-standard -- .; })
[ $bad = 0 ] || { echo "not sent: wait for the owner to finish, then try again"; exit 1; }
git add -A . ; git diff --cached --quiet || git commit -qm "Work in progress: ${1:-snapshot}

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AgfgNcMXAVfLy6EcAofT2r"
git push -q origin HEAD:claude/laughing-albattani-s02kp9; git rev-parse --short HEAD
