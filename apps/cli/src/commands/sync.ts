import type { ListSkillsResponse, SyncSkillsResponse } from '@zoo-v5/contracts'
import { defineCommand } from 'citty'
import consola from 'consola'
import { apiFetch } from '../client.js'
import { resolveSkillsWorkspaceDir, sourceGitDir } from '../config.js'
import { skillsWorkspaceDirArg } from '../lib/cli-args.js'
import { materializeSkill, readManifest, writeManifest } from '../lib/workspace.js'

export const syncCommand = defineCommand({
  meta: {
    name: 'sync',
    description:
      'Pull latest skill refs from the service and refresh local workspace copies (requires ZOO_SKILLS_GIT_DIR).',
  },
  args: {
    name: {
      type: 'string',
      description: 'Sync only one skill slug (optional).',
    },
    dir: skillsWorkspaceDirArg,
  },
  run: async ({ args }) => {
    try {
      const body = args.name ? { names: [args.name] } : {}
      const data = await apiFetch<SyncSkillsResponse>('/skills/sync', {
        method: 'POST',
        body: JSON.stringify(body),
      })

      if (data.synced.length === 0) {
        consola.warn('Nothing to sync.')
        return
      }

      const catalog = await apiFetch<ListSkillsResponse>('/skills')
      const localRoot = resolveSkillsWorkspaceDir(args.dir)
      consola.info(`Syncing local workspace ${localRoot}...`)
      const manifest = await readManifest(localRoot)
      manifest.sourceGitDir = sourceGitDir()
      const now = new Date().toISOString()

      for (const slug of data.synced) {
        const skill = catalog.skills.find((s) => s.slug === slug)
        if (!skill) {
          consola.warn(`Slug ${slug} not in catalog, skipping.`)
          continue
        }
        const dest = await materializeSkill(slug, skill.gitRef, localRoot)
        manifest.skills[slug] = { gitRef: skill.gitRef, updatedAt: now }
        consola.success(`${slug} @ ${skill.gitRef} → ${dest}`)
      }

      await writeManifest(manifest, localRoot)
      consola.info(data.message)
    } catch (e) {
      consola.error(e instanceof Error ? e.message : e)
      process.exitCode = 1
    }
  },
})
