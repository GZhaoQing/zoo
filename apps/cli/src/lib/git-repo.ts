import fs from 'node:fs/promises'
import path from 'node:path'

import type {
  DownloadSkillsRequest,
  DownloadSkillsResponse,
  GitSubmission,
  ListSkillsResponse,
  ProposeSubmissionRequest,
  ProposeSubmissionResponse,
  SkillSummary,
  SyncSkillsRequest,
  SyncSkillsResponse,
} from '@zoo-v5/contracts'

import type { RuntimeContext } from '../config/runtime-config.js'
import { branchExists, commitsOnSkillBranch, runGit, workingTreeDirtyForSkill } from './workspace.js'

export interface GitRepoAccess {
  gitDir: string
  skillsPrefix: string
  defaultBranch: string
}

export function gitRepoFromContext(ctx: RuntimeContext): GitRepoAccess {
  return {
    gitDir: ctx.skillsGitDir,
    skillsPrefix: ctx.skillsPrefix,
    defaultBranch: ctx.defaultBranch,
  }
}

function skillRoot(repo: GitRepoAccess, slug: string): string {
  return `${repo.skillsPrefix}/${slug}`
}

export async function resolveDefaultBranch(repo: GitRepoAccess): Promise<string> {
  for (const candidate of [repo.defaultBranch, 'main', 'master']) {
    if (await branchExists(repo.gitDir, candidate)) return candidate
  }
  const { stdout } = await runGit(repo.gitDir, ['rev-parse', '--abbrev-ref', 'HEAD'])
  return stdout.trim()
}

export async function resolveGitRef(
  repo: GitRepoAccess,
  gitRef: string,
): Promise<{ fullSha: string; canonical: string; branchName: string }> {
  let branchPart = gitRef
  let shortHint: string | undefined
  const at = gitRef.lastIndexOf('@')
  if (at > 0) {
    branchPart = gitRef.slice(0, at)
    shortHint = gitRef.slice(at + 1)
  }
  const { stdout } = await runGit(repo.gitDir, ['rev-parse', branchPart])
  const fullSha = stdout.trim()
  if (shortHint && !fullSha.startsWith(shortHint)) {
    throw new Error(`gitRef short sha '${shortHint}' does not match resolved commit`)
  }
  const branchName = (await branchExists(repo.gitDir, branchPart))
    ? branchPart
    : await resolveDefaultBranch(repo)
  return { fullSha, canonical: `${branchName}@${fullSha.slice(0, 7)}`, branchName }
}

async function readSkillDescription(
  repo: GitRepoAccess,
  commitSha: string,
  slug: string,
): Promise<string> {
  try {
    const { stdout } = await runGit(repo.gitDir, [
      'show',
      `${commitSha}:${skillRoot(repo, slug)}/SKILL.md`,
    ])
    const first = stdout.split('\n')[0]?.replace(/^#\s*/, '').trim()
    return first || slug.replace(/-/g, ' ')
  } catch {
    return slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  }
}

export async function discoverSkills(
  repo: GitRepoAccess,
  ref?: string,
): Promise<SkillSummary[]> {
  const branch = ref ?? (await resolveDefaultBranch(repo))
  const { fullSha, canonical, branchName } = await resolveGitRef(repo, branch)
  let stdout: string
  try {
    ;({ stdout } = await runGit(repo.gitDir, [
      'ls-tree',
      '--name-only',
      `${fullSha}:${repo.skillsPrefix}`,
    ]))
  } catch {
    throw new Error(`Repository has no '${repo.skillsPrefix}/' tree at ${canonical}`)
  }
  const slugs = stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  const summaries: SkillSummary[] = []
  for (const slug of slugs) {
    const desc = await readSkillDescription(repo, fullSha, slug)
    summaries.push({
      name: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      slug,
      description: desc,
      gitRef: `${branchName}@${fullSha.slice(0, 7)}`,
    })
  }
  summaries.sort((a, b) => a.slug.localeCompare(b.slug))
  if (summaries.length === 0) {
    throw new Error(`Repository has no '${repo.skillsPrefix}/' tree at ${canonical}`)
  }
  return summaries
}

export async function listSkills(repo: GitRepoAccess): Promise<ListSkillsResponse> {
  const skills = await discoverSkills(repo)
  return { skills }
}

export async function getSkill(repo: GitRepoAccess, slug: string): Promise<SkillSummary | undefined> {
  const { skills } = await listSkills(repo)
  return skills.find((s) => s.slug === slug)
}

export async function downloadSkillsLocal(
  repo: GitRepoAccess,
  body: DownloadSkillsRequest,
): Promise<DownloadSkillsResponse> {
  const { skills } = await listSkills(repo)
  let targets: SkillSummary[]
  if (body.all) {
    targets = skills
  } else if (body.name) {
    targets = skills.filter((s) => s.slug === body.name || s.name === body.name)
  } else {
    return { downloaded: [], gitRefs: {}, message: 'Specify all=true or name=<skill>.' }
  }
  if (targets.length === 0) {
    return { downloaded: [], gitRefs: {}, message: 'No matching skills in repository.' }
  }
  return {
    downloaded: targets.map((s) => s.slug),
    gitRefs: Object.fromEntries(targets.map((s) => [s.slug, s.gitRef])),
    message: 'Resolved refs from Git repository; materialize at pinned SHAs on client.',
  }
}

export async function syncSkillsLocal(
  repo: GitRepoAccess,
  body: SyncSkillsRequest,
): Promise<SyncSkillsResponse> {
  const branch = await resolveDefaultBranch(repo)
  const { fullSha } = await resolveGitRef(repo, branch)
  const current = await discoverSkills(repo, branch)
  const synced = body.names?.length
    ? current.filter((s) => body.names!.includes(s.slug)).map((s) => s.slug)
    : current.map((s) => s.slug)
  return {
    synced,
    message: `Git repo @ ${branch}@${fullSha.slice(0, 7)}; client should reset/check out updated refs.`,
  }
}

function submissionsPath(gitDir: string): string {
  return path.join(gitDir, '.zoo', 'submissions.json')
}

async function loadSubmissions(gitDir: string): Promise<GitSubmission[]> {
  try {
    const raw = await fs.readFile(submissionsPath(gitDir), 'utf8')
    return JSON.parse(raw) as GitSubmission[]
  } catch {
    return []
  }
}

async function saveSubmissions(gitDir: string, items: GitSubmission[]): Promise<void> {
  const file = submissionsPath(gitDir)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, `${JSON.stringify(items, null, 2)}\n`, 'utf8')
}

export async function proposeSubmissionLocal(
  repo: GitRepoAccess,
  body: ProposeSubmissionRequest,
): Promise<ProposeSubmissionResponse> {
  const skill = await getSkill(repo, body.skillName)
  if (!skill) {
    throw new Error('Skill not found')
  }
  const base = body.baseBranch ?? (await resolveDefaultBranch(repo))
  if (!(await branchExists(repo.gitDir, body.branch))) {
    throw new Error(`Branch not found in skills Git repo: ${body.branch}`)
  }
  if (await workingTreeDirtyForSkill(repo.gitDir, body.skillName, repo.skillsPrefix)) {
    throw new Error(
      `Uncommitted changes under ${skillRoot(repo, body.skillName)}/. Commit before propose.`,
    )
  }
  const commits = await commitsOnSkillBranch(
    repo.gitDir,
    body.skillName,
    body.branch,
    base,
    repo.skillsPrefix,
  )
  if (commits.length === 0) {
    throw new Error(
      `No commits on ${body.branch} under ${skillRoot(repo, body.skillName)}/ since ${base}.`,
    )
  }
  const { stdout } = await runGit(repo.gitDir, ['rev-parse', '--short', body.branch])
  const headSha = stdout.trim()
  const submission: GitSubmission = {
    id: `sub-${Date.now()}`,
    kind: 'pr',
    skillName: body.skillName,
    branch: body.branch,
    baseBranch: base,
    headCommitSha: headSha,
    status: 'open',
    title: body.title,
  }
  const items = await loadSubmissions(repo.gitDir)
  items.push(submission)
  await saveSubmissions(repo.gitDir, items)
  return {
    submission,
    message: `Local submission recorded: branch ${body.branch} → ${base} @ ${headSha}.`,
  }
}
