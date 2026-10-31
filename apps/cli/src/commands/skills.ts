import type { DownloadSkillsResponse } from '@zoo-v5/contracts'
import { defineCommand } from 'citty'
import consola from 'consola'
import { apiFetch } from '../client.js'

export const skillsDownloadCommand = defineCommand({
  meta: {
    name: 'download',
    description:
      'Download skills from the library — use --all or --name <slug> (Git-backed refs).',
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
  },
  run: async ({ args }) => {
    if (!args.all && !args.name) {
      consola.error('Pass --all or --name <skill>.')
      process.exitCode = 1
      return
    }

    const data = await apiFetch<DownloadSkillsResponse>('/skills/download', {
      method: 'POST',
      body: JSON.stringify({ all: args.all, name: args.name }),
    })

    consola.info(data.message)
    consola.log('Downloaded:', data.downloaded.join(', ') || '(none)')
  },
})

export const skillsCommand = defineCommand({
  meta: {
    name: 'skills',
    description: 'Manage the skill library (download, etc.).',
  },
  subCommands: {
    download: skillsDownloadCommand,
  },
})
