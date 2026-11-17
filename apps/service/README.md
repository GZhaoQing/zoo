# @zoo-v5/service

FastAPI + Pydantic v2 implementation of [`docs/api-contract.md`](../../docs/api-contract.md).

## Configuration

| Variable | Required | Description |
|----------|----------|-------------|
| **`ZOO_SKILLS_GIT_DIR`** | **Yes** (for skill/Git APIs) | Absolute path to a **local Git repository** (normal working tree or bare). Skill data is read from this repo. |
| `ZOO_SKILLS_PREFIX` | No (default `skills`) | Top-level directory. Every `SKILL.md` under it is a skill; parent folders are categories. |
| `ZOO_DEFAULT_BRANCH` | No (default `main`) | Fallback branch name when resolving refs. |

If `ZOO_SKILLS_GIT_DIR` is unset or invalid, `/api/ping` still works; skill and submission routes return **`503`** with code **`GIT_REMOTE_UNAVAILABLE`**.

### Repository layout (assumed)

```text
<ZOO_SKILLS_GIT_DIR>/
  skills/
    workflow/
      entry-skill/
        SKILL.md            # first # heading used as short description
        scripts/…
    review/
      code-review/
        SKILL.md
    tooling/
      zoo-cli/
        SKILL.md            # agent entry: autonomous zoo CLI use
    dave/
      SKILL.md              # directly under skills/: no category
  .zoo/
    submissions.json        # local PR/MR metadata (no GitHub/GitLab required)
```

- Discovery walks `skills/` and treats every directory that contains `SKILL.md` as a skill. The folder name is the slug. Parent directories under `skills/` are the category (`workflow/entry-skill` → category `workflow`). A skill that sits directly under `skills/` has no category.
- The slug must be unique across the tree. Two `SKILL.md` folders with the same name are an error.
- **`gitRef`** on each skill: `{branch}@{shortSha}` at default branch `HEAD` (e.g. `main@abc1234`).
- **tree / blob** paths are **relative to** the skill directory (`skills/<path>/`), not including that prefix in `path`.
- **`SkillSummary.path`** is the path under the prefix (`workflow/entry-skill` or `dave`). **`category`** is set only when the skill is nested.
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
