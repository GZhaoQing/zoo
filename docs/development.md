# 开发说明

仓库首页 [README](../README.md) 写给使用者。这篇说明怎么在本机把 zoo 跑起来。

**Skill management & collaboration** — a skill-centric library with related scripts and light docs.

**Package manager:** [pnpm](https://pnpm.io/) workspaces.

## Product vision

| Flow | Who | What (stubbed here) |
|------|-----|---------------------|
| **Entry skill** | New project | One entry skill + CLI help to initialize agent context (`POST /api/projects/context-init`). |
| **Skill tuning** | Developer | Refine skills locally, then **`zoo pr propose`** to open a Git-backed PR/MR-style submission. |
| **Maintainers** | Maintainer | **Accept** → merge; **fork** → fork (`POST /api/submissions/{id}/accept` \| `/fork`). |

**Versioning:** Git is the source of truth (commits, branches, PR/MR review). There is no parallel custom version table — submissions map to branches and SHAs; accept merges; fork creates a forked line of history.

## Three-layer architecture

```text
┌─────────────┐     ┌─────────────┐
│  Browser    │     │    CLI      │
│  apps/web   │     │  apps/cli   │
│  Vue+Vite   │     │  citty      │
│  shadcn-vue │     │  `zoo`      │
└──────┬──────┘     └──────┬──────┘
       │    HTTP /api     │
       └────────┬─────────┘
                ▼
       ┌─────────────────┐
       │     Service     │
       │  apps/service   │
       │  FastAPI + Py   │
       └────────┬────────┘
                │
       ┌────────▼────────┐
       │   contracts     │
       │ packages/       │
       │ contracts       │
       └─────────────────┘
```

Shared request/response types live in **`@zoo/contracts`** and are used by the service, CLI, and web client.

## Repository layout

| Path | Package | Role |
|------|---------|------|
| `apps/web` | `@zoo/web` | Browser UI (Vue 3, Tailwind v4, shadcn-vue) |
| `apps/service` | `@zoo/service` | HTTP API — **FastAPI** + Pydantic v2 (default port **43124**) |
| `apps/cli` | `@zoo/cli` | `zoo` CLI |
| `packages/contracts` | `@zoo/contracts` | API types |

## English — run locally

### Prerequisites

- Node.js 20+ and **pnpm** (web + CLI)
- **Python 3.11+** (service)
- Python deps: **`uv`** (recommended) or **`pip`** + venv

### Install

```bash
pnpm install
cd apps/service && python3 -m pip install -e .
# or: uv sync   (from apps/service, if using uv)
```

### Development

Terminal A — API (FastAPI / uvicorn):

```bash
pnpm dev:service
```

Terminal B — web (proxies `/api` → service):

```bash
pnpm dev:web
```

Or both:

```bash
pnpm dev
```

- Web: [http://localhost:43123](http://localhost:43123) — skill list → file tree + markdown/code preview (`/skills/:slug`)
- API: [http://localhost:43124/api/ping](http://localhost:43124/api/ping)

**Service Git backend:** set **`ZOO_SKILLS_GIT_DIR`** to an absolute path of a local skills repository (see [`apps/service/README.md`](../apps/service/README.md)). Create a sample with `bash apps/service/scripts/init_sample_skills_repo.sh /path/to/zoo-skills-sample`.

### CLI (service must be running)

```bash
pnpm zoo ping
pnpm zoo skills download --all
pnpm zoo skills download --name entry-skill
pnpm zoo skills download --all --dir ./my-agent/.agents/skills
pnpm zoo sync
pnpm zoo sync --dir .agents/skills
pnpm zoo pr propose --skill entry-skill --branch tune/welcome --title "Refine copy"
pnpm zoo pr propose --skill entry-skill --branch tune/welcome --title "Refine copy" --dir .agents/skills
```

After `pnpm build`, you can also run **`pnpm exec zoo --help`** (uses the `zoo` bin from `@zoo/cli`).

Override API base: `ZOO_API_URL=http://localhost:43124/api`

**CLI + local Git workspace**

| Variable | Purpose |
|----------|---------|
| `ZOO_SKILLS_GIT_DIR` | Same skills repo as the service — used to `git archive` materialized copies |
| `ZOO_SKILLS_LOCAL_DIR` | Where skills land (default `./skills`); overridden per command with `--dir` |

```bash
export ZOO_SKILLS_GIT_DIR=/path/to/zoo-skills-sample
pnpm zoo skills download --all
pnpm zoo sync
# Edit the skill directory (the folder that contains SKILL.md) on a branch inside $ZOO_SKILLS_GIT_DIR, commit, then:
pnpm zoo pr propose --skill entry-skill --branch tune/my-edit --title "My change"
```

### CLI runtime modes

The **`zoo`** command surface is unchanged; set **`ZOO_MODE`** (or `.zoo/config.json`) to pick the backend:

| Mode | When |
|------|------|
| **`cs`** (default) | FastAPI service running + `ZOO_SKILLS_GIT_DIR` for materialization |
| **`local`** | No service — CLI uses the skills Git repo directly |
| **`hosted`** | Remote skills repo URL (`ZOO_HOSTED_REMOTE_URL`) — clone/fetch + push on propose |

Details, config schema, examples, and **acceptance tests**: [`apps/cli/README.md`](../apps/cli/README.md). Run **`pnpm test`** (unit + cs/local acceptance).

### Build

```bash
pnpm build
```

### shadcn-vue (web only)

From `apps/web`:

```bash
pnpm dlx shadcn-vue@latest add <component>
```

---

## 中文

### 产品概要

zoo 是 **Skill 管理与协作** 产品：以 Skill 库为核心，附带脚本与轻量文档。

- **版本与评审**：以 **Git** 为准（提交、分支、PR/MR），不用独立版本表；提交对应分支与 commit；接受即合并；分叉即 fork 新分支/仓库（当前为占位实现）。
- **三层架构**：浏览器（Vue + shadcn-vue）、CLI（`zoo`）、服务（**FastAPI**），共用 `@zoo/contracts` 类型。
- **Service 数据：** 设置 **`ZOO_SKILLS_GIT_DIR`** 为本地 skills Git 仓库绝对路径（布局见 `apps/service/README.md`）。

### 环境要求

- Node.js 20+、pnpm（Web / CLI）
- Python 3.11+（Service）
- 推荐 **uv** 管理 Python 依赖；亦可用 `pip install -e apps/service`

### 安装

```bash
pnpm install
cd apps/service && python3 -m pip install -e .
```

### 本地运行

```bash
pnpm dev:service   # 端口 43124（需 export ZOO_SKILLS_GIT_DIR=…）
pnpm dev:web       # 端口 43123；首页进入 skill，浏览文件树与预览
# 或 pnpm dev 同时启动 web + service
```

### CLI 命令

```bash
pnpm zoo ping
export ZOO_SKILLS_GIT_DIR=/path/to/zoo-skills-sample
pnpm zoo skills download --all
pnpm zoo sync
# 在 $ZOO_SKILLS_GIT_DIR 内分支上修改含 SKILL.md 的目录并 commit 后：
pnpm zoo pr propose --skill entry-skill --branch tune/my-edit --title "优化文案"
```

### 构建

```bash
pnpm build
```
