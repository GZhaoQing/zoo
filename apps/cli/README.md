# @zoo-v5/cli

User-facing command: **`zoo`** (citty CLI for the zoo-v5 skill library).

**Agent entry skill:** load **`zoo-cli`** from your skills library so autonomous runs follow zoo workflows (modes, `--dir`, download/sync/propose). Canonical source: [`skills/tooling/zoo-cli/SKILL.md`](../../skills/tooling/zoo-cli/SKILL.md) in this monorepo; install in a consumer project with `zoo skills download --name zoo-cli --dir .agents/skills` (it lands at `.agents/skills/tooling/zoo-cli/`).

Commands are the same in every **runtime mode**; only the backend changes (HTTP service, local Git, or hosted remote Git).

## How to run

| Context | Command |
|---------|---------|
| Monorepo root (dev, via tsx) | `pnpm zoo ping`, `pnpm zoo sync`, … |
| After `pnpm build` | `pnpm exec zoo --help` or `node_modules/.bin/zoo` |
| From `apps/cli` | `pnpm start -- ping` (same as `zoo ping`) |
| Tests | `pnpm test` (from repo root) or `pnpm --filter @zoo-v5/cli test` |

The npm **`bin`** field registers **`zoo`** → `dist/index.js` (requires `pnpm build` in `apps/cli`).

## Runtime modes

| Mode | Name | Behavior |
|------|------|----------|
| **`cs`** (default) | Client-server | Talks to the FastAPI service (`ZOO_API_URL`). Materialization still uses `ZOO_SKILLS_GIT_DIR` on the CLI machine. |
| **`local`** | Local Git | No service process. Catalog/download/sync/propose read the skills Git repo directly (same semantics as the service Git backend). |
| **`hosted`** | Hosted remote | Clone/fetch a remote skills repo (`ZOO_HOSTED_REMOTE_URL`) into `.zoo/hosted/skills-repo` (or `hosted.cacheDir`). Propose pushes the branch; forge PR API is not wired yet (see limitations). |

**Precedence:** `--mode` on a command → `ZOO_MODE` → `.zoo/config.json` (and optional home config) → default **`cs`**.

Aliases: `client-server` → `cs`.

### Config file

Project file: **`.zoo/config.json`** (walks up from cwd). Optional: `~/.config/zoo/config.json` or `~/.zoo/config.json`. Override path with **`ZOO_CONFIG`**.

Example:

```json
{
  "mode": "local",
  "apiUrl": "http://localhost:43124/api",
  "skillsGitDir": "/path/to/zoo-skills-sample",
  "skillsLocalDir": "./skills",
  "skillsPrefix": "skills",
  "defaultBranch": "main",
  "hosted": {
    "remoteUrl": "https://github.com/org/zoo-skills.git",
    "cacheDir": "./.zoo/hosted/skills-repo"
  }
}
```

Shared CLI flags on `ping`, `skills download`, `sync`, and `pr propose`:

- **`--mode`** — override runtime mode for one invocation
- **`--dir`** — local materialization workspace (same relative path as the skill in the Git repo, plus `.zoo/manifest.json`)

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `ZOO_MODE` | `cs` | Runtime mode: `cs`, `local`, or `hosted` |
| `ZOO_API_URL` | `http://localhost:43124/api` | Service base URL (**cs** mode) |
| `ZOO_SKILLS_GIT_DIR` | — | Skills Git repo on disk (**cs** materialization + **local** mode; must match service repo in **cs**) |
| `ZOO_SKILLS_LOCAL_DIR` | `./skills` | Default `--dir` workspace |
| `ZOO_SKILLS_PREFIX` | `skills` | Path prefix inside the Git repo |
| `ZOO_DEFAULT_BRANCH` | `main` | Catalog default branch |
| `ZOO_HOSTED_REMOTE_URL` | — | Remote Git URL (**hosted** mode) |
| `ZOO_HOSTED_CACHE_DIR` | `<cwd>/.zoo/hosted/skills-repo` | Clone cache (**hosted** mode) |
| `ZOO_CONFIG` | — | Explicit config file path |

## Commands (unchanged surface)

### Client-server (default)

```bash
export ZOO_SKILLS_GIT_DIR=/path/to/zoo-skills-sample
export ZOO_API_URL=http://localhost:43124/api

pnpm zoo ping
pnpm zoo skills download --all
pnpm zoo sync
pnpm zoo pr propose --skill entry-skill --branch tune/my-edit --title "My change"
```

### Local (no service)

```bash
export ZOO_MODE=local
export ZOO_SKILLS_GIT_DIR=/path/to/zoo-skills-sample

pnpm zoo ping
pnpm zoo skills download --all --dir .agents/skills
pnpm zoo sync --dir .agents/skills
# Edit the skill directory (the folder that contains SKILL.md) on a branch in the Git repo, commit, then:
pnpm zoo pr propose --skill entry-skill --branch tune/my-edit --title "My change"
```

### Hosted (remote Git)

```bash
export ZOO_MODE=hosted
export ZOO_HOSTED_REMOTE_URL=https://github.com/org/zoo-skills.git

pnpm zoo skills download --all
pnpm zoo sync
# Commit on a branch in .zoo/hosted/skills-repo (or push from your clone), then:
pnpm zoo pr propose --skill entry-skill --branch tune/my-edit --title "My change"
```

## Architecture

Commands depend on a **`SkillsBackend`** port (`src/backend/types.ts`). Implementations:

- `ClientServerBackend` — HTTP (`src/backend/client-server.ts`)
- `LocalBackend` — Git repo helpers (`src/backend/local.ts`, `src/lib/git-repo.ts`)
- `HostedBackend` — clone/fetch + local Git ops + `git push` on propose (`src/backend/hosted.ts`)

Runtime config is resolved once via `resolveRuntimeContext()` / `resolveBackend()` (`src/config/runtime-config.ts`, `src/backend/resolve.ts`).

## Tests

From monorepo root:

```bash
pnpm test                              # unit + acceptance
pnpm --filter @zoo-v5/cli test         # same
pnpm --filter @zoo-v5/cli test:unit    # src/**/*.test.ts only (backends, config, hosted unit)
pnpm --filter @zoo-v5/cli test:acceptance   # black-box CLI (cs + local)
```

**Prerequisites for acceptance (cs):** Python 3.11+ with the service package installed (`cd apps/service && python3 -m pip install -e .`). If uvicorn/`zoo_service` is missing, cs acceptance tests are skipped automatically; local acceptance still runs.

### What is covered

| Layer | File(s) | Scope |
|-------|---------|--------|
| **Unit** | `test/unit/runtime-modes.test.ts` | Config precedence, local/hosted **backend** adapters (in-process), cs HTTP client (mocked `fetch`) |
| **Acceptance (local)** | `test/acceptance/local.test.ts` | Spawns real `tsx` → `src/index.ts`: `ping`, `skills download` (--all / --name, `--dir`), `sync` (all / named), `pr propose`, `.zoo/config.json`, `--mode` override, missing `ZOO_SKILLS_GIT_DIR` |
| **Acceptance (cs)** | `test/acceptance/cs.test.ts` | Same command surface against a **live FastAPI** process on a random port + temp skills Git repo; misconfigured API URL / missing git dir |
| **Shared helpers** | `test/helpers/` | `cli-runner.ts` (black-box `runZoo`), `git-fixtures.ts`, `service-fixture.ts` |

**Deferred:** hosted-mode **acceptance** (GitHub/GitLab remote) — unit coverage for hosted clone remains in `test/unit/runtime-modes.test.ts` only until a fixture remote is available.

### Limitations

- **Download/sync** materialize via `git archive` from the active skills Git directory (service repo in **cs**, `ZOO_SKILLS_GIT_DIR` in **local**, hosted cache in **hosted**).
- **Hosted v1:** records submissions locally and runs `git push`; opening a PR/MR on GitHub/GitLab via API is **TODO** (message includes a reminder).
- **`sync`** in **cs** mode still loads refs from `GET /skills` after `POST /skills/sync`.
