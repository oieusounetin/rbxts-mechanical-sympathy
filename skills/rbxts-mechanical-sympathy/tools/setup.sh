#!/usr/bin/env bash
# Sets up rbxts-mechanical-sympathy: the upstream skill with lms, the npm packages and lms-ts.
# Needs git, CMake 3.16+, Ninja, a C++17 compiler (for lms) and Node.js 18+.
# LMS_UPSTREAM: an existing luau-mechanical-sympathy skill folder (skills/luau-mechanical-sympathy) to use instead of cloning.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
UPSTREAM_REPO="https://github.com/YuriYves/luau-mechanical-sympathy.git"
UPSTREAM_COMMIT="f122d3f93eeb06bcdcca6459ff7a0fd164d163ca" # the commit these ports were measured against

if [ -z "${LMS_UPSTREAM:-}" ]; then
	if [ ! -d "$HERE/upstream/.git" ]; then
		git clone --filter=blob:none "$UPSTREAM_REPO" "$HERE/upstream"
	fi
	git -C "$HERE/upstream" fetch --quiet origin "$UPSTREAM_COMMIT" 2>/dev/null || git -C "$HERE/upstream" fetch --quiet origin
	git -C "$HERE/upstream" checkout --quiet "$UPSTREAM_COMMIT"
	SKILL="$HERE/upstream/skills/luau-mechanical-sympathy"
else
	SKILL="$LMS_UPSTREAM"
fi

if [ ! -x "$SKILL/tools/lms/build/lms" ] && [ ! -x "$SKILL/tools/lms/build/lms.exe" ]; then
	bash "$SKILL/tools/lms/build.sh"
fi

cd "$ROOT"
npm install --no-audit --no-fund
npx tsc -p tools/lms-ts
npx rbxtsc
echo "ready: $ROOT/tools/lms-ts/lms-ts help"
