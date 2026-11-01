import type { DownloadSkillsResponse, ListSkillsResponse } from '@zoo-v5/contracts'
import { defineCommand } from 'citty'
import consola from 'consola'
import { apiFetch } from '../client.js'
import { resolveSkillsWorkspaceDir } from '../config.js'
import {
  materializeSkill,
  readManifest,
  updateManifestFromDownload,
  writeManifest,
} from '../lib/workspace.js'

export const skillsDownloadCommand = defineCommand({
  meta: {
    name: 'download',
    description:
      'Download skills from the service and materialize into the local workspace (Git archive at pinned gitRefs).',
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
    dir: {
      type: 'string',
      description:
        'Destination directory for skill folders (relative or absolute). Default: ZOO_SKILLS_LOCAL_DIR or ./skills.',
    },
  },
  run: async ({ args }) => {
    if (!args.all && !args.name) {
      consola.error('Pass --all or --name <skill>.')
      process.exitCode = 1
      return
    }

    try {
      const data = await apiFetch<DownloadSkillsResponse>('/skills/download', {
        method: 'POST',
        body: JSON.stringify({ all: args.all, name: args.name }),
      })

      if (data.downloaded.length === 0) {
        consola.warn(data.message)
        process.exitCode = 1
        return
      }

      const localRoot = resolveSkillsWorkspaceDir(args.dir)
      consola.info(`Materializing into ${localRoot} (ZOO_SKILLS_GIT_DIR archive)...`)

      for (const slug of data.downloaded) {
        const gitRef = data.gitRefs[slug]
        if (!gitRef) {
          consola.warn(`No gitRef for ${slug}, skipping.`)
          continue
        }
        const dest = await materializeSkill(slug, gitRef, localRoot)
        consola.success(`${slug} @ ${gitRef} → ${dest}`)
      }

      await updateManifestFromDownload(data, localRoot)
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
