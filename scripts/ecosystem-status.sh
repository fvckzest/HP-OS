#!/bin/sh
# Report local prerequisites without changing services or reading secrets.
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
lmnl_directory=${LMNL_LOCAL_DIRECTORY:-"$HOME/Documents/WEB-DEV/LMNL.ART"}

printf '\nEcosystem status\n'
printf 'HP-OS checkout: %s\n' "$root"
if [ -f "$lmnl_directory/scripts/dev-with-square.mjs" ]; then
  printf 'LMNL checkout: %s\n' "$lmnl_directory"
else
  printf 'LMNL checkout not found at %s. Set LMNL_LOCAL_DIRECTORY to locate it.\n' "$lmnl_directory"
fi

if command -v docker >/dev/null 2>&1 && docker info --format '{{.ServerVersion}}' >/dev/null 2>&1; then
  printf 'Docker: available\n'
else
  printf 'Docker: unavailable. Start Docker before using local database services.\n'
fi
printf 'HP-OS API uses port 3000; its local PostgreSQL uses port 54322.\n'
printf 'To connect LMNL to this HP-OS checkout, set HPOS_LOCAL_DIRECTORY to:\n%s\n' "$root"
printf 'See the ecosystem development instructions in the HP-OS README.\n'
