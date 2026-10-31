import type {
  GetSubmissionResponse,
  GitSubmission,
  ListSubmissionsResponse,
  ReviewActionResponse,
} from '@zoo-v5/contracts'
import { apiFetch } from './http'

export async function fetchSubmissions(): Promise<GitSubmission[]> {
  const data = await apiFetch<ListSubmissionsResponse>('/submissions')
  return data.submissions
}

export async function fetchSubmission(id: string): Promise<GitSubmission> {
  const data = await apiFetch<GetSubmissionResponse>(`/submissions/${encodeURIComponent(id)}`)
  return data.submission
}

export async function acceptSubmission(id: string): Promise<ReviewActionResponse> {
  return apiFetch<ReviewActionResponse>(`/submissions/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
    body: '{}',
  })
}

export async function forkSubmission(id: string): Promise<ReviewActionResponse> {
  return apiFetch<ReviewActionResponse>(`/submissions/${encodeURIComponent(id)}/fork`, {
    method: 'POST',
    body: '{}',
  })
}
