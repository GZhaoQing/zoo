import fs from 'node:fs/promises'
import path from 'node:path'

import type {
  DownloadSkillsRequest,
  DownloadSkillsResponse,
  ListSkillsResponse,
  PingResponse,
  ProposeSubmissionRequest,
  ProposeSubmissionResponse,
  SyncSkillsRequest,
  SyncSkillsResponse,
} from '@zoo-v5/contracts'

import type { RuntimeContext } from '../config/runtime-config.js'
import { gitRepoFromContext, proposeSubmissionLocal } from '../lib/git-repo.js'
import { runGit, runGitGlobal } from '../lib/workspace.js'
import { LocalBackend } from './local.js'
import type { SkillsBackend } from './types.js'

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}

/** Clone or fetch the configured remote into `context.skillsGitDir`. */
export async function ensureHostedRepository(ctx: RuntimeContext): Promise<void> {
  const remote = ctx.hostedRemoteUrl
  if (!remote) {
    throw new Error('Hosted mode requires hosted.remoteUrl / ZOO_HOSTED_REMOTE_URL.')
  }
  const gitDir = ctx.skillsGitDir
  await fs.mkdir(path.dirname(gitDir), { recursive: true })
  if (await pathExists(path.join(gitDir, '.git'))) {
    await runGit(gitDir, ['fetch', '--prune', 'origin'])
    return
  }
  if (await pathExists(gitDir)) {
    throw new Error(`Hosted cache path exists but is not a git repo: ${gitDir}`)
  }
  await runGitGlobal(['clone', remote, gitDir])
}

/**
 * Hosted mode: Git remote as source of truth (clone/fetch + local Git ops).
 * v1: `git push` on propose; forge PR/MR API integration is not implemented yet.
 */
export class HostedBackend implements SkillsBackend {
  readonly mode = 'hosted' as const
  private readonly local: LocalBackend

  constructor(readonly context: RuntimeContext) {
    this.local = new LocalBackend(context)
  }

  private async ready(): Promise<void> {
    await ensureHostedRepository(this.context)
  }

  async ping(): Promise<PingResponse> {
    await this.ready()
    return this.local.ping()
  }

  async downloadSkills(body: DownloadSkillsRequest): Promise<DownloadSkillsResponse> {
    await this.ready()
    return this.local.downloadSkills(body)
  }

  async syncSkills(body: SyncSkillsRequest): Promise<SyncSkillsResponse> {
    await this.ready()
    const result = await this.local.syncSkills(body)
    return {
      ...result,
      message: `${result.message} (fetched from ${this.context.hostedRemoteUrl}).`,
    }
  }

  async listSkills(): Promise<ListSkillsResponse> {
    await this.ready()
    return this.local.listSkills()
  }

  async proposeSubmission(body: ProposeSubmissionRequest): Promise<ProposeSubmissionResponse> {
    await this.ready()
    const repo = gitRepoFromContext(this.context)
    const result = await proposeSubmissionLocal(repo, body)
    let pushNote = ''
    try {
      await runGit(repo.gitDir, ['push', '-u', 'origin', body.branch])
      pushNote = ` Pushed branch ${body.branch} to origin.`
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      pushNote = ` Could not push to origin (${msg}). Push manually before opening a PR.`
    }
    return {
      ...result,
      message: `${result.message}${pushNote} TODO: open GitHub/GitLab PR via forge API when configured.`,
    }
  }
}
