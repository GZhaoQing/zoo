import { defineCommand } from 'citty'
import consola from 'consola'
import { requireSkillsGitDir } from '../config/runtime-config.js'
import { resolveBackend } from '../backend/resolve.js'
import { backendCliArgs } from '../lib/cli-args.js'
import { applyDownloadToWorkspace, resolveLocalSkillsRoot } from '../lib/workspace-ops.js'

export const skillsDownloadCommand = defineCommand({
  meta: {
    name: 'download',
    description:
      'Download skills and materialize into the local workspace (Git archive at pinned gitRefs).',
  },
  args: {
    all: {
      type: 'boolean',
      description: 'Download every skill in the library.',
    },
    name: {
      type: 'string',
      description: 'Download a single skill by slug or display name.',
    },
    ...backendCliArgs,
  },
  run: async ({ args }) => {
    if (!args.all && !args.name) {
      consola.error('Pass --all or --name <skill>.')
      process.exitCode = 1
      return
    }

    try {
      const { ctx, backend } = await resolveBackend({ mode: args.mode })
      requireSkillsGitDir(ctx)
      const data = await backend.downloadSkills({ all: args.all, name: args.name })

      if (data.downloaded.length === 0) {
        consola.warn(data.message)
        process.exitCode = 1
        return
      }

      const localRoot = resolveLocalSkillsRoot(ctx, args.dir)
      consola.info(`Mode ${backend.mode}: materializing into ${localRoot}...`)

      await applyDownloadToWorkspace(data, ctx, localRoot, (slug, gitRef, dest) => {
        consola.success(`${slug} @ ${gitRef} → ${dest}`)
      })

      consola.info(data.message)
    } catch (e) {
      consola.error(e instanceof Error ? e.message : e)
      process.exitCode = 1
    }
  },
})

export const skillsCommand = defineCommand({
  meta: {
    name: 'skills',
    description: 'Manage the skill library (download into local workspace).',
  },
  subCommands: {
    download: skillsDownloadCommand,
  },
})
