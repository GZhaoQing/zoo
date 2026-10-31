import type {
  DownloadSkillsRequest,
  DownloadSkillsResponse,
  GitSubmission,
  PingResponse,
  ProposeSubmissionRequest,
  ProposeSubmissionResponse,
  ProjectContextInitRequest,
  ProjectContextInitResponse,
  ReviewActionRequest,
  ReviewActionResponse,
  SkillSummary,
  SyncSkillsRequest,
  SyncSkillsResponse,
} from '@zoo-v5/contracts'

/** Stub skill library — real data would come from a Git remote. */
const STUB_SKILLS: SkillSummary[] = [
  {
    name: 'Entry Skill',
    slug: 'entry-skill',
    description: 'Bootstrap agent context when starting a new project.',
    gitRef: 'main@abc1234',
  },
  {
    name: 'Code Review',
    slug: 'code-review',
    description: 'Lightweight review checklist for skill changes.',
    gitRef: 'main@def5678',
  },
]

const STUB_SUBMISSIONS: GitSubmission[] = [
  {
    id: 'sub-001',
    kind: 'pr',
    skillName: 'entry-skill',
    branch: 'tune/entry-skill-welcome',
    baseBranch: 'main',
    headCommitSha: 'c0ffee1',
    status: 'open',
    title: 'Refine entry skill onboarding copy',
  },
]

export function getPing(): PingResponse {
  return {
    ok: true,
    service: 'zoo-v5',
    timestamp: new Date().toISOString(),
  }
}

export function listSkills(): SkillSummary[] {
  return STUB_SKILLS
}

export function getSkill(slug: string): SkillSummary | undefined {
  return STUB_SKILLS.find((s) => s.slug === slug)
}

export function initProjectContext(
  body: ProjectContextInitRequest,
): ProjectContextInitResponse {
  return {
    projectName: body.projectName,
    entrySkillSlug: body.entrySkillSlug,
    contextBranch: `project/${body.projectName}/context`,
    message: 'Stub: would create a Git branch and seed entry skill files.',
  }
}

export function downloadSkills(body: DownloadSkillsRequest): DownloadSkillsResponse {
  const targets =
    body.all === true
      ? STUB_SKILLS
      : body.name
        ? STUB_SKILLS.filter((s) => s.slug === body.name || s.name === body.name)
        : []

  if (targets.length === 0) {
    return {
      downloaded: [],
      gitRefs: {},
      message: 'Specify all=true or name=<skill>.',
    }
  }

  return {
    downloaded: targets.map((s) => s.slug),
    gitRefs: Object.fromEntries(targets.map((s) => [s.slug, s.gitRef])),
    message: 'Stub: would git sparse-checkout / archive skills at pinned refs.',
  }
}

export function syncSkills(body: SyncSkillsRequest): SyncSkillsResponse {
  const names = body.names?.length
    ? STUB_SKILLS.filter((s) => body.names!.includes(s.slug)).map((s) => s.slug)
    : STUB_SKILLS.map((s) => s.slug)

  return {
    synced: names,
    message: 'Stub: would git fetch && merge latest skill library refs.',
  }
}

export function proposeSubmission(
  body: ProposeSubmissionRequest,
): ProposeSubmissionResponse {
  const submission: GitSubmission = {
    id: `sub-${Date.now()}`,
    kind: 'pr',
    skillName: body.skillName,
    branch: body.branch,
    baseBranch: body.baseBranch ?? 'main',
    headCommitSha: 'deadbeef',
    status: 'open',
    title: body.title,
  }
  STUB_SUBMISSIONS.push(submission)
  return {
    submission,
    message: 'Stub: would open a PR/MR from branch to base with Git history.',
  }
}

export function listSubmissions(): GitSubmission[] {
  return STUB_SUBMISSIONS
}

export function reviewAction(body: ReviewActionRequest): ReviewActionResponse {
  const submission = STUB_SUBMISSIONS.find((s) => s.id === body.submissionId)
  if (!submission) {
    throw new Error('Submission not found')
  }

  if (body.action === 'accept') {
    submission.status = 'merged'
    return {
      submission,
      message: 'Stub: would git merge submission branch into base.',
    }
  }

  submission.status = 'forked'
  return {
    submission,
    message: 'Stub: would create a fork (new remote/branch) from submission head.',
  }
}
