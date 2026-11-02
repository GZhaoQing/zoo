# @zoo-v5/service

FastAPI + Pydantic v2 implementation of [`docs/api-contract.md`](../../docs/api-contract.md).

## Configuration

| Variable | Required | Description |
|----------|----------|-------------|
| **`ZOO_SKILLS_GIT_DIR`** | **Yes** (for skill/Git APIs) | Absolute path to a **local Git repository** (normal working tree or bare). Skill data is read from this repo. |
| `ZOO_SKILLS_PREFIX` | No (default `skills`) | Top-level directory in the repo containing one folder per skill slug. |
| `ZOO_DEFAULT_BRANCH` | No (default `main`) | Fallback branch name when resolving refs. |

If `ZOO_SKILLS_GIT_DIR` is unset or invalid, `/api/ping` still works; skill and submission routes return **`503`** with code **`GIT_REMOTE_UNAVAILABLE`**.

### Repository layout (assumed)

```text
<ZOO_SKILLS_GIT_DIR>/
  skills/
    entry-skill/
      SKILL.md          # first # heading used as short description
      scripts/…
    code-review/
      SKILL.md
    zoo-cli/
      SKILL.md              # agent entry: autonomous zoo CLI use
  .zoo/
    submissions.json    # local PR/MR metadata (no GitHub/GitLab required)
```

- **`gitRef`** on each skill: `{branch}@{shortSha}` at default branch `HEAD` (e.g. `main@abc1234`).
- **tree / blob** paths are **relative to** `skills/<slug>/` (not including the `skills/<slug>` prefix in `path`).
- **Submissions (local Git semantics):** There is no PR host. `propose` records a branch + head SHA in `.zoo/submissions.json`. **`accept`** runs `git merge` of the proposal branch into `baseBranch`. **`fork`** creates `fork/{submissionId}/{skillSlug}` at the submission head.

## Sample repository

```bash
bash scripts/init_sample_skills_repo.sh /absolute/path/zoo-skills-sample
export ZOO_SKILLS_GIT_DIR=/absolute/path/zoo-skills-sample
```

## Setup

```bash
python3 -m pip install -e .
# or: uv pip install -e .
```

## Run

```bash
pnpm dev:service   # from monorepo root
# or:
python3 -m uvicorn zoo_service.main:app --reload --host 127.0.0.1 --port 43124
```

The former Hono (Node) stub was removed after API contract v0.2 approval.
