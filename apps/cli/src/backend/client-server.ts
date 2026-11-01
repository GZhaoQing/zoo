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
import { createApiFetch } from '../client.js'
import type { SkillsBackend } from './types.js'

export class ClientServerBackend implements SkillsBackend {
  readonly mode = 'cs' as const
  private readonly fetch: ReturnType<typeof createApiFetch>

  constructor(readonly context: RuntimeContext) {
    this.fetch = createApiFetch(context.apiUrl)
  }

  ping(): Promise<PingResponse> {
    return this.fetch<PingResponse>('/ping')
  }

  downloadSkills(body: DownloadSkillsRequest): Promise<DownloadSkillsResponse> {
    return this.fetch<DownloadSkillsResponse>('/skills/download', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  syncSkills(body: SyncSkillsRequest): Promise<SyncSkillsResponse> {
    return this.fetch<SyncSkillsResponse>('/skills/sync', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  listSkills(): Promise<ListSkillsResponse> {
    return this.fetch<ListSkillsResponse>('/skills')
  }

  proposeSubmission(body: ProposeSubmissionRequest): Promise<ProposeSubmissionResponse> {
    return this.fetch<ProposeSubmissionResponse>('/submissions/propose', {
      method: 'POST',
      body: JSON.stringify({
        skillName: body.skillName,
        branch: body.branch,
        baseBranch: body.baseBranch,
        title: body.title,
        description: body.description,
      }),
    })
  }
}
