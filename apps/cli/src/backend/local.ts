import type {
  DownloadSkillsRequest,
  DownloadSkillsResponse,
  ListSkillsResponse,
  PingResponse,
  ProposeSubmissionRequest,
  ProposeSubmissionResponse,
  SyncSkillsRequest,
  SyncSkillsResponse,
} from '@zoo/contracts'

import type { RuntimeContext } from '../config/runtime-config.js'
import {
  downloadSkillsLocal,
  gitRepoFromContext,
  listSkills,
  proposeSubmissionLocal,
  syncSkillsLocal,
} from '../lib/git-repo.js'
import type { SkillsBackend } from './types.js'

export class LocalBackend implements SkillsBackend {
  readonly mode = 'local' as const

  constructor(readonly context: RuntimeContext) {}

  async ping(): Promise<PingResponse> {
    await listSkills(gitRepoFromContext(this.context))
    return {
      ok: true,
      service: 'zoo',
      timestamp: new Date().toISOString(),
    }
  }

  downloadSkills(body: DownloadSkillsRequest): Promise<DownloadSkillsResponse> {
    return downloadSkillsLocal(gitRepoFromContext(this.context), body)
  }

  syncSkills(body: SyncSkillsRequest): Promise<SyncSkillsResponse> {
    return syncSkillsLocal(gitRepoFromContext(this.context), body)
  }

  listSkills(): Promise<ListSkillsResponse> {
    return listSkills(gitRepoFromContext(this.context))
  }

  proposeSubmission(body: ProposeSubmissionRequest): Promise<ProposeSubmissionResponse> {
    return proposeSubmissionLocal(gitRepoFromContext(this.context), body)
  }
}
