# zoo-v5 Service HTTP API 契约

**版本：** 0.1（文档草案）  
**受众：** Browser（`apps/web`）、CLI（`apps/cli`）共用同一 Service  
**HTTP 契约：** 本文档定义的 **path、method、JSON 字段与 Git 语义** 为权威；与实现语言无关。  
**Service 实现目标：** **FastAPI（Python）** + **Pydantic v2** 模型（请求/响应校验、OpenAPI 文档）。  
**类型来源（客户端）：** 以 [`@zoo-v5/contracts`](../../packages/contracts/src/index.ts)（TypeScript）为准；Service 侧 Pydantic 模型须与 JSON **字段名与形状一致**（camelCase 字段见 §2）。扩展字段在文末「待决问题」标注。  
**临时实现：** 仓库内 `apps/service` 当前为 **Hono（Node）stub**，仅用于联调 Browser/CLI；**在用户确认本契约后**，将替换为 FastAPI 实现，**不改变** 对外 HTTP JSON。

---

## 目录

1. [设计原则与 Git 语义](#1-设计原则与-git-语义)
2. [通用约定](#2-通用约定)
3. [认证（占位）](#3-认证占位)
4. [端点一览](#4-端点一览)
5. [端点详情](#5-端点详情)
6. [错误模型](#6-错误模型)
7. [流程时序图](#7-流程时序图)
8. [与 `@zoo-v5/contracts` 的对照](#8-与-zoo-v5contracts-的对照)
9. [待决问题](#9-待决问题)

---

## 1. 设计原则与 Git 语义

### 1.1 单一事实来源

- **Skill 的版本与历史以 Git 为准**（remote 上的 commits、branches、tags、PR/MR），**不**维护独立的「版本表」作为权威数据源。
- Service 暴露的是 **Git 操作的 HTTP 门面**：读库状态、触发 fetch/merge、创建/查询 PR/MR 元数据等；持久化仍以 Git 仓库为准。

### 1.2 术语

| 术语 | 含义 |
|------|------|
| `slug` | Skill 在库内的稳定标识（目录名或 registry 键），如 `entry-skill`。 |
| `gitRef` | 指向 Skill 内容的 Git 引用，建议格式 `{branch}@{shortSha}` 或 `{tag}`；客户端用于 pin 本地副本。 |
| `baseBranch` | 提案合并目标，默认 `main`。 |
| `branch` | 开发者本地修改所在 feature 分支名（须已 push 或 Service 可访问）。 |
| `headCommitSha` | 提案分支 tip 的完整或短 SHA，对应 PR/MR 的 head。 |
| `submission` | PR/MR 风格提案；`status`: `open` \| `merged` \| `forked`。 |
| **accept** | Maintainer 接受 → **Git merge**（或等价的 merge commit）到 `baseBranch`。 |
| **fork** | Maintainer 或社区 **分叉**：新 remote/新 branch 自 `headCommitSha` 继续演进，原提案可标记 `forked`。 |

### 1.3 客户端职责边界

| 客户端 | 典型职责 |
|--------|----------|
| CLI | `download` / `sync` / `pr propose`；本地 Git 操作（commit、push）在 CLI 或 Git 工具中完成，再调 Service 注册提案。 |
| Browser | 列表、评审 UI；同一 REST 契约，不重复业务规则。 |

### 1.4 Service 实现栈（FastAPI）

| 层 | 选型 | 说明 |
|----|------|------|
| HTTP 框架 | **FastAPI** | 路由挂载在 `/api`（`APIRouter(prefix="/api")` 或等价结构） |
| 模型 | **Pydantic `BaseModel`** | 与本文 JSON 一一对应；例：`PingResponse`、`SkillSummary`、`DownloadSkillsRequest` |
| 文档 | OpenAPI / Swagger | FastAPI 自动生成；应与本文端点表一致，差异视为 bug |
| Git 集成 | Python Git 库 / 托管 API | 实现细节不在契约内；行为须符合 §1 Git 语义 |
| 客户端类型 | `@zoo-v5/contracts`（TS） | Browser + CLI 继续引用 TS；**不**要求 CLI/Web 使用 Pydantic |

**Pydantic 与 TypeScript 同步原则：**

- 同一端点的 request/response **JSON 序列化结果** 与 `@zoo-v5/contracts` 一致（含 optional 字段、枚举字符串如 `status: "open" | "merged" | "forked"`）。
- 错误响应统一为 `ApiErrorBody` 形状（见 §6）；FastAPI 可用 `HTTPException(detail=...)` 或自定义 handler 输出 `{ "error", "code" }`。
- 契约变更流程：先更新 **本文档** → 更新 **`@zoo-v5/contracts`** → 更新 **Pydantic 模型** → 再改 FastAPI 路由；Hono stub 在 FastAPI 落地前可滞后，但不得长期偏离已批准契约。

**迁移说明：** 当前 monorepo 中的 **Hono stub 为临时方案**；契约评审通过后，以 FastAPI Service **替换** `apps/service` 的 Node 实现，端口与 `/api` 前缀保持不变（默认 `43124`），Browser 代理与 CLI `ZOO_API_URL` 无需因框架切换而改 JSON。

---

## 2. 通用约定

| 项 | 约定 |
|----|------|
| Base URL | `http(s)://{host}:{port}/api`（开发默认 port `43124`） |
| Content-Type | 请求/响应 JSON：`application/json; charset=utf-8` |
| 时间 | ISO 8601 UTC 字符串，如 `2026-10-31T13:00:00.000Z` |
| 成功 HTTP | `200 OK`（创建类操作亦可用 `201`，实现统一即可） |
| 错误体 | `ApiErrorBody`：`{ "error": string, "code"?: string }` |
| CORS | Browser 开发期允许；生产由部署策略决定 |
| JSON 字段命名 | 契约与 `@zoo-v5/contracts` 使用 **camelCase**（如 `gitRef`、`headCommitSha`）；FastAPI/Pydantic 需配置 alias 或 `model_config` 以保持 wire JSON 不变 |
| OpenAPI | FastAPI 生成的 schema 以本文档 + contracts 为准，不仅以 stub 为准 |

---

## 3. 认证（占位）

**当前阶段：** 可无认证（本地 stub）。  
**目标阶段（建议）：**

- Header：`Authorization: Bearer <token>`
- 角色（将来扩展，非 contracts 字段）：
  - **developer**：`download`、`sync`、`pr propose`、读列表
  - **maintainer**：`accept`、`fork`
- 未认证：`401`，body `{ "error": "Unauthorized", "code": "AUTH_REQUIRED" }`
- 无权限：`403`，body `{ "error": "Forbidden", "code": "FORBIDDEN" }`

CLI 与 Browser 使用同一 token 来源（环境变量 `ZOO_TOKEN` / 登录会话），实现细节留待「待决问题」。

---

## 4. 端点一览

| Method | Path | 说明 | contracts 类型 |
|--------|------|------|----------------|
| GET | `/health` | 健康检查（同 `/ping`） | `PingResponse` |
| GET | `/ping` | 连通性 / 版本探针 | `PingResponse` |
| GET | `/skills` | 列出 Skill 库 | `SkillSummary[]`（包装见下） |
| GET | `/skills/{slug}` | 单个 Skill | `SkillSummary`（包装见下） |
| POST | `/skills/download` | 下载（全部或指定） | `DownloadSkillsRequest` → `DownloadSkillsResponse` |
| POST | `/skills/sync` | 拉取库内最新 Skill | `SyncSkillsRequest` → `SyncSkillsResponse` |
| POST | `/submissions/propose` | 提交 PR/MR 提案 | `ProposeSubmissionRequest` → `ProposeSubmissionResponse` |
| GET | `/submissions` | 列出提案 | `GitSubmission[]`（包装见下） |
| GET | `/submissions/{id}` | 单个提案 | `GitSubmission`（包装见下） |
| POST | `/submissions/{id}/accept` | Maintainer 接受并 merge | 见 §5.9 |
| POST | `/submissions/{id}/fork` | Maintainer/策略允许时 fork | 见 §5.10 |
| POST | `/projects/context-init` | 新项目 entry skill 初始化（可选） | `ProjectContextInitRequest` → `ProjectContextInitResponse` |

> **实现注记：** **目标 Service 为 FastAPI**；当前 **Hono（Node）stub** 将 accept/fork 合并为 `POST /submissions/review` + `ReviewActionRequest.action`。目标契约以 **`/accept` 与 `/fork` 分立** 为准；FastAPI 实现应直接采用目标路径；Hono stub 在替换前可保留 review 端点（见 §9）。

---

## 5. 端点详情

### 5.1 GET `/health` · GET `/ping`

**Git 语义：** 无。

**Response `200` — `PingResponse`**

```json
{
  "ok": true,
  "service": "zoo-v5",
  "timestamp": "2026-10-31T13:00:00.000Z"
}
```

| 错误 | 条件 |
|------|------|
| — | 服务不可用由 TCP/网关返回，非 JSON 体 |

---

### 5.2 GET `/skills`

**Git 语义：** 返回库 catalog 在 **默认分支（或 catalog 索引 commit）** 上的当前视图；每条 `gitRef` 为客户端 pin 用。

**Response `200`**

```json
{
  "skills": [
    {
      "name": "Entry Skill",
      "slug": "entry-skill",
      "description": "Bootstrap agent context when starting a new project.",
      "gitRef": "main@abc1234"
    }
  ]
}
```

- `skills`：`SkillSummary[]`

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 401 | `AUTH_REQUIRED` | 启用认证但未带 token |
| 503 | `GIT_REMOTE_UNAVAILABLE` | 无法读 Git remote（扩展） |

---

### 5.3 GET `/skills/{slug}`

**Path：** `slug` — Skill 标识。

**Response `200`**

```json
{
  "skill": {
    "name": "Entry Skill",
    "slug": "entry-skill",
    "description": "...",
    "gitRef": "main@abc1234"
  }
}
```

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 404 | `SKILL_NOT_FOUND` | slug 不存在 |
| 401 | `AUTH_REQUIRED` | 启用认证 |

---

### 5.4 POST `/skills/download`

**用途：** CLI `zoo skills download --all` 或 `--name <slug>`；Browser 可选「安装到工作区」。

**Git 语义：**

- Service 解析 `gitRefs`，对客户端返回 **应 materialize 的 ref 列表**（archive/sparse-checkout/submodule 由客户端实现）。
- 不在此端点写 Git 历史；仅 **读** 指定 ref 的内容或元数据。

**Request — `DownloadSkillsRequest`**

```json
{ "all": true }
```

或

```json
{ "name": "entry-skill" }
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `all` | boolean | 与 `name` 二选一 | 下载库内全部 Skill |
| `name` | string | 与 `all` 二选一 | slug 或 display `name` |

**Response `200` — `DownloadSkillsResponse`**

```json
{
  "downloaded": ["entry-skill", "code-review"],
  "gitRefs": {
    "entry-skill": "main@abc1234",
    "code-review": "main@def5678"
  },
  "message": "Refs resolved; client should checkout at pinned SHAs."
}
```

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 400 | `INVALID_REQUEST` | 未传 `all` 也未传 `name` |
| 404 | `SKILL_NOT_FOUND` | `name` 无匹配 |
| 401 | `AUTH_REQUIRED` | 启用认证 |

---

### 5.5 POST `/skills/sync`

**用途：** CLI `zoo sync`；将本地或 agent 工作区与 **库 remote 最新 ref** 对齐。

**Git 语义：**

- 等价于对 skill 子路径或 monorepo 执行 **`git fetch` + fast-forward merge/rebase 到 pinned ref**（具体策略由客户端执行；Service 返回 **服务端认定的最新 `gitRef`** 列表）。

**Request — `SyncSkillsRequest`**

```json
{}
```

或子集：

```json
{ "names": ["entry-skill"] }
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `names` | string[] | 否 | 省略则 sync 全库 |

**Response `200` — `SyncSkillsResponse`**

```json
{
  "synced": ["entry-skill", "code-review"],
  "message": "Latest refs from origin; client should fetch and merge."
}
```

**扩展（文档建议，非 contracts 必填）：** 可增加 `gitRefs: Record<string, string>` 与 download 对称，便于 CLI 一次完成 pin。

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 409 | `SYNC_CONFLICT` | remote 与本地分叉需人工解决（扩展） |
| 503 | `GIT_REMOTE_UNAVAILABLE` | fetch 失败 |
| 401 | `AUTH_REQUIRED` | 启用认证 |

---

### 5.6 POST `/submissions/propose`

**用途：** CLI `zoo pr propose`；开发者在 **本地 branch 已 commit（建议已 push）** 后，向库发起 PR/MR 提案。

**Git 语义：**

- Service 在 Git 托管（GitHub/GitLab 等）创建或登记 **PR/MR**：`head` = `{branch}` @ `headCommitSha`，`base` = `baseBranch`。
- `submission.id` 为平台 PR/MR id 或内部稳定 id，**不**替代 commit SHA。

**Request — `ProposeSubmissionRequest`**

```json
{
  "skillName": "entry-skill",
  "branch": "tune/entry-skill-welcome",
  "baseBranch": "main",
  "title": "Refine entry skill onboarding copy",
  "description": "Optional body markdown."
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `skillName` | string | 是 | 被修改 Skill 的 slug |
| `branch` | string | 是 | 含本地修改的 feature 分支 |
| `baseBranch` | string | 否 | 默认 `main` |
| `title` | string | 是 | PR/MR 标题 |
| `description` | string | 否 | PR/MR 正文 |

**Response `200` — `ProposeSubmissionResponse`**

```json
{
  "submission": {
    "id": "sub-001",
    "kind": "pr",
    "skillName": "entry-skill",
    "branch": "tune/entry-skill-welcome",
    "baseBranch": "main",
    "headCommitSha": "c0ffee1",
    "status": "open",
    "title": "Refine entry skill onboarding copy"
  },
  "message": "Proposal opened against Git history."
}
```

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 400 | `INVALID_REQUEST` | 缺少 branch/title 等 |
| 404 | `SKILL_NOT_FOUND` | skillName 无效 |
| 409 | `BRANCH_NOT_FOUND` | remote 上无 branch 或 SHA 不可解析 |
| 401 | `AUTH_REQUIRED` | 启用认证 |

---

### 5.7 GET `/submissions`

**Git 语义：** 列出 **open/merged/forked** 提案；过滤条件可扩展 query（见 §9）。

**Response `200`**

```json
{
  "submissions": [
    {
      "id": "sub-001",
      "kind": "pr",
      "skillName": "entry-skill",
      "branch": "tune/entry-skill-welcome",
      "baseBranch": "main",
      "headCommitSha": "c0ffee1",
      "status": "open",
      "title": "Refine entry skill onboarding copy"
    }
  ]
}
```

- `submissions`：`GitSubmission[]`

**Errors：** 401 `AUTH_REQUIRED`

---

### 5.8 GET `/submissions/{id}`

**Response `200`**

```json
{
  "submission": {
    "id": "sub-001",
    "kind": "pr",
    "skillName": "entry-skill",
    "branch": "tune/entry-skill-welcome",
    "baseBranch": "main",
    "headCommitSha": "c0ffee1",
    "status": "open",
    "title": "..."
  }
}
```

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 404 | `SUBMISSION_NOT_FOUND` | id 不存在 |

---

### 5.9 POST `/submissions/{id}/accept`

**用途：** Maintainer **接受**提案。

**Git 语义：**

- 对托管 PR/MR 执行 **merge**（merge commit / squash / rebase merge 策略由平台配置决定）。
- 成功后 `submission.status` → `merged`；Skill 库 `main`（或 `baseBranch`）tip 前进，**新版本即新的 commit SHA**，无需写版本表。

**Request：** 空 body `{}` 或（扩展）：

```json
{
  "mergeStrategy": "merge" 
}
```

**Response `200` — 与 `ReviewActionResponse` 同形**

```json
{
  "submission": {
    "id": "sub-001",
    "kind": "pr",
    "skillName": "entry-skill",
    "branch": "tune/entry-skill-welcome",
    "baseBranch": "main",
    "headCommitSha": "c0ffee1",
    "status": "merged",
    "title": "..."
  },
  "message": "Merged into baseBranch."
}
```

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 404 | `SUBMISSION_NOT_FOUND` | |
| 409 | `NOT_MERGEABLE` | 冲突或未通过检查 |
| 403 | `FORBIDDEN` | 非 maintainer |
| 401 | `AUTH_REQUIRED` | |

---

### 5.10 POST `/submissions/{id}/fork`

**用途：** Maintainer 或策略允许时 **fork**，从提案 head 开新 lineage。

**Git 语义：**

- **fork** = 新 remote 或新 branch（如 `fork/{user}/{skill}`）指向 `headCommitSha`，与原库 PR 解耦；`submission.status` → `forked`。
- 不自动 merge 到 `baseBranch`。

**Request：** 空 body `{}` 或（扩展）：

```json
{
  "targetRemote": "fork-org/zoo-skills-fork"
}
```

**Response `200` — `ReviewActionResponse` 同形**

```json
{
  "submission": {
    "id": "sub-001",
    "status": "forked",
    "headCommitSha": "c0ffee1",
    "branch": "tune/entry-skill-welcome",
    "baseBranch": "main",
    "kind": "pr",
    "skillName": "entry-skill",
    "title": "..."
  },
  "message": "Fork created at headCommitSha."
}
```

**Errors：** 404 / 403 / 409（fork 名冲突）/ 401

---

### 5.11 POST `/projects/context-init`（可选 · Entry skill）

**用途：** 新项目用 **entry skill** 初始化 agent 上下文。

**Git 语义：** 创建 `project/{projectName}/context` 类 branch 并 seed 文件（stub 仅返回 branch 名）。

**Request — `ProjectContextInitRequest`**

```json
{
  "projectName": "my-app",
  "entrySkillSlug": "entry-skill"
}
```

**Response `200` — `ProjectContextInitResponse`**

```json
{
  "projectName": "my-app",
  "entrySkillSlug": "entry-skill",
  "contextBranch": "project/my-app/context",
  "message": "Context branch created (stub)."
}
```

---

## 6. 错误模型

所有错误 JSON 优先使用 `ApiErrorBody`：

```json
{
  "error": "Human-readable message",
  "code": "SKILL_NOT_FOUND"
}
```

| HTTP | 用途 |
|------|------|
| 400 | 参数非法 |
| 401 | 未认证 |
| 403 | 无权限（maintainer 操作） |
| 404 | 资源不存在 |
| 409 | Git/PR 冲突或状态不允许 |
| 503 | Git remote / 托管不可用 |

---

## 7. 流程时序图

典型开发者 + Maintainer 路径（Git 为真相源）：

```mermaid
sequenceDiagram
  autonumber
  participant Dev as Developer (CLI)
  participant Web as Browser
  participant Svc as Service (FastAPI target)
  participant Git as Git remote / PR host

  Dev->>Svc: POST /skills/download { all | name }
  Svc->>Git: resolve refs (read)
  Git-->>Svc: gitRefs @ SHAs
  Svc-->>Dev: DownloadSkillsResponse
  Dev->>Dev: local edit + git commit (+ push)

  Dev->>Svc: POST /submissions/propose { branch, skillName, title }
  Svc->>Git: open PR/MR (head branch → base)
  Git-->>Svc: submission id + headCommitSha
  Svc-->>Dev: ProposeSubmissionResponse
  Web->>Svc: GET /submissions
  Svc-->>Web: open submissions list

  alt accept
    Web->>Svc: POST /submissions/{id}/accept
    Svc->>Git: merge PR/MR
    Git-->>Svc: merged tip on baseBranch
    Svc-->>Web: status merged
  else fork
    Web->>Svc: POST /submissions/{id}/fork
    Svc->>Git: create fork ref at headCommitSha
    Git-->>Svc: fork remote/branch
    Svc-->>Web: status forked
  end

  Dev->>Svc: POST /skills/sync {}
  Svc->>Git: fetch latest catalog refs
  Git-->>Svc: updated gitRefs
  Svc-->>Dev: SyncSkillsResponse
  Dev->>Dev: git fetch && merge to pinned refs
```

---

## 8. 与 `@zoo-v5/contracts` / Pydantic 的对照

**TypeScript（Browser、CLI）：** `@zoo-v5/contracts`  
**Python（Service 目标）：** 与下表同名的 Pydantic 模型（建议包路径如 `apps/service` 内 `schemas/` 或 `models/`，具体布局待 FastAPI 落地时定）

| contracts / Pydantic 类型 | 文档端点 |
|----------------|----------|
| `PingResponse` | `/health`, `/ping` |
| `SkillSummary` | `/skills`, `/skills/{slug}` |
| `DownloadSkillsRequest/Response` | `/skills/download` |
| `SyncSkillsRequest/Response` | `/skills/sync` |
| `ProposeSubmissionRequest/Response` | `/submissions/propose` |
| `GitSubmission` | `/submissions`, `/submissions/{id}` |
| `ReviewActionRequest/Response` | **目标：** `/accept`、`/fork` 拆分；**当前 stub：** `POST /submissions/review` + `action: "accept"\|"fork"` |
| `ProjectContextInitRequest/Response` | `/projects/context-init` |
| `ApiErrorBody` | 所有 4xx/5xx JSON 错误 |

**建议在 `@zoo-v5/contracts` 与 Pydantic 中同步增加（文档已用）：**

- `GetSubmissionResponse { submission: GitSubmission }`
- `SyncSkillsResponse.gitRefs?: Record<string, string>`
- 错误码常量枚举或 union type（TS）；Python 可用 `Literal` / `StrEnum`

---

## 9. 待决问题

1. **accept/fork 路径：** 目标契约采用 `/submissions/{id}/accept` 与 `/fork`；是否与现有 `POST /submissions/review` 长期并存？
2. **`gitRef` 格式：** 是否标准化为 `{branch}@{sha7}`，是否包含 tag？
3. **sync 响应：** 是否必须在 `SyncSkillsResponse` 中返回 `gitRefs`（与 download 对称）？
4. **propose 前置条件：** 是否强制 `branch` 已 push？Service 是否校验 `headCommitSha` 与 skill 路径有关？
5. **PR 托管：** GitHub / GitLab / 纯 Git 无 PR — `kind: pr | mr` 与 `id` 映射规则？
6. **fork 产物：** 新 org/repo 还是仅新 branch？CLI 如何发现 fork remote？
7. **认证：** Bearer 签发方、maintainer 角色绑定方式；CLI 凭据存储。
8. **分页：** `GET /skills`、`GET /submissions` 是否需要 `cursor` / `limit`？
9. **Webhook：** merge 完成后是否通知 CLI/Browser（Out of band）还是仅依赖 sync？
10. **FastAPI 工程布局：** Python 依赖管理（uv/poetry）、与 pnpm monorepo 的编排方式（`pnpm dev:service` 是否改为 `uvicorn` 包装脚本）。

---

*本文档描述 HTTP 契约与 FastAPI 实现目标；**不在契约批准前** 用 FastAPI 替换 Hono stub。批准后：更新 `@zoo-v5/contracts` → Pydantic 模型 → FastAPI 路由；Browser/CLI 仅随 JSON 变更而改。*
