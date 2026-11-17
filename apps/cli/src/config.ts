import path from 'node:path'

/** HTTP API base including /api suffix. */
export function apiBaseUrl(): string {
  return process.env.ZOO_API_URL ?? 'http://localhost:43124/api'
}

/** Local workspace where skill trees are materialized (agent/CLI working copy). */
export function localSkillsDir(cwd = process.cwd()): string {
  const raw = process.env.ZOO_SKILLS_LOCAL_DIR ?? './skills'
  return path.resolve(cwd, raw)
}

/** Resolve download/sync workspace; CLI --dir overrides env/default for this run. */
export function resolveSkillsWorkspaceDir(override?: string, cwd = process.cwd()): string {
  if (override?.trim()) {
    return path.resolve(cwd, override.trim())
  }
  return localSkillsDir(cwd)
}

/** Source Git repository (must match service ZOO_SKILLS_GIT_DIR for consistent refs). */
export function sourceGitDir(): string {
  const raw = process.env.ZOO_SKILLS_GIT_DIR?.trim()
  if (!raw) {
    throw new Error(
      'ZOO_SKILLS_GIT_DIR is required for download/sync materialization (absolute path to skills Git repo).',
    )
  }
  return path.resolve(raw)
}

export function skillsPrefix(): string {
  return process.env.ZOO_SKILLS_PREFIX ?? 'skills'
}

/** `skillPath` is `<slug>` or `<category>/<slug>`, relative to the skills prefix. */
export function skillRepoPath(skillPath: string): string {
  return `${skillsPrefix()}/${skillPath}`
}
