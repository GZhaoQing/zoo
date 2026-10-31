import type {
  ListSkillsResponse,
  SkillBlobResponse,
  SkillSummary,
  SkillTreeResponse,
} from '@zoo-v5/contracts'

async function parseError(res: Response): Promise<string> {
  const text = await res.text()
  try {
    const body = JSON.parse(text) as { error?: string; code?: string }
    if (body.error) return `${body.code ?? res.status}: ${body.error}`
  } catch {
    /* ignore */
  }
  return text || res.statusText
}

export async function fetchSkills(): Promise<SkillSummary[]> {
  const res = await fetch('/api/skills')
  if (!res.ok) throw new Error(await parseError(res))
  const data = (await res.json()) as ListSkillsResponse
  return data.skills
}

export async function fetchSkillTree(
  slug: string,
  gitRef: string,
  path = '',
): Promise<SkillTreeResponse> {
  const params = new URLSearchParams({ gitRef })
  if (path) params.set('path', path)
  const res = await fetch(`/api/skills/${encodeURIComponent(slug)}/tree?${params}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<SkillTreeResponse>
}

export async function fetchSkillBlob(
  slug: string,
  gitRef: string,
  filePath: string,
): Promise<SkillBlobResponse> {
  const params = new URLSearchParams({ gitRef, path: filePath })
  const res = await fetch(`/api/skills/${encodeURIComponent(slug)}/blob?${params}`)
  if (!res.ok) throw new Error(await parseError(res))
  return res.json() as Promise<SkillBlobResponse>
}

export async function fetchSkill(slug: string): Promise<SkillSummary | undefined> {
  const res = await fetch(`/api/skills/${encodeURIComponent(slug)}`)
  if (res.status === 404) return undefined
  if (!res.ok) throw new Error(await parseError(res))
  const data = (await res.json()) as { skill: SkillSummary }
  return data.skill
}
