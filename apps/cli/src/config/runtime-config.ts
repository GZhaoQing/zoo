import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Runtime mode: client-server (default), local Git, or hosted remote Git. */
export type ZooMode = 'cs' | 'local' | 'hosted'

export interface ZooConfigFile {
  mode?: ZooMode
  apiUrl?: string
  skillsGitDir?: string
  skillsLocalDir?: string
  skillsPrefix?: string
  defaultBranch?: string
  hosted?: {
    remoteUrl?: string
    /** Clone/cache directory (default: `<cwd>/.zoo/hosted/skills-repo`). */
    cacheDir?: string
  }
}

export interface RuntimeContext {
  mode: ZooMode
  apiUrl: string
  skillsGitDir: string
  skillsPrefix: string
  defaultBranch: string
  skillsLocalDir: string
  hostedRemoteUrl?: string
  hostedCacheDir?: string
  configFilePath?: string
}

export interface RuntimeOverrides {
  mode?: string
  cwd?: string
}

const MODE_ALIASES: Record<string, ZooMode> = {
  cs: 'cs',
  'client-server': 'cs',
  clientserver: 'cs',
  local: 'local',
  hosted: 'hosted',
}

export function parseZooMode(raw?: string): ZooMode | undefined {
  if (!raw?.trim()) return undefined
  const key = raw.trim().toLowerCase()
  return MODE_ALIASES[key]
}

function readJsonFile(filePath: string): ZooConfigFile | undefined {
  try {
    const raw = fs.readFileSync(filePath, 'utf8')
    return JSON.parse(raw) as ZooConfigFile
  } catch {
    return undefined
  }
}

/** Walk cwd upward for `.zoo/config.json`. */
export function findConfigFile(startDir = process.cwd()): string | undefined {
  const envPath = process.env.ZOO_CONFIG?.trim()
  if (envPath) {
    const resolved = path.resolve(envPath)
    return fs.existsSync(resolved) ? resolved : undefined
  }

  let dir = path.resolve(startDir)
  for (;;) {
    const candidate = path.join(dir, '.zoo', 'config.json')
    if (fs.existsSync(candidate)) return candidate
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }

  const homePaths = [
    path.join(os.homedir(), '.config', 'zoo', 'config.json'),
    path.join(os.homedir(), '.zoo', 'config.json'),
  ]
  for (const p of homePaths) {
    if (fs.existsSync(p)) return p
  }
  return undefined
}

function mergeConfig(file?: ZooConfigFile): ZooConfigFile {
  return file ?? {}
}

/**
 * Precedence: CLI `--mode` > `ZOO_MODE` > config file > default (`cs`).
 * Other fields: env vars override config file; see README.
 */
export function resolveRuntimeContext(overrides: RuntimeOverrides = {}): RuntimeContext {
  const cwd = overrides.cwd ?? process.cwd()
  const configPath = findConfigFile(cwd)
  const file = mergeConfig(configPath ? readJsonFile(configPath) : undefined)

  const mode =
    parseZooMode(overrides.mode) ??
    parseZooMode(process.env.ZOO_MODE) ??
    parseZooMode(file.mode) ??
    'cs'

  const apiUrl =
    process.env.ZOO_API_URL?.trim() ||
    file.apiUrl?.trim() ||
    'http://localhost:43124/api'

  const skillsPrefix =
    process.env.ZOO_SKILLS_PREFIX?.trim() || file.skillsPrefix?.trim() || 'skills'

  const defaultBranch =
    process.env.ZOO_DEFAULT_BRANCH?.trim() || file.defaultBranch?.trim() || 'main'

  const skillsLocalDirRaw =
    process.env.ZOO_SKILLS_LOCAL_DIR?.trim() || file.skillsLocalDir?.trim() || './skills'

  const hostedRemoteUrl =
    process.env.ZOO_HOSTED_REMOTE_URL?.trim() || file.hosted?.remoteUrl?.trim()

  const hostedCacheDirRaw =
    process.env.ZOO_HOSTED_CACHE_DIR?.trim() || file.hosted?.cacheDir?.trim()

  const skillsGitDirRaw =
    process.env.ZOO_SKILLS_GIT_DIR?.trim() || file.skillsGitDir?.trim()

  let skillsGitDir = skillsGitDirRaw ? path.resolve(skillsGitDirRaw) : ''

  if (mode === 'hosted') {
    skillsGitDir = path.resolve(
      hostedCacheDirRaw || path.join(cwd, '.zoo', 'hosted', 'skills-repo'),
    )
    if (!hostedRemoteUrl) {
      throw new Error(
        'Hosted mode requires ZOO_HOSTED_REMOTE_URL or hosted.remoteUrl in .zoo/config.json.',
      )
    }
  } else if (mode === 'local' && !skillsGitDir) {
    throw new Error(
      'ZOO_SKILLS_GIT_DIR (or skillsGitDir in .zoo/config.json) is required in local mode.',
    )
  }

  return {
    mode,
    apiUrl,
    skillsGitDir,
    skillsPrefix,
    defaultBranch,
    skillsLocalDir: path.resolve(cwd, skillsLocalDirRaw),
    hostedRemoteUrl,
    hostedCacheDir: hostedCacheDirRaw ? path.resolve(hostedCacheDirRaw) : skillsGitDir,
    configFilePath: configPath,
  }
}

/** Materialization commands need a skills Git directory (always set in local/hosted). */
export function requireSkillsGitDir(ctx: RuntimeContext): string {
  if (!ctx.skillsGitDir) {
    throw new Error(
      'ZOO_SKILLS_GIT_DIR (or skillsGitDir in .zoo/config.json) is required for download/sync/propose materialization in cs mode.',
    )
  }
  return ctx.skillsGitDir
}
