import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

import type { DownloadSkillsResponse } from '@zoo-v5/contracts'

import { localSkillsDir } from '../config.js'

export interface WorkspaceSkillPin {
  gitRef: string
  updatedAt: string
  /** Path relative to the workspace root. Missing on older manifests; treat as the slug. */
  path?: string
  category?: string
}

export interface WorkspaceManifest {
  version: 1
  sourceGitDir: string
  skills: Record<string, WorkspaceSkillPin>
}

const MANIFEST = '.zoo/manifest.json'

export function categoryForSkillPath(slug: string, skillPath: string): string | undefined {
  const suffix = `/${slug}`
  if (!skillPath.endsWith(suffix)) return undefined
  const category = skillPath.slice(0, -suffix.length)
  if (!category || category.split('/').some((part) => !part || part === '.' || part === '..')) {
    return undefined
  }
  return category
}

export function recordedSkillPath(slug: string, pin?: WorkspaceSkillPin): string {
  return pin?.path?.trim() || slug
}

export function manifestPath(localRoot = localSkillsDir()): string {
  return path.join(localRoot, MANIFEST)
}

export async function readManifest(
  localRoot = localSkillsDir(),
  sourceGitDirFallback = '',
): Promise<WorkspaceManifest> {
  try {
    const raw = await fs.readFile(manifestPath(localRoot), 'utf8')
    return JSON.parse(raw) as WorkspaceManifest
  } catch {
    return {
      version: 1,
      sourceGitDir: sourceGitDirFallback,
      skills: {},
    }
  }
}

export async function writeManifest(
  manifest: WorkspaceManifest,
  localRoot = localSkillsDir(),
): Promise<void> {
  await fs.mkdir(path.dirname(manifestPath(localRoot)), { recursive: true })
  await fs.writeFile(manifestPath(localRoot), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
}

export async function updateManifestFromDownload(
  data: DownloadSkillsResponse,
  localRoot = localSkillsDir(),
  sourceGitDirValue = '',
): Promise<void> {
  const manifest = await readManifest(localRoot, sourceGitDirValue)
  manifest.sourceGitDir = sourceGitDirValue
  const now = new Date().toISOString()
  for (const slug of data.downloaded) {
    const gitRef = data.gitRefs[slug]
    if (!gitRef) continue
    const skillPath = data.paths[slug] ?? slug
    const category = categoryForSkillPath(slug, skillPath)
    const pin: WorkspaceSkillPin = { gitRef, updatedAt: now, path: skillPath }
    if (category) pin.category = category
    manifest.skills[slug] = pin
  }
  await writeManifest(manifest, localRoot)
}

export interface MaterializeOptions {
  gitDir: string
  skillsPrefix: string
  /** Path relative to the skills prefix. Defaults to the slug (flat layout). */
  skillPath?: string
}

function assertSafeSkillPath(skillPath: string): void {
  const parts = skillPath.split('/')
  if (parts.length === 0 || parts.some((part) => !part || part === '.' || part === '..')) {
    throw new Error(`Invalid skill path "${skillPath}"`)
  }
}

export function parseGitRef(gitRef: string): { branch: string; shortSha?: string } {
  const at = gitRef.lastIndexOf('@')
  if (at <= 0) {
    return { branch: gitRef }
  }
  return {
    branch: gitRef.slice(0, at),
    shortSha: gitRef.slice(at + 1),
  }
}

export function runGit(
  gitDir: string,
  args: string[],
): Promise<{ stdout: string; stderr: string }> {
  return runGitGlobal(['-C', gitDir, ...args])
}

export function runGitGlobal(args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr })
      } else {
        reject(new Error(stderr.trim() || stdout.trim() || `git exit ${code}`))
      }
    })
  })
}

export async function verifyGitRef(gitDir: string, gitRef: string): Promise<string> {
  const { branch, shortSha } = parseGitRef(gitRef)
  const { stdout } = await runGit(gitDir, ['rev-parse', branch])
  const full = stdout.trim()
  if (shortSha && !full.startsWith(shortSha)) {
    throw new Error(`gitRef "${gitRef}" does not match resolved commit ${full.slice(0, 7)}`)
  }
  return full
}

export async function materializeSkill(
  slug: string,
  gitRef: string,
  localRoot = localSkillsDir(),
  options?: MaterializeOptions,
): Promise<string> {
  const gitDir = options?.gitDir
  if (!gitDir) {
    throw new Error('materializeSkill requires gitDir (resolve via RuntimeContext).')
  }
  const skillsPrefix = options?.skillsPrefix ?? 'skills'
  const skillPath = options?.skillPath ?? slug
  assertSafeSkillPath(skillPath)
  await verifyGitRef(gitDir, gitRef)
  const { branch } = parseGitRef(gitRef)
  const archivePath = `${skillsPrefix}/${skillPath}`
  const stripComponents = archivePath.split('/').filter(Boolean).length
  const dest = path.join(localRoot, skillPath)

  await fs.rm(dest, { recursive: true, force: true })
  await fs.mkdir(dest, { recursive: true })

  await new Promise<void>((resolve, reject) => {
    const gitProc = spawn('git', ['-C', gitDir, 'archive', '--format=tar', branch, '--', archivePath], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const tarProc = spawn('tar', ['-x', '-C', dest, `--strip-components=${stripComponents}`], {
      stdio: ['pipe', 'inherit', 'pipe'],
    })
    gitProc.stdout.pipe(tarProc.stdin)
    let err = ''
    gitProc.stderr.on('data', (c: Buffer) => {
      err += c.toString()
    })
    tarProc.stderr.on('data', (c: Buffer) => {
      err += c.toString()
    })
    const fail = (label: string, code: number | null) => {
      reject(new Error(`${label} failed: ${err || `exit ${code}`}`))
    }
    gitProc.on('close', (code) => {
      if (code !== 0) fail('git archive', code)
    })
    tarProc.on('close', (code) => {
      if (code === 0) resolve()
      else fail('tar', code)
    })
    gitProc.on('error', reject)
    tarProc.on('error', reject)
  })

  return dest
}

export async function branchExists(gitDir: string, branch: string): Promise<boolean> {
  try {
    await runGit(gitDir, ['show-ref', '--verify', `refs/heads/${branch}`])
    return true
  } catch {
    return false
  }
}

/** Commits on branch under skills/<path> not in baseBranch. */
export async function commitsOnSkillBranch(
  gitDir: string,
  skillPath: string,
  branch: string,
  baseBranch: string,
  skillsPrefix = 'skills',
): Promise<string[]> {
  const repoPath = `${skillsPrefix}/${skillPath}`
  const { stdout } = await runGit(gitDir, [
    'log',
    `${baseBranch}..${branch}`,
    '--oneline',
    '--',
    repoPath,
  ])
  return stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

export async function workingTreeDirtyForSkill(
  gitDir: string,
  skillPath: string,
  skillsPrefix = 'skills',
): Promise<boolean> {
  const repoPath = `${skillsPrefix}/${skillPath}`
  const { stdout } = await runGit(gitDir, ['status', '--porcelain', '--', repoPath])
  return stdout.trim().length > 0
}

export async function currentBranch(gitDir: string): Promise<string> {
  const { stdout } = await runGit(gitDir, ['rev-parse', '--abbrev-ref', 'HEAD'])
  return stdout.trim()
}

export async function assertProposePreconditionsWithLog(
  slug: string,
  branch: string,
  baseBranch: string,
  log: (msg: string) => void,
  localRoot = localSkillsDir(),
  gitDir?: string,
  skillsPrefix = 'skills',
  skillPath = slug,
): Promise<void> {
  const localSkillPath = path.join(localRoot, skillPath)
  try {
    await fs.access(localSkillPath)
  } catch {
    log(
      `Note: no local folder ${localSkillPath} (use the same --dir as download/sync if you materialize skills locally).`,
    )
  }
  const manifest = await readManifest(localRoot, gitDir ?? '')
  if (!manifest.skills[slug]) {
    log(`Note: ${slug} is not listed in ${manifestPath(localRoot)}.`)
  }

  if (!gitDir) {
    throw new Error('assertProposePreconditionsWithLog requires gitDir from RuntimeContext.')
  }
  const repoPath = `${skillsPrefix}/${skillPath}`
  if (!(await branchExists(gitDir, branch))) {
    throw new Error(
      `Branch "${branch}" does not exist in skills Git repo. Create it, commit under ${repoPath}/, then propose.`,
    )
  }
  if (await workingTreeDirtyForSkill(gitDir, skillPath, skillsPrefix)) {
    throw new Error(`Uncommitted changes under ${repoPath}/ in ${gitDir}. Commit before propose.`)
  }
  const commits = await commitsOnSkillBranch(gitDir, skillPath, branch, baseBranch, skillsPrefix)
  if (commits.length === 0) {
    throw new Error(
      `No commits on ${branch} under ${repoPath}/ since ${baseBranch}. Nothing to propose.`,
    )
  }
  const head = await runGit(gitDir, ['rev-parse', '--short', branch])
  log(
    `Verified ${commits.length} commit(s) under ${repoPath}/ on ${branch} (head ${head.stdout.trim()}).`,
  )
  const cur = await currentBranch(gitDir)
  if (cur !== branch) {
    log(`Note: current checkout is "${cur}", not "${branch}" (proposal uses branch ref).`)
  }
}
