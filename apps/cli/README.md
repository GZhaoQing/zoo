# @zoo-v5/cli

`zoo` — citty CLI for the zoo-v5 service.

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `ZOO_API_URL` | `http://localhost:43124/api` | Service base URL |
| `ZOO_SKILLS_GIT_DIR` | — | **Required** for `skills download`, `sync`, and `pr propose` — same skills Git repo as the service |
| `ZOO_SKILLS_LOCAL_DIR` | `./skills` (cwd-relative) | Workspace where downloaded skill trees are extracted |
| `ZOO_SKILLS_PREFIX` | `skills` | Path prefix inside the Git repo (must match service) |

## Commands

```bash
# Service up + sample repo (see apps/service/scripts/init_sample_skills_repo.sh)
export ZOO_SKILLS_GIT_DIR=/path/to/zoo-skills-sample
export ZOO_API_URL=http://localhost:43124/api

pnpm start -- ping
pnpm start -- skills download --all
pnpm start -- sync
pnpm start -- sync --name entry-skill

# After editing skills/entry-skill/ on a branch in ZOO_SKILLS_GIT_DIR:
git checkout -b tune/entry-skill-copy
# … edit, git add, git commit …
pnpm start -- pr propose --skill entry-skill --branch tune/entry-skill-copy --title "Improve entry copy"
```

### Limitations

- **Download/sync** materialize via `git archive` from `ZOO_SKILLS_GIT_DIR`; the service does not ship file bytes on `/skills/download`.
- **Local workspace** is a copy for agents; **proposals** must be committed on a branch in **`ZOO_SKILLS_GIT_DIR`**, not only in `ZOO_SKILLS_LOCAL_DIR`.
- **`sync`** refreshes refs from `GET /skills` after `POST /skills/sync` (sync response has no `gitRefs` field yet).
