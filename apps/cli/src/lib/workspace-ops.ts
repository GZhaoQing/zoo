import fs from 'node:fs/promises'
import path from 'node:path'

import type { DownloadSkillsResponse, SkillSummary } from '@zoo-v5/contracts'

import type { RuntimeContext } from '../config/runtime-config.js'
import { resolveSkillsWorkspaceDir } from '../config.js'
import {
  categoryForSkillPath,
  materializeSkill,
  readManifest,
  recordedSkillPath,
  writeManifest,
  type WorkspaceManifest,
  type WorkspaceSkillPin,
} from './workspace.js'

export function skillRepoPathForPrefix(skillPath: string, skillsPrefix: string): string {
  return `${skillsPrefix}/${skillPath}`
}

export function resolveLocalSkillsRoot(ctx: RuntimeContext, dirOverride?: string): string {
  if (dirOverride?.trim()) {
    return resolveSkillsWorkspaceDir(dirOverride)
  }
  return ctx.skillsLocalDir
}

async function removeStaleSkillDir(
  manifest: WorkspaceManifest,
  localRoot: string,
  slug: string,
  skillPath: string,
): Promise<void> {
  const previous = manifest.skills[slug]
  if (!previous) return
  const previousPath = recordedSkillPath(slug, previous)
  if (previousPath === skillPath) return
  await fs.rm(path.join(localRoot, previousPath), { recursive: true, force: true })
}

function pinSkill(
  manifest: WorkspaceManifest,
  slug: string,
  gitRef: string,
  skillPath: string,
  category: string | undefined,
  updatedAt: string,
): void {
  const pin: WorkspaceSkillPin = { gitRef, updatedAt, path: skillPath }
  if (category) pin.category = category
  manifest.skills[slug] = pin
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
    const skillPath = data.paths?.[slug] ?? slug
    const category = categoryForSkillPath(slug, skillPath)
    await removeStaleSkillDir(manifest, localRoot, slug, skillPath)
    const dest = await materializeSkill(slug, gitRef, localRoot, {
      gitDir: ctx.skillsGitDir,
      skillsPrefix: ctx.skillsPrefix,
      skillPath,
    })
    pinSkill(manifest, slug, gitRef, skillPath, category, now)
    onMaterialized?.(slug, gitRef, dest)
  }
  await writeManifest(manifest, localRoot)
}

export async function applySyncToWorkspace(
  synced: string[],
  ctx: RuntimeContext,
  localRoot: string,
  catalog: SkillSummary[],
  onMaterialized?: (slug: string, gitRef: string, dest: string) => void,
): Promise<void> {
  const manifest = await readManifest(localRoot, ctx.skillsGitDir)
  manifest.sourceGitDir = ctx.skillsGitDir
  const now = new Date().toISOString()
  const bySlug = new Map(catalog.map((skill) => [skill.slug, skill]))
  for (const slug of synced) {
    const skill = bySlug.get(slug)
    const gitRef = skill?.gitRef
    if (!gitRef) continue
    const skillPath = skill.path || slug
    const category = skill.category ?? categoryForSkillPath(slug, skillPath)
    await removeStaleSkillDir(manifest, localRoot, slug, skillPath)
    const dest = await materializeSkill(slug, gitRef, localRoot, {
      gitDir: ctx.skillsGitDir,
      skillsPrefix: ctx.skillsPrefix,
      skillPath,
    })
    pinSkill(manifest, slug, gitRef, skillPath, category, now)
    onMaterialized?.(slug, gitRef, dest)
  }
  await writeManifest(manifest, localRoot)
}
