import { defineCommand } from 'citty'
import consola from 'consola'
import { requireSkillsGitDir } from '../config/runtime-config.js'
import { resolveBackend } from '../backend/resolve.js'
import { backendCliArgs } from '../lib/cli-args.js'
import { applySyncToWorkspace, resolveLocalSkillsRoot } from '../lib/workspace-ops.js'

export const syncCommand = defineCommand({
  meta: {
    name: 'sync',
    description:
      'Pull latest skill refs and refresh local workspace copies (mode-dependent backend).',
  },
  args: {
    name: {
      type: 'string',
      description: 'Sync only one skill slug (optional).',
    },
    ...backendCliArgs,
  },
  run: async ({ args }) => {
    try {
      const { ctx, backend } = await resolveBackend({ mode: args.mode })
      requireSkillsGitDir(ctx)
      const body = args.name ? { names: [args.name] } : {}
      const data = await backend.syncSkills(body)

      if (data.synced.length === 0) {
        consola.warn('Nothing to sync.')
        return
      }

      const catalog = await backend.listSkills()
      const localRoot = resolveLocalSkillsRoot(ctx, args.dir)
      consola.info(`Mode ${backend.mode}: syncing local workspace ${localRoot}...`)

      const gitRefs = Object.fromEntries(catalog.skills.map((s) => [s.slug, s.gitRef]))
      await applySyncToWorkspace(data.synced, ctx, localRoot, gitRefs, (slug, gitRef, dest) => {
        consola.success(`${slug} @ ${gitRef} → ${dest}`)
      })

      consola.info(data.message)
    } catch (e) {
      consola.error(e instanceof Error ? e.message : e)
      process.exitCode = 1
    }
  },
})
