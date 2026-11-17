/** Shared HTTP API contracts for Browser, CLI, and Service. */

export interface PingResponse {
  ok: true
  service: 'zoo-v5'
  timestamp: string
}

/** Skill library entry; canonical history lives in Git (commits/branches/tags). */
export interface SkillSummary {
  name: string
  slug: string
  description: string
  /** Current default branch tip or tag the library exposes. */
  gitRef: string
  /**
   * Path relative to the skills prefix.
   * Categorized libraries use `<category>/<slug>`; flat libraries use `<slug>`.
   */
  path: string
  /** Parent directories under the skills prefix. Omitted when the skill sits directly under that prefix. */
  category?: string
}

/** Entry-skill flow: bootstrap agent context for a new project. */
export interface ProjectContextInitRequest {
  projectName: string
  /** Entry skill slug applied on init (stub). */
  entrySkillSlug: string
}

export interface ProjectContextInitResponse {
  projectName: string
  entrySkillSlug: string
  /** Git branch created for project-specific skill context (stub). */
  contextBranch: string
  message: string
}

/** Download skills — all or one named skill (CLI + service). */
export interface DownloadSkillsRequest {
  all?: boolean
  name?: string
}

export interface DownloadSkillsResponse {
  downloaded: string[]
  gitRefs: Record<string, string>
  /** Repo-relative skill path (under the skills prefix) for each downloaded slug. */
  paths: Record<string, string>
  message: string
}

/** Pull latest skills from the remote library (Git fetch/pull semantics). */
export interface SyncSkillsRequest {
  /** Optional skill subset; omit to sync entire library. */
  names?: string[]
}

export interface SyncSkillsResponse {
  synced: string[]
  message: string
}

/**
 * PR/MR-style proposal backed by Git — not a separate version table.
 * Maps to branch + commit(s) opened against a base branch.
 */
export interface ProposeSubmissionRequest {
  skillName: string
  /** Feature branch containing local skill edits. */
  branch: string
  baseBranch?: string
  title: string
  description?: string
}

export interface GitSubmission {
  id: string
  kind: 'pr' | 'mr'
  skillName: string
  branch: string
  baseBranch: string
  headCommitSha: string
  status: 'open' | 'merged' | 'forked'
  title: string
}

export interface ProposeSubmissionResponse {
  submission: GitSubmission
  message: string
}

/** Maintainer accept → merge; fork → new branch/repo fork (stubs). */
export interface ReviewActionRequest {
  submissionId: string
  action: 'accept' | 'fork'
}

export interface ReviewActionResponse {
  submission: GitSubmission
  message: string
}

export interface ApiErrorBody {
  error: string
  code?: string
}

/** GET /skills/{slug} wrapper */
export interface GetSkillResponse {
  skill: SkillSummary
}

/** GET /submissions/{id} wrapper */
export interface GetSubmissionResponse {
  submission: GitSubmission
}

/** GET /skills list wrapper */
export interface ListSkillsResponse {
  skills: SkillSummary[]
}

/** GET /submissions list wrapper */
export interface ListSubmissionsResponse {
  submissions: GitSubmission[]
}

/** Skill repo directory entry at a gitRef (Browser file tree). */
export interface SkillTreeEntry {
  name: string
  path: string
  type: 'file' | 'dir'
  sizeBytes?: number
  objectSha?: string
}

export interface SkillTreeResponse {
  slug: string
  gitRef: string
  resolvedCommitSha: string
  path: string
  entries: SkillTreeEntry[]
}

/** Skill file blob preview at gitRef + path. */
export interface SkillBlobResponse {
  slug: string
  gitRef: string
  resolvedCommitSha: string
  path: string
  content: string
  encoding: 'utf-8' | 'base64'
  contentType: string
  language?: string
  sizeBytes: number
  truncated: boolean
  maxBytes: number
}

export interface LoginRequest {
  username?: string
  email?: string
  password?: string
}

export interface AuthUser {
  id: string
  displayName: string
  roles?: string[]
}

export interface LoginResponse {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn?: number
  user?: AuthUser
}

export interface AuthMeResponse {
  user: AuthUser
}

export interface LogoutResponse {
  ok: true
}
