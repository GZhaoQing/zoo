import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

import type { DownloadSkillsResponse, SkillSummary } from '@zoo-v5/contracts'

import type { RuntimeContext } from '../config/runtime-config.js'
import { resolveSkillsWorkspaceDir } from '../config.js'

interface WorkspaceSkillPin {
  gitRef: string
  updatedAt: string
  /** Path relative to the workspace root. Missing on older manifests; treat as the slug. */
  path?: string
  category?: string
}

interface WorkspaceManifest {
  version: 1
  sourceGitDir: string
  skills: Record<string, WorkspaceSkillPin>
}

const MANIFEST = '.zoo/manifest.json'

function categoryForSkillPath(slug: string, skillPath: string): string | undefined {
  const suffix = `/${slug}`
  if (!skillPath.endsWith(suffix)) return undefined
  const category = skillPath.slice(0, -suffix.length)
  if (!category || category.split('/').some((part) => !part || part === '.' || part === '..')) {
    return undefined
  }
  return category
}

function recordedSkillPath(slug: string, pin?: WorkspaceSkillPin): string {
  return pin?.path?.trim() || slug
}

function assertSafeSkillPath(skillPath: string): void {
  const parts = skillPath.split('/')
  if (parts.length === 0 || parts.some((part) => !part || part === '.' || part === '..')) {
    throw new Error(`Invalid skill path "${skillPath}"`)
  }
}

function parseGitRef(gitRef: string): { branch: string; shortSha?: string } {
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

/** Skills Git repository: path layout plus the queries and archive used to read it. */
export class SkillGit {
  constructor(
    readonly gitDir: string,
    readonly skillsPrefix: string,
  ) {}

  /** Path of a skill inside the skills Git repo: `<prefix>/<skillPath>`. */
  repoPath(skillPath: string): string {
    return `${this.skillsPrefix}/${skillPath}`
  }

  async branchExists(branch: string): Promise<boolean> {
    try {
      await runGit(this.gitDir, ['show-ref', '--verify', `refs/heads/${branch}`])
      return true
    } catch {
      return false
    }
  }

  /** Commits on branch under the skill directory that are not in baseBranch. */
  async commitsOnBranch(skillPath: string, branch: string, baseBranch: string): Promise<string[]> {
    const repoPath = this.repoPath(skillPath)
    const { stdout } = await runGit(this.gitDir, [
      'log',
      `${baseBranch}..${branch}`,
      '--oneline',
      '--',
      repoPath,
    ])
    return stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  }

  async workingTreeDirty(skillPath: string): Promise<boolean> {
    const repoPath = this.repoPath(skillPath)
    const { stdout } = await runGit(this.gitDir, ['status', '--porcelain', '--', repoPath])
    return stdout.trim().length > 0
  }

  async currentBranch(): Promise<string> {
    const { stdout } = await runGit(this.gitDir, ['rev-parse', '--abbrev-ref', 'HEAD'])
    return stdout.trim()
  }

  async shortHead(branch: string): Promise<string> {
    const { stdout } = await runGit(this.gitDir, ['rev-parse', '--short', branch])
    return stdout.trim()
  }

  /** Extract the skill tree at gitRef into `<localRoot>/<skillPath>`. */
  async materialize(gitRef: string, localRoot: string, skillPath: string): Promise<string> {
    assertSafeSkillPath(skillPath)
    await this.verifyRef(gitRef)
    const { branch } = parseGitRef(gitRef)
    const archivePath = this.repoPath(skillPath)
    const stripComponents = archivePath.split('/').filter(Boolean).length
    const dest = path.join(localRoot, skillPath)

    await fs.rm(dest, { recursive: true, force: true })
    await fs.mkdir(dest, { recursive: true })

    await new Promise<void>((resolve, reject) => {
      const gitProc = spawn(
        'git',
        ['-C', this.gitDir, 'archive', '--format=tar', branch, '--', archivePath],
        { stdio: ['ignore', 'pipe', 'pipe'] },
      )
      const tarProc = spawn('tar', ['-x', '-C', dest, `--strip-components=${stripComponents}`], {
        stdio: ['pipe', 'inherit', 'pipe'],
      })
      gitProc.stdout.pipe(tarProc.stdin)
      let err = ''
      gitProc.stderr.on('data', (chunk: Buffer) => {
        err += chunk.toString()
      })
      tarProc.stderr.on('data', (chunk: Buffer) => {
        err += chunk.toString()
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

  private async verifyRef(gitRef: string): Promise<string> {
    const { branch, shortSha } = parseGitRef(gitRef)
    const { stdout } = await runGit(this.gitDir, ['rev-parse', branch])
    const full = stdout.trim()
    if (shortSha && !full.startsWith(shortSha)) {
      throw new Error(`gitRef "${gitRef}" does not match resolved commit ${full.slice(0, 7)}`)
    }
    return full
  }
}

interface SkillPlacement {
  slug: string
  gitRef: string
  skillPath: string
  category?: string
}

export interface ProposeCheck {
  slug: string
  branch: string
  baseBranch: string
  skillPath: string
  log: (msg: string) => void
}

/** Local skills workspace: manifest plus materialize/sync/propose against one SkillGit. */
export class SkillsWorkspace {
  private constructor(
    readonly localRoot: string,
    private readonly git: SkillGit,
  ) {}

  static open(ctx: RuntimeContext, dirOverride?: string): SkillsWorkspace {
    if (!ctx.skillsGitDir) {
      throw new Error(
        'SkillsWorkspace requires skillsGitDir (ZOO_SKILLS_GIT_DIR or skillsGitDir in .zoo/config.json).',
      )
    }
    const localRoot = dirOverride?.trim()
      ? resolveSkillsWorkspaceDir(dirOverride)
      : ctx.skillsLocalDir
    return new SkillsWorkspace(localRoot, new SkillGit(ctx.skillsGitDir, ctx.skillsPrefix))
  }

  repoPath(skillPath: string): string {
    return this.git.repoPath(skillPath)
  }

  async applyDownload(
    data: DownloadSkillsResponse,
    onMaterialized?: (slug: string, gitRef: string, dest: string) => void,
  ): Promise<void> {
    const placements: SkillPlacement[] = []
    for (const slug of data.downloaded) {
      const gitRef = data.gitRefs[slug]
      if (!gitRef) continue
      placements.push({
        slug,
        gitRef,
        skillPath: data.paths?.[slug] ?? slug,
      })
    }
    await this.applyPlacements(placements, onMaterialized)
  }

  async applySync(
    synced: string[],
    catalog: SkillSummary[],
    onMaterialized?: (slug: string, gitRef: string, dest: string) => void,
  ): Promise<void> {
    const bySlug = new Map(catalog.map((skill) => [skill.slug, skill]))
    const placements: SkillPlacement[] = []
    for (const slug of synced) {
      const skill = bySlug.get(slug)
      if (!skill?.gitRef) continue
      placements.push({
        slug,
        gitRef: skill.gitRef,
        skillPath: skill.path || slug,
        category: skill.category,
      })
    }
    await this.applyPlacements(placements, onMaterialized)
  }

  async assertPropose(check: ProposeCheck): Promise<void> {
    const { slug, branch, baseBranch, skillPath, log } = check
    const localSkillPath = path.join(this.localRoot, skillPath)
    try {
      await fs.access(localSkillPath)
    } catch {
      log(
        `Note: no local folder ${localSkillPath} (use the same --dir as download/sync if you materialize skills locally).`,
      )
    }
    const manifest = await this.readManifest()
    if (!manifest.skills[slug]) {
      log(`Note: ${slug} is not listed in ${this.manifestPath()}.`)
    }

    const repoPath = this.git.repoPath(skillPath)
    if (!(await this.git.branchExists(branch))) {
      throw new Error(
        `Branch "${branch}" does not exist in skills Git repo. Create it, commit under ${repoPath}/, then propose.`,
      )
    }
    if (await this.git.workingTreeDirty(skillPath)) {
      throw new Error(
        `Uncommitted changes under ${repoPath}/ in ${this.git.gitDir}. Commit before propose.`,
      )
    }
    const commits = await this.git.commitsOnBranch(skillPath, branch, baseBranch)
    if (commits.length === 0) {
      throw new Error(
        `No commits on ${branch} under ${repoPath}/ since ${baseBranch}. Nothing to propose.`,
      )
    }
    const head = await this.git.shortHead(branch)
    log(`Verified ${commits.length} commit(s) under ${repoPath}/ on ${branch} (head ${head}).`)
    const current = await this.git.currentBranch()
    if (current !== branch) {
      log(`Note: current checkout is "${current}", not "${branch}" (proposal uses branch ref).`)
    }
  }

  private manifestPath(): string {
    return path.join(this.localRoot, MANIFEST)
  }

  private async readManifest(): Promise<WorkspaceManifest> {
    try {
      const raw = await fs.readFile(this.manifestPath(), 'utf8')
      return JSON.parse(raw) as WorkspaceManifest
    } catch {
      return {
        version: 1,
        sourceGitDir: this.git.gitDir,
        skills: {},
      }
    }
  }

  private async writeManifest(manifest: WorkspaceManifest): Promise<void> {
    await fs.mkdir(path.dirname(this.manifestPath()), { recursive: true })
    await fs.writeFile(this.manifestPath(), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  }

  private async removeStaleSkillDir(
    manifest: WorkspaceManifest,
    slug: string,
    skillPath: string,
  ): Promise<void> {
    const previous = manifest.skills[slug]
    if (!previous) return
    const previousPath = recordedSkillPath(slug, previous)
    if (previousPath === skillPath) return
    await fs.rm(path.join(this.localRoot, previousPath), { recursive: true, force: true })
  }

  private pinSkill(
    manifest: WorkspaceManifest,
    slug: string,
    gitRef: string,
    skillPath: string,
    category: string | undefined,
    updatedAt: string,
  ): void {
    const pin: WorkspaceSkillPin = { gitRef, updatedAt, path: skillPath }
    if (category) pin.category = category
    manifest.skills[slug] = pin
  }

  private async applyPlacements(
    placements: SkillPlacement[],
    onMaterialized?: (slug: string, gitRef: string, dest: string) => void,
  ): Promise<void> {
    const manifest = await this.readManifest()
    manifest.sourceGitDir = this.git.gitDir
    const now = new Date().toISOString()
    for (const placement of placements) {
      const { slug, gitRef, skillPath } = placement
      const category = placement.category ?? categoryForSkillPath(slug, skillPath)
      await this.removeStaleSkillDir(manifest, slug, skillPath)
      const dest = await this.git.materialize(gitRef, this.localRoot, skillPath)
      this.pinSkill(manifest, slug, gitRef, skillPath, category, now)
      onMaterialized?.(slug, gitRef, dest)
    }
    await this.writeManifest(manifest)
  }
}
