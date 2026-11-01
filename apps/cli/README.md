# @zoo-v5/cli

User-facing command: **`zoo`** (citty CLI for the zoo-v5 service).

## How to run

| Context | Command |
|---------|---------|
| Monorepo root (dev, via tsx) | `pnpm zoo ping`, `pnpm zoo sync`, … |
| After `pnpm build` | `pnpm exec zoo --help` or `node_modules/.bin/zoo` |
| From `apps/cli` | `pnpm start -- ping` (same as `zoo ping`) |

The npm **`bin`** field registers the executable name **`zoo`** → `dist/index.js` (requires `pnpm build` in `apps/cli`).

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `ZOO_API_URL` | `http://localhost:43124/api` | Service base URL |
| `ZOO_SKILLS_GIT_DIR` | — | **Required** for `skills download`, `sync`, and `pr propose` — same skills Git repo as the service |
| `ZOO_SKILLS_LOCAL_DIR` | `./skills` (cwd-relative) | Default local skills workspace when `--dir` is omitted on download, sync, or `pr propose` |
| `ZOO_SKILLS_PREFIX` | `skills` | Path prefix inside the Git repo (must match service) |

## Commands

```bash
export ZOO_SKILLS_GIT_DIR=/path/to/zoo-skills-sample
export ZOO_API_URL=http://localhost:43124/api

pnpm zoo ping
pnpm zoo skills download --all
pnpm zoo skills download --all --dir ./my-agent/.agents/skills
pnpm zoo skills download --name entry-skill --dir .agents/skills
pnpm zoo sync
pnpm zoo sync --name entry-skill --dir .agents/skills
pnpm zoo sync --dir ./my-agent/.agents/skills

# After editing skills/entry-skill/ on a branch in ZOO_SKILLS_GIT_DIR:
git checkout -b tune/entry-skill-copy
# … edit, git add, git commit …
pnpm zoo pr propose --skill entry-skill --branch tune/entry-skill-copy --title "Improve entry copy"
pnpm zoo pr propose --skill entry-skill --branch tune/entry-skill-copy --title "Improve entry copy" --dir .agents/skills
```

### Limitations

- **Download/sync** materialize via `git archive` from `ZOO_SKILLS_GIT_DIR`; the service does not ship file bytes on `/skills/download`.
- **Local workspace** is a copy for agents; **proposals** must be committed on a branch in **`ZOO_SKILLS_GIT_DIR`**, not only in `ZOO_SKILLS_LOCAL_DIR`.
- **`sync`** refreshes refs from `GET /skills` after `POST /skills/sync` (sync response has no `gitRefs` field yet).
