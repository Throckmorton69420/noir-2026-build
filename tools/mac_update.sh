#!/bin/bash
# Mac update + build + verify + WebKit gates + .ipa to iCloud, in one run, leaving the git tree clean.
#
# Usage (from the repo root on the T9 drive):  bash tools/mac_update.sh [GATES]
#   GATES: NOIR_GATES_ONLY list, default "r33,r35,r36,r37,r40,r41,r42,r43,r44,r45,r46,r47,r48,r49,r50,r51,r52,r53,r54,r55,r56,r57,r58,r59,r60,r61,r62,r63,r64,r65,r66"; "all" runs every gate (long).
#
# Why: patch_noir_all.py regenerates tracked build outputs (standalone.js, noir-enhance.release.js, ...). If any byte of
# them differs from the committed copy (or a source file was edited/copied by hand), the next `git pull` aborts with
# "Your local changes ... would be overwritten" (r36 pull, Dec 26). This script:
#   1. saves any local edits to tracked files in a named stash (nothing is discarded; `git stash list` shows it),
#   2. fast-forwards the branch,
#   3. builds, verifies and runs the gates,
#   4. copies the .ipa to iCloud Drive > Downloads > Latest IPAs,
#   5. if the build left generated files different from the committed ones, saves that diff to
#      .build/generated-diff.txt (for the next fix) and restores the committed copies, so the tree is clean again.
set -u
BRANCH="duet/2026.3.2-r31"
GATES="${1:-r33,r35,r36,r37,r40,r41,r42,r43,r44,r45,r46,r47,r48,r49,r50,r51,r52,r53,r54,r55,r56,r57,r58,r59,r60,r61,r62,r63,r64,r65,r66}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
GEN="standalone.js noir-enhance.release.js noir-prepaint.built.js background.js shared.js standalone.core.patched.js manifest.json popup.js popup.css"

step() { printf '\n== %s\n' "$*"; }

step "1/5 save local edits (if any)"
if ! git diff --quiet || ! git diff --cached --quiet; then
  NAME="noir-autostash-$(date +%Y%m%d-%H%M%S)"
  git stash push -m "$NAME" && echo "saved as stash '$NAME' (recover with: git stash list; git stash show -p)"
else
  echo "no local edits"
fi

step "2/5 update branch $BRANCH"
git fetch origin && git checkout "$BRANCH" && git pull --ff-only origin "$BRANCH" || { echo "git update failed"; exit 1; }
git log --oneline -1

step "3/5 build and verify"
python3 patch_noir_all.py || { echo "BUILD FAILED"; exit 1; }
python3 verify_all.py || { echo "VERIFY FAILED"; exit 1; }

step "4/5 WebKit gates ($GATES)"
mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit || { echo "swiftc failed"; exit 1; }
if [ "$GATES" = "all" ]; then ./.build/test_webkit "$PWD"; GE=$?; else NOIR_GATES_ONLY="$GATES" ./.build/test_webkit "$PWD"; GE=$?; fi
echo "gates exit $GE (0 = full run passed; 3 = partial run by design, read the PASS/FAIL lines above)"

step "5/5 .ipa to iCloud, tree check"
IPA=$(ls -t Noir-*-Fixed-iOS.ipa 2>/dev/null | head -1)
DEST="$HOME/Library/Mobile Documents/com~apple~CloudDocs/Downloads/Latest IPAs"
if [ -n "$IPA" ]; then mkdir -p "$DEST" && cp -f "$IPA" "$DEST/" && echo "copied $IPA to Latest IPAs"; else echo "no .ipa found"; fi
CHANGED=$(git diff --name-only -- $GEN)
if [ -n "$CHANGED" ]; then
  git diff --stat -- $GEN
  git diff -- $GEN > .build/generated-diff.txt
  git checkout -- $CHANGED
  echo "the build's generated files differed from the committed ones; diff saved to .build/generated-diff.txt, committed copies restored"
fi
OTHER=$(git status --porcelain --untracked-files=no)
[ -z "$OTHER" ] && echo "git tree clean" || { echo "still modified:"; echo "$OTHER"; }
echo "DONE"
