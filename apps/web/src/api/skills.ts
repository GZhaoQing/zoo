import type {
  ListSkillsResponse,
  SkillBlobResponse,
  SkillSummary,
  SkillTreeResponse,
} from '@zoo-v5/contracts'
import { apiFetch } from './http'

export async function fetchSkills(): Promise<SkillSummary[]> {
  const data = await apiFetch<ListSkillsResponse>('/skills')
  return data.skills
}

export async function fetchSkillTree(
  slug: string,
  gitRef: string,
  path = '',
): Promise<SkillTreeResponse> {
  const params = new URLSearchParams({ gitRef })
  if (path) params.set('path', path)
  return apiFetch<SkillTreeResponse>(
    `/skills/${encodeURIComponent(slug)}/tree?${params}`,
  )
}

export async function fetchSkillBlob(
  slug: string,
  gitRef: string,
  filePath: string,
): Promise<SkillBlobResponse> {
  const params = new URLSearchParams({ gitRef, path: filePath })
  return apiFetch<SkillBlobResponse>(
    `/skills/${encodeURIComponent(slug)}/blob?${params}`,
  )
}

export async function fetchSkill(slug: string): Promise<SkillSummary | undefined> {
  try {
    const data = await apiFetch<{ skill: SkillSummary }>(`/skills/${encodeURIComponent(slug)}`)
    return data.skill
  } catch (e) {
    if (e instanceof Error && e.message.includes('SKILL_NOT_FOUND')) return undefined
    throw e
  }
}

export async function fetchPing() {
  return apiFetch<{ ok: true; service: string; timestamp: string }>('/ping')
}
