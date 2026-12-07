#!/bin/sh
# Prepare an HP-OS worktree without starting or changing shared services.
set -eu

cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1 || ! command -v pnpm >/dev/null 2>&1; then
  echo "Install Node.js 22.6 or later and pnpm before setting up this worktree." >&2
  exit 1
fi

pnpm install --frozen-lockfile
pnpm --dir web install --frozen-lockfile

echo "HP-OS dependencies are ready. Run pnpm local when you need the API and local database."
echo "Run pnpm --dir web dev when you need the HP-OS website."
sh scripts/ecosystem-status.sh
