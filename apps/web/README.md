# @zoo-v5/web

Vue 3 + Vite + Tailwind v4 + shadcn-vue.

## Routes

| Path | View | Description |
|------|------|-------------|
| `/` | `HomeView` | Skill library list, service status, reviews |
| `/skills/:slug` | `SkillBrowserView` | File tree + blob preview |

## Skill browser

- **Tree:** `GET /api/skills/{slug}/tree?gitRef=&path=` (breadcrumb navigation)
- **Preview:** `GET /api/skills/{slug}/blob?gitRef=&path=` — Markdown rendered (sanitized); other files as monospace text

Requires service with `ZOO_SKILLS_GIT_DIR` and Vite proxy to port **43124**.
