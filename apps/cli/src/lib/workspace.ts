import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

import type { DownloadSkillsResponse } from '@zoo-v5/contracts'

import { localSkillsDir, skillRepoPath, sourceGitDir } from '../config.js'

export interface WorkspaceManifest {
  version: 1
  sourceGitDir: string
  skills: Record<
    string,
    {
      gitRef: string
      updatedAt: string
    }
  >
}

const MANIFEST = '.zoo/manifest.json'

export function manifestPath(localRoot = localSkillsDir()): string {
  return path.join(localRoot, MANIFEST)
}

export async function readManifest(localRoot = localSkillsDir()): Promise<WorkspaceManifest> {
  try {
    const raw = await fs.readFile(manifestPath(localRoot), 'utf8')
    return JSON.parse(raw) as WorkspaceManifest
  } catch {
    return {
      version: 1,
      sourceGitDir: sourceGitDir(),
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
): Promise<void> {
  const manifest = await readManifest(localRoot)
  manifest.sourceGitDir = sourceGitDir()
  const now = new Date().toISOString()
  for (const slug of data.downloaded) {
    const gitRef = data.gitRefs[slug]
    if (gitRef) {
      manifest.skills[slug] = { gitRef, updatedAt: now }
    }
  }
  await writeManifest(manifest, localRoot)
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
  return new Promise((resolve, reject) => {
    const child = spawn('git', ['-C', gitDir, ...args], {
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
): Promise<string> {
  const gitDir = sourceGitDir()
  await verifyGitRef(gitDir, gitRef)
  const { branch } = parseGitRef(gitRef)
  const archivePath = skillRepoPath(slug)
  const dest = path.join(localRoot, slug)

  await fs.rm(dest, { recursive: true, force: true })
  await fs.mkdir(dest, { recursive: true })

  await new Promise<void>((resolve, reject) => {
    const gitProc = spawn('git', ['-C', gitDir, 'archive', '--format=tar', branch, '--', archivePath], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const tarProc = spawn('tar', ['-x', '-C', dest, '--strip-components=2'], {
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

/** Commits on branch under skills/<slug> not in baseBranch. */
export async function commitsOnSkillBranch(
  gitDir: string,
  slug: string,
  branch: string,
  baseBranch: string,
): Promise<string[]> {
  const repoPath = skillRepoPath(slug)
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

export async function workingTreeDirtyForSkill(gitDir: string, slug: string): Promise<boolean> {
  const repoPath = skillRepoPath(slug)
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
): Promise<void> {
  const localSkillPath = path.join(localRoot, slug)
  try {
    await fs.access(localSkillPath)
  } catch {
    log(
      `Note: no local folder ${localSkillPath} (use the same --dir as download/sync if you materialize skills locally).`,
    )
  }
  const manifest = await readManifest(localRoot)
  if (!manifest.skills[slug]) {
    log(`Note: ${slug} is not listed in ${manifestPath(localRoot)}.`)
  }

  const gitDir = sourceGitDir()
  if (!(await branchExists(gitDir, branch))) {
    throw new Error(
      `Branch "${branch}" does not exist in ZOO_SKILLS_GIT_DIR. Create it, commit under ${skillRepoPath(slug)}/, then propose.`,
    )
  }
  if (await workingTreeDirtyForSkill(gitDir, slug)) {
    throw new Error(
      `Uncommitted changes under ${skillRepoPath(slug)}/ in ${gitDir}. Commit before propose.`,
    )
  }
  const commits = await commitsOnSkillBranch(gitDir, slug, branch, baseBranch)
  if (commits.length === 0) {
    throw new Error(
      `No commits on ${branch} under ${skillRepoPath(slug)}/ since ${baseBranch}. Nothing to propose.`,
    )
  }
  const head = await runGit(gitDir, ['rev-parse', '--short', branch])
  log(
    `Verified ${commits.length} commit(s) under ${skillRepoPath(slug)}/ on ${branch} (head ${head.stdout.trim()}).`,
  )
  const cur = await currentBranch(gitDir)
  if (cur !== branch) {
    log(`Note: current checkout is "${cur}", not "${branch}" (proposal uses branch ref).`)
  }
}
