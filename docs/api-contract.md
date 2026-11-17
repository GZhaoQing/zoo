# zoo-v5 Service HTTP API 契约

**版本：** 0.2（文档草案）  
**受众：** Browser（`apps/web`）、CLI（`apps/cli`）共用同一 Service  
**HTTP 契约：** 本文档定义的 **path、method、JSON 字段与 Git 语义** 为权威；与实现语言无关。  
**Service 实现目标：** **FastAPI（Python）** + **Pydantic v2** 模型（请求/响应校验、OpenAPI 文档）。  
**类型来源（客户端）：** 以 [`@zoo-v5/contracts`](../../packages/contracts/src/index.ts)（TypeScript）为准；Service 侧 Pydantic 模型须与 JSON **字段名与形状一致**（camelCase 字段见 §2）。扩展字段在文末「待决问题」标注。  
**临时实现：** 仓库内 `apps/service` 当前为 **Hono（Node）stub**，仅用于联调 Browser/CLI；**在用户确认本契约后**，将替换为 FastAPI 实现，**不改变** 对外 HTTP JSON。

---

## 目录

1. [设计原则、Git 语义与 Service 实现栈（FastAPI）](#1-设计原则与-git-语义)
2. [通用约定](#2-通用约定)
3. [认证（占位）](#3-认证占位)
4. [端点一览](#4-端点一览)
5. [端点详情](#5-端点详情)
6. [错误模型](#6-错误模型)
7. [流程时序图](#7-流程时序图)
8. [与 `@zoo-v5/contracts` / Pydantic 的对照](#8-与-zoo-v5contracts--pydantic-的对照)
9. [待决问题](#9-待决问题)

---

## 1. 设计原则与 Git 语义

### 1.1 单一事实来源

- **Skill 的版本与历史以 Git 为准**（remote 上的 commits、branches、tags、PR/MR），**不**维护独立的「版本表」作为权威数据源。
- Service 暴露的是 **Git 操作的 HTTP 门面**：读库状态、触发 fetch/merge、创建/查询 PR/MR 元数据等；持久化仍以 Git 仓库为准。

### 1.2 术语

| 术语 | 含义 |
|------|------|
| `slug` | Skill 在库内的稳定标识，如 `entry-skill`。全局唯一，不包含分类。 |
| `path` | Skill 目录相对 skills 前缀的路径。嵌套时为上级目录加 slug，例如 `workflow/entry-skill`；直接放在前缀下时为 slug。 |
| `category` | `path` 去掉最后一段。Skill 直接放在前缀下时不出现。 |
| `gitRef` | 指向 Skill 内容的 Git 引用，建议格式 `{branch}@{shortSha}` 或 `{tag}`；客户端用于 pin 本地副本。 |
| `baseBranch` | 提案合并目标，默认 `main`。 |
| `branch` | 开发者本地修改所在 feature 分支名（须已 push 或 Service 可访问）。 |
| `headCommitSha` | 提案分支 tip 的完整或短 SHA，对应 PR/MR 的 head。 |
| `submission` | PR/MR 风格提案；`status`: `open` \| `merged` \| `forked`。 |
| **accept** | Maintainer 接受 → **Git merge**（或等价的 merge commit）到 `baseBranch`。 |
| **fork** | Maintainer 或社区 **分叉**：新 remote/新 branch 自 `headCommitSha` 继续演进，原提案可标记 `forked`。 |
| `path` | Skill 仓库内相对路径（POSIX，`/` 分隔），如 `SKILL.md`、`scripts/run.sh`。 |
| `resolvedCommitSha` | Service 将 `gitRef` 解析后的 commit SHA（完整或标准短格式）。 |
| `tree` / **blob** | Git tree 对象（目录 listing）与 blob 对象（文件内容）；Browser 浏览 Skill 文件时使用。 |

### 1.3 客户端职责边界

| 客户端 | 典型职责 |
|--------|----------|
| CLI | `download` / `sync` / `pr propose`；本地 Git 操作（commit、push）在 CLI 或 Git 工具中完成，再调 Service 注册提案。 |
| Browser | Skill 列表、评审 UI、**Skill 文件树与 blob 预览**（只读）；同一 REST 契约，不重复业务规则。 |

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

## 3. 认证（可选 · 占位）

**本地 / 开发默认：** 全部端点可 **无认证** 访问（与当前 stub 一致）。生产与多租户场景再启用。

### 3.1 Bearer（API 调用）

启用认证后，受保护端点要求：

- Header：`Authorization: Bearer <accessToken>`
- 角色（扩展字段，非 login 响应必填）：
  - **developer**：`download`、`sync`、`pr propose`、读 Skill/文件树/blob
  - **maintainer**：`accept`、`fork`
- 未认证：`401`，body `{ "error": "Unauthorized", "code": "AUTH_REQUIRED" }`
- 无权限：`403`，body `{ "error": "Forbidden", "code": "FORBIDDEN" }`

CLI：`ZOO_TOKEN` 或 `login` 后写入本地凭据；Browser：内存 / httpOnly cookie（实现待定）。

### 3.2 可选登录（Browser / CLI）

**契约类型（待加入 `@zoo-v5/contracts`）：** `LoginRequest`、`LoginResponse`、`AuthMeResponse`、`LogoutResponse`。

| Method | Path | 说明 | 必填认证 |
|--------|------|------|----------|
| POST | `/auth/login` | 用户名/邮箱 + 密码（或 dev 固定账号）换 token | 否 |
| GET | `/auth/me` | 当前用户与角色 | Bearer |
| POST | `/auth/logout` | 作废 refresh / 客户端清 session（无状态 JWT 可为 no-op） | 可选 Bearer |

**POST `/auth/login` — `LoginRequest`**

```json
{
  "username": "dev",
  "password": "dev"
}
```

**Response `200` — `LoginResponse`**

```json
{
  "accessToken": "eyJ...",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": "u-001",
    "displayName": "Developer",
    "roles": ["developer"]
  }
}
```

**GET `/auth/me` — `AuthMeResponse`**

```json
{
  "user": {
    "id": "u-001",
    "displayName": "Developer",
    "roles": ["developer", "maintainer"]
  }
}
```

**POST `/auth/logout` — `LogoutResponse`**

```json
{ "ok": true }
```

### 3.3 OAuth 占位（可选）

第三方登录 **不在 v0.2 实现范围**，仅预留路径供 FastAPI 后续接入：

| Method | Path | 说明 |
|--------|------|------|
| GET | `/auth/oauth/{provider}/authorize` | 302 到 IdP；`provider` 如 `github`、`gitlab` |
| GET | `/auth/oauth/{provider}/callback` | OAuth code 交换，响应同 `LoginResponse` 或 302 回 Web 并带 token |

本地开发可 **跳过** §3.2–3.3，直接调用业务 API。

---


## 4. 端点一览

| Method | Path | 说明 | contracts 类型 |
|--------|------|------|----------------|
| GET | `/health` | 健康检查（同 `/ping`） | `PingResponse` |
| GET | `/ping` | 连通性 / 版本探针 | `PingResponse` |
| GET | `/skills` | 列出 Skill 库 | `SkillSummary[]`（包装见下） |
| GET | `/skills/{slug}` | 单个 Skill | `SkillSummary`（包装见下） |
| GET | `/skills/{slug}/tree` | Skill 内目录 listing（指定 `gitRef`） | `SkillTreeResponse` |
| GET | `/skills/{slug}/blob` | 单文件内容预览（GitHub blob 风格） | `SkillBlobResponse` |
| POST | `/auth/login` | 可选登录，换取 Bearer token | `LoginRequest` → `LoginResponse` |
| GET | `/auth/me` | 当前登录用户 | `AuthMeResponse` |
| POST | `/auth/logout` | 可选登出 | `LogoutResponse` |
| GET | `/auth/oauth/{provider}/authorize` | OAuth 授权跳转（占位） | — |
| GET | `/auth/oauth/{provider}/callback` | OAuth 回调（占位） | `LoginResponse` |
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
      "gitRef": "main@abc1234",
      "path": "workflow/entry-skill",
      "category": "workflow"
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
    "gitRef": "main@abc1234",
    "path": "workflow/entry-skill",
    "category": "workflow"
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
  "paths": {
    "entry-skill": "workflow/entry-skill",
    "code-review": "review/code-review"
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

### 5.12 GET `/skills/{slug}/tree`

**用途：** Browser **Skill 文件树 / 目录浏览**（类似 GitHub 仓库目录 listing）；CLI 可选用于探测 Skill 布局。

**Git 语义：**

- 在 Skill 对应 Git 路径（monorepo 子目录或独立 repo）上，于 **`gitRef` 解析得到的 tree** 中列出 `path` 下直接子项（非递归全树，除非 query `recursive=true` 扩展）。
- 返回条目来自 **Git tree 对象**，不是本地磁盘缓存。

**Query**

| 参数 | 必填 | 说明 |
|------|------|------|
| `gitRef` | 是 | 与 `SkillSummary.gitRef` 同格式；缺省不允许 |
| `path` | 否 | 目录相对路径，默认 `""`（Skill 根） |
| `recursive` | 否 | 默认 `false`；`true` 时返回整棵子树（大 Skill 需分页，见 §9） |

**Response `200` — `SkillTreeResponse`（契约扩展）**

```json
{
  "slug": "entry-skill",
  "gitRef": "main@abc1234",
  "resolvedCommitSha": "abc1234567890abcdef",
  "path": "scripts",
  "entries": [
    { "name": "run.sh", "path": "scripts/run.sh", "type": "file", "sizeBytes": 128, "objectSha": "blo..." },
    { "name": "lib", "path": "scripts/lib", "type": "dir", "objectSha": "tre..." }
  ]
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `entries[].type` | `"file"` \| `"dir"` | 文件或子目录 |
| `entries[].path` | string | 相对 Skill 根路径 |
| `entries[].sizeBytes` | number | 可选；目录可省略 |
| `entries[].objectSha` | string | 可选；Git blob/tree id |

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 400 | `INVALID_REQUEST` | 缺少 `gitRef` |
| 404 | `SKILL_NOT_FOUND` | slug 无效 |
| 404 | `PATH_NOT_FOUND` | path 非目录或不存在 |
| 401 | `AUTH_REQUIRED` | 启用认证且未登录 |
| 503 | `GIT_REMOTE_UNAVAILABLE` | 无法读 tree |

---

### 5.13 GET `/skills/{slug}/blob`

**用途：** Browser **文件预览**（类似 GitHub blob view）：Markdown / 文本 / 可识别语言的源码高亮由前端完成；Service 返回 **原始内容** 与类型元数据。

**Git 语义：**

- 在 `gitRef` 解析的 commit 上，读取 `path` 对应 **Git blob** 快照（不可变内容）。
- 大文件：超过 `maxBytes`（Service 配置，建议默认 **512 KiB**，可响应头 `X-Zoo-Max-Blob-Bytes` 告知）时 `truncated: true`，`content` 仅前 N 字节。

**Query**

| 参数 | 必填 | 说明 |
|------|------|------|
| `gitRef` | 是 | pin 版本 |
| `path` | 是 | 文件相对路径，如 `SKILL.md` |
| `encoding` | 否 | 默认 `utf-8`；二进制请求 `base64` |

**Response `200` — `SkillBlobResponse`（契约扩展）**

```json
{
  "slug": "entry-skill",
  "gitRef": "main@abc1234",
  "resolvedCommitSha": "abc1234567890abcdef",
  "path": "SKILL.md",
  "content": "# Entry Skill\n\n...",
  "encoding": "utf-8",
  "contentType": "text/markdown",
  "language": "markdown",
  "sizeBytes": 2048,
  "truncated": false,
  "maxBytes": 524288
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `contentType` | string | MIME，如 `text/plain`、`text/markdown`、`application/json` |
| `language` | string | 可选；高亮提示：`markdown`、`typescript`、`python`、`shell` 等 |
| `encoding` | `"utf-8"` \| `"base64"` | 文本 UTF-8 或 Base64（二进制） |
| `truncated` | boolean | 是否因大小限制截断 |
| `maxBytes` | number | 本次响应允许的最大字节（便于 UI 提示「下载完整文件」） |

**可选扩展（query `render=html`）：** 对 `text/markdown` 返回额外字段 `renderedHtml`（服务端 CommonMark 渲染）；默认 **不** 渲染，由 Browser 本地渲染即可。

**Errors**

| HTTP | code | 场景 |
|------|------|------|
| 400 | `INVALID_REQUEST` | 缺少 `path` / `gitRef` |
| 404 | `SKILL_NOT_FOUND` | slug 无效 |
| 404 | `PATH_NOT_FOUND` | 非文件或不存在 |
| 413 | `BLOB_TOO_LARGE` | 超过硬上限且不允许截断（若实现 strict 模式） |
| 401 | `AUTH_REQUIRED` | 启用认证 |
| 503 | `GIT_REMOTE_UNAVAILABLE` | 无法读 blob |

---

### 5.14 认证端点摘要

详细请求/响应见 **§3.2–3.3**。FastAPI 实现建议独立 `auth` router；**本地 dev 可不挂载强制依赖**，与业务路由解耦。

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
| 413 | 实体过大（blob 严格模式） |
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

### 7.1 Browser：Skill 文件浏览（只读）

```mermaid
sequenceDiagram
  autonumber
  participant Web as Browser
  participant Svc as Service (FastAPI)
  participant Git as Git remote

  opt optional login (dev 可跳过)
    Web->>Svc: POST /auth/login
    Svc-->>Web: LoginResponse (Bearer)
  end

  Web->>Svc: GET /skills/{slug}? 
  Note over Web,Svc: 或列表已有 gitRef
  Web->>Svc: GET /skills/{slug}/tree?gitRef=&path=
  Svc->>Git: ls-tree @ resolvedCommitSha
  Git-->>Svc: tree entries
  Svc-->>Web: SkillTreeResponse

  Web->>Svc: GET /skills/{slug}/blob?gitRef=&path=SKILL.md
  Svc->>Git: read blob @ path
  Git-->>Svc: bytes
  Svc-->>Web: SkillBlobResponse (contentType, truncated)
  Web->>Web: render markdown / highlight
```

---

## 8. 与 `@zoo-v5/contracts` / Pydantic 的对照

**TypeScript（Browser、CLI）：** `@zoo-v5/contracts`  
**Python（Service 目标）：** 与下表同名的 Pydantic 模型（建议包路径如 `apps/service` 内 `schemas/` 或 `models/`，具体布局待 FastAPI 落地时定）

| contracts / Pydantic 类型 | 文档端点 |
|----------------|----------|
| `PingResponse` | `/health`, `/ping` |
| `SkillSummary` | `/skills`, `/skills/{slug}` |
| `SkillTreeResponse` / `SkillTreeEntry` | `/skills/{slug}/tree` |
| `SkillBlobResponse` | `/skills/{slug}/blob` |
| `LoginRequest` / `LoginResponse` | `/auth/login` |
| `AuthMeResponse` | `/auth/me` |
| `LogoutResponse` | `/auth/logout` |
| （占位）OAuth callback | `/auth/oauth/{provider}/*` |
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
- `SkillTreeEntry`、`SkillTreeResponse`
- `SkillBlobResponse`（含 `truncated`、`maxBytes`、`language`）
- `LoginRequest`、`LoginResponse`、`AuthMeResponse`、`LogoutResponse`
- 错误码常量枚举或 union type（TS）；Python 可用 `Literal` / `StrEnum`

---

## 9. 待决问题

1. **accept/fork 路径：** 目标契约采用 `/submissions/{id}/accept` 与 `/fork`；是否与现有 `POST /submissions/review` 长期并存？
2. **`gitRef` 格式：** 是否标准化为 `{branch}@{sha7}`，是否包含 tag？
3. **sync 响应：** 是否必须在 `SyncSkillsResponse` 中返回 `gitRefs`（与 download 对称）？
4. **propose 前置条件：** 是否强制 `branch` 已 push？Service 是否校验 `headCommitSha` 与 skill 路径有关？
5. **PR 托管：** GitHub / GitLab / 纯 Git 无 PR — `kind: pr | mr` 与 `id` 映射规则？
6. **fork 产物：** 新 org/repo 还是仅新 branch？CLI 如何发现 fork remote？
7. **认证：** Bearer 签发方、maintainer 角色绑定；CLI 凭据存储；**OAuth provider 列表**；login 是否与 SSO 合并。
8. **分页：** `GET /skills`、`GET /submissions` 是否需要 `cursor` / `limit`？
9. **Webhook：** merge 完成后是否通知 CLI/Browser（Out of band）还是仅依赖 sync？
10. **FastAPI 工程布局：** Python 依赖管理（uv/poetry）、与 pnpm monorepo 的编排方式（`pnpm dev:service` 是否改为 `uvicorn` 包装脚本）。
11. **Skill 仓库布局：** 已定。在 skills 前缀下递归查找 `SKILL.md`。含该文件的目录是 skill，目录名是 slug，其上的相对路径是 category。`SkillSummary.path` 是该目录相对前缀的路径。tree/blob 的 `path` 仍相对该 skill 目录。
12. **`/tree` recursive：** 默认单层 listing vs 递归；大仓库分页 cursor？
13. **Blob 截断：** 默认 512 KiB 是否合适；截断时是否提供 `GET` 流式下载或 presigned URL？
14. **Markdown 渲染：** 仅客户端渲染 vs 服务端 `renderedHtml`（XSS  sanitize 责任）？
15. **二进制文件：** 是否一律 `base64` + `contentType`，还是 302 到 object storage？

---

*本文档描述 HTTP 契约与 FastAPI 实现目标；**不在契约批准前** 用 FastAPI 替换 Hono stub。批准后：更新 `@zoo-v5/contracts` → Pydantic 模型 → FastAPI 路由；Browser/CLI 仅随 JSON 变更而改。*
