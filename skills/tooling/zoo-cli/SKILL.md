---
name: zoo-cli
description: Use when a project uses the zoo-v5 skill library CLI — download or sync skills, propose skill changes, or debug zoo mode/config. Prefer zoo commands over ad-hoc Git or HTTP when the task matches download, sync, or pr propose.
---

# Zoo CLI (zoo-v5)

You are working in a **consumer project** that pulls skills from a zoo-v5 library. The user-facing command is **`zoo`** (from `@zoo-v5/cli`). Run it from the **project working directory** where skills should land and where `.zoo/config.json` may live.

## When to use this skill

- User asks to **download**, **sync**, or **update** skills from the library.
- User wants to **propose** skill edits via **`zoo pr propose`** (Git-backed submission, not a hand-opened PR URL unless hosted mode says otherwise).
- You need to **discover** how this repo talks to zoo: **client-server**, **local**, or **hosted**.
- User keeps skills under **`.agents/skills`**, **`.cursor/skills`**, or another path — use **`--dir`**, do not assume `./skills` only.

## When NOT to use zoo (avoid inventing parallel workflows)

- Do **not** raw `git clone` / `curl` the service API for download if **`zoo skills download`** or **`zoo sync`** applies.
- Do **not** hand-edit **remote** forge state when **`zoo pr propose`** + commits in the **skills Git repo** are the intended flow.
- Do **not** invent a different skills-repo layout when materializing. Zoo finds a skill by walking the skills tree for **`SKILL.md`**. The folder that contains it is the skill; parent folders are its category. **`--dir`** only changes the **local workspace copy**, and it keeps that same relative path.
- **Hosted** mode: accept **`git push`** + local submission record; do not assume GitHub/GitLab PR API until project docs say it is configured.

## Mode selection (decision tree)

```text
Need the FastAPI service catalog/API as source of truth?
  └─ Yes, service is running → cs (default)
       Requires: ZOO_API_URL, ZOO_SKILLS_GIT_DIR (for git archive materialization)

Have only a local skills Git checkout, no service?
  └─ Yes → local (ZOO_MODE=local, ZOO_SKILLS_GIT_DIR)

Skills live on a remote Git URL, no zoo service?
  └─ Yes → hosted (ZOO_HOSTED_REMOTE_URL)
       Note: forge PR automation is limited in v1; push + propose still apply.
```

**Precedence (one invocation):** CLI **`--mode`** → env **`ZOO_MODE`** → **`.zoo/config.json`** (walk up from cwd) → default **`cs`**.

Aliases: `client-server` → `cs`.

## Discover config in this project

1. Look for **`.zoo/config.json`** in cwd and parents (or path in **`ZOO_CONFIG`**).
2. Read env: **`ZOO_MODE`**, **`ZOO_API_URL`**, **`ZOO_SKILLS_GIT_DIR`**, **`ZOO_SKILLS_LOCAL_DIR`**, **`ZOO_HOSTED_REMOTE_URL`**.
3. Confirm backend: **`zoo ping --mode <mode>`** (exit 0 = backend reachable for that mode).
4. Local manifest after download: **`<workspace>/.zoo/manifest.json`** (workspace = `--dir` or default local dir).

Example **`.zoo/config.json`** (adjust paths per machine):

```json
{
  "mode": "cs",
  "apiUrl": "http://localhost:43124/api",
  "skillsGitDir": "/absolute/path/to/skills-git-repo",
  "skillsLocalDir": "./.agents/skills",
  "skillsPrefix": "skills",
  "defaultBranch": "main"
}
```

## Local workspace vs skills Git repo

| Location | Purpose |
|----------|---------|
| **`--dir` / `ZOO_SKILLS_LOCAL_DIR`** | Agent-facing copies at the same relative path as the Git repo, plus `<dir>/.zoo/manifest.json` |
| **`ZOO_SKILLS_GIT_DIR`** (cs/local) or hosted cache | Canonical Git tree. A skill is the directory that contains **`SKILL.md`** — **proposals commit here** on a branch |

For **`zoo pr propose`**, commits must exist under that skill directory (for example **`skills/tooling/zoo-cli/`**) on **`branch`** in the **skills Git repo**, not only in the materialized copy under `--dir`.

## Command recipes

Run from monorepo dev (example): `pnpm zoo …` or `pnpm exec zoo …` after `@zoo-v5/cli` is installed.

### Ping / sanity

```bash
zoo ping
zoo ping --mode local
zoo ping --mode cs --mode local   # invalid: pick one; prefer single --mode
```

Use **`zoo ping --mode <mode>`** when config file says one mode but you need to test another (remember **`--mode` wins**).

### Download

```bash
# All skills into default local workspace
zoo skills download --all

# One skill by slug
zoo skills download --name zoo-cli

# Custom workspace (common for agents)
zoo skills download --all --dir .agents/skills
zoo skills download --name entry-skill --dir .agents/skills --mode local
```

Requires **`--all`** or **`--name <slug>`**. In **cs** mode, **`ZOO_SKILLS_GIT_DIR`** must be set for materialization even when the catalog comes from HTTP.

### Sync

```bash
zoo sync
zoo sync --name entry-skill
zoo sync --dir .agents/skills --mode cs
```

Sync refreshes pinned refs and re-materializes into **`--dir`**. In **cs** mode the CLI still uses the service catalog after **`POST /skills/sync`**.

### Propose skill changes

```bash
# 1. Edit skills/<category>/<slug>/ on a feature branch in ZOO_SKILLS_GIT_DIR (or hosted cache)
# 2. git add / git commit
# 3. Propose (same --dir as download if you use local workspace checks)
zoo pr propose --skill entry-skill --branch tune/my-edit --title "Short title" --base main
zoo pr propose --skill entry-skill --branch tune/my-edit --title "Short title" --dir .agents/skills
```

Shared flags on **`ping`**, **`skills download`**, **`sync`**, **`pr propose`**: **`--mode`**, **`--dir`**.

## Failure recovery

| Symptom | Likely cause | Action |
|---------|----------------|--------|
| `ZOO_SKILLS_GIT_DIR … required` in **cs** | Missing git path for archive | Set env or `skillsGitDir` in config; same repo as service |
| `API … ECONNREFUSED` / fetch failed | Service down or wrong **`ZOO_API_URL`** | Start service or switch **`--mode local`** if repo is local |
| `Hosted mode requires … remoteUrl` | **hosted** without URL | Set **`ZOO_HOSTED_REMOTE_URL`** or `hosted.remoteUrl` in config |
| Empty download / no matching skills | Wrong slug or empty library | `zoo ping`; in local mode inspect `skills/` in git repo |
| Propose: no commits under the skill path | Branch has no skill-path commits vs base | Commit under the directory that contains that skill's **`SKILL.md`** on **`branch`** |
| Propose: uncommitted changes | Dirty tree in git repo | Commit or stash in **`ZOO_SKILLS_GIT_DIR`** |
| Materialized files missing | Wrong **`--dir`** | Use same **`--dir`** for download, sync, and propose notes |

Re-run with explicit flags instead of guessing paths:

```bash
zoo skills download --all --dir .agents/skills --mode local
```

## Agent checklist (autonomous use)

1. Resolve **mode** from config/env; override with **`--mode`** only when intentional.
2. Choose **`--dir`** once per project convention; stay consistent across download/sync/propose.
3. **`zoo ping`** before bulk download in **cs** mode.
4. Prefer **`zoo sync`** over re-download when updating existing workspace copies.
5. Skill tuning workflow: edit **git repo** → commit on branch → **`zoo pr propose`**; use **`--dir`** for local copy alignment only.
6. Read **`apps/cli/README.md`** in the zoo-v5 monorepo for mode details and test prerequisites if the user develops zoo itself.

## Install this skill in a consumer project

From the project root (with zoo CLI and config available):

```bash
zoo skills download --name zoo-cli --dir .agents/skills
# or
zoo skills download --all --dir .agents/skills
```

Then load **`.agents/skills/tooling/zoo-cli/SKILL.md`** (category plus slug under your **`--dir`**) as the entry skill for zoo CLI operations. Cursor finds that `SKILL.md` by walking the skills directory, so the category folder does not hide it.

In the **zoo-v5 monorepo**, the canonical source is **`skills/tooling/zoo-cli/SKILL.md`**. Seed a sample library with:

```bash
bash apps/service/scripts/init_sample_skills_repo.sh /path/to/zoo-skills-sample
```

which includes **`zoo-cli`** alongside other sample slugs.
