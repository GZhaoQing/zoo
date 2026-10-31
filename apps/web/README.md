# @zoo-v5/web

Vue 3 + Vite + Tailwind v4 + shadcn-vue.

## Routes

| Path | View | Description |
|------|------|-------------|
| `/` | `HomeView` | Skill library list, service status |
| `/skills/:slug` | `SkillBrowserView` | File tree + blob preview (no login) |
| `/reviews` | `ReviewsView` | Submission list + detail; Accept / Fork when signed in |
| `/login` | `LoginView` | `POST /auth/login` → Bearer in `sessionStorage` |

## Auth (api-contract §3)

- Token key: `sessionStorage` `zoo_access_token`
- Authenticated requests send `Authorization: Bearer <token>` via `apiFetch` (`src/api/http.ts`)
- Local dev credentials: **dev / dev** (maintainer roles in service stub)
- Skill browse works without login; **Accept** and **Fork** require sign-in

## API clients

| Module | Endpoints |
|--------|-----------|
| `src/api/skills.ts` | `/skills`, tree, blob |
| `src/api/submissions.ts` | `/submissions`, `/submissions/:id`, accept, fork |
| `src/api/auth.ts` | `/auth/login`, `/auth/me`, `/auth/logout` |

Requires service with `ZOO_SKILLS_GIT_DIR` and Vite proxy to port **43124**.
