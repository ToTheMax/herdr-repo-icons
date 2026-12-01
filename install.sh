#!/usr/bin/env bash
# Copy the repo-icons mod into Herdr's app home and check it.
# With --layout <name>, also show it: duplicate the shipped `main` layout as <name>
# (when it doesn't exist yet) and point that layout's Spaces block at repo-icons.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
app_home="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
target="$app_home/mods/repo-icons"

layout=""
if [[ "${1:-}" == "--layout" ]]; then
  layout="${2:?usage: install.sh [--layout <name>]}"
fi

mkdir -p "$target"
cp "$here"/mods/repo-icons/*.js "$here"/mods/repo-icons/mod.json "$target/"
herdr-app check "$target"

if [[ -n "$layout" ]]; then
  file="$app_home/layouts/$layout.json"
  if [[ ! -f "$file" ]]; then
    herdr-app do layout.clone "{\"name\":\"main\",\"as\":\"$layout\"}"
  fi
  python3 - "$file" <<'EOF'
import json, sys

path = sys.argv[1]
layout = json.load(open(path))

def repoint(node):
    content = node.get("content") or {}
    if content.get("mod") == "spaces":
        content["mod"] = "repo-icons"
        return True
    return any([repoint(child) for child in node.get("children", [])])

if repoint(layout):
    json.dump(layout, open(path, "w"), indent=2)
EOF
  herdr-app do layout.switch "{\"name\":\"$layout\"}"
fi
