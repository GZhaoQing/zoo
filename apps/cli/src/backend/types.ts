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

import type { RuntimeContext, ZooMode } from '../config/runtime-config.js'

/** Port for skill library operations — implemented per runtime mode. */
export interface SkillsBackend {
  readonly mode: ZooMode
  readonly context: RuntimeContext
  ping(): Promise<PingResponse>
  downloadSkills(body: DownloadSkillsRequest): Promise<DownloadSkillsResponse>
  syncSkills(body: SyncSkillsRequest): Promise<SyncSkillsResponse>
  listSkills(): Promise<ListSkillsResponse>
  proposeSubmission(body: ProposeSubmissionRequest): Promise<ProposeSubmissionResponse>
}
