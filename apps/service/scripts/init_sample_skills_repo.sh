#!/usr/bin/env bash
# Create a sample local skills Git repository for zoo-v5 service development.
set -euo pipefail

TARGET="${1:-$(pwd)/zoo-skills-sample}"

if [[ -e "$TARGET" ]]; then
  echo "Refusing to overwrite existing path: $TARGET" >&2
  exit 1
fi

mkdir -p "$TARGET"
cd "$TARGET"
git init -b main
git config user.email "zoo@local.dev"
git config user.name "zoo-v5"

mkdir -p skills/entry-skill/scripts skills/code-review
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
if [[ -d "$REPO_ROOT/skills/zoo-cli" ]]; then
  cp -a "$REPO_ROOT/skills/zoo-cli" skills/
else
  mkdir -p skills/zoo-cli
  cat > skills/zoo-cli/SKILL.md <<'EOF'
# Zoo CLI

See zoo-v5 monorepo skills/zoo-cli/SKILL.md for the full agent entry skill.
EOF
fi
cat > skills/entry-skill/SKILL.md <<'EOF'
# Entry Skill

Bootstrap agent context when starting a new project.
EOF
cat > skills/entry-skill/scripts/run.sh <<'EOF'
#!/bin/bash
echo "entry skill runner"
EOF
chmod +x skills/entry-skill/scripts/run.sh

cat > skills/code-review/SKILL.md <<'EOF'
# Code Review

Lightweight review checklist for skill changes.
EOF
cat > skills/code-review/CHECKLIST.md <<'EOF'
# Checklist

- [ ] Skill wording
- [ ] Examples run
EOF

mkdir -p .zoo
echo '[]' > .zoo/submissions.json

git add .
git commit -m "chore: seed sample skills library"

echo ""
echo "Sample skills repo created at: $TARGET"
echo "Export for the service:"
echo "  export ZOO_SKILLS_GIT_DIR=$TARGET"
