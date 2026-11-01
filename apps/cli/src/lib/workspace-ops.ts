import type { DownloadSkillsResponse } from '@zoo-v5/contracts'

import type { RuntimeContext } from '../config/runtime-config.js'
import { resolveSkillsWorkspaceDir } from '../config.js'
import {
  materializeSkill,
  readManifest,
  writeManifest,
} from './workspace.js'

export function skillRepoPathForPrefix(slug: string, skillsPrefix: string): string {
  return `${skillsPrefix}/${slug}`
}

export function resolveLocalSkillsRoot(ctx: RuntimeContext, dirOverride?: string): string {
  if (dirOverride?.trim()) {
    return resolveSkillsWorkspaceDir(dirOverride)
  }
  return ctx.skillsLocalDir
}

export async function applyDownloadToWorkspace(
  data: DownloadSkillsResponse,
  ctx: RuntimeContext,
  localRoot: string,
  onMaterialized?: (slug: string, gitRef: string, dest: string) => void,
): Promise<void> {
  const manifest = await readManifest(localRoot, ctx.skillsGitDir)
  const now = new Date().toISOString()
  manifest.sourceGitDir = ctx.skillsGitDir
  for (const slug of data.downloaded) {
    const gitRef = data.gitRefs[slug]
    if (!gitRef) continue
    const dest = await materializeSkill(slug, gitRef, localRoot, {
      gitDir: ctx.skillsGitDir,
      skillsPrefix: ctx.skillsPrefix,
    })
    manifest.skills[slug] = { gitRef, updatedAt: now }
    onMaterialized?.(slug, gitRef, dest)
  }
  await writeManifest(manifest, localRoot)
}

export async function applySyncToWorkspace(
  synced: string[],
  ctx: RuntimeContext,
  localRoot: string,
  catalogGitRefs: Record<string, string>,
  onMaterialized?: (slug: string, gitRef: string, dest: string) => void,
): Promise<void> {
  const manifest = await readManifest(localRoot, ctx.skillsGitDir)
  manifest.sourceGitDir = ctx.skillsGitDir
  const now = new Date().toISOString()
  for (const slug of synced) {
    const gitRef = catalogGitRefs[slug]
    if (!gitRef) continue
    const dest = await materializeSkill(slug, gitRef, localRoot, {
      gitDir: ctx.skillsGitDir,
      skillsPrefix: ctx.skillsPrefix,
    })
    manifest.skills[slug] = { gitRef, updatedAt: now }
    onMaterialized?.(slug, gitRef, dest)
  }
  await writeManifest(manifest, localRoot)
}
