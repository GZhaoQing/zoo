import type { SyncSkillsResponse } from '@zoo-v5/contracts'
import { defineCommand } from 'citty'
import consola from 'consola'
import { apiFetch } from '../client.js'

export const syncCommand = defineCommand({
  meta: {
    name: 'sync',
    description: 'Pull the latest skills from the remote library (git fetch/merge semantics).',
  },
  run: async () => {
    const data = await apiFetch<SyncSkillsResponse>('/skills/sync', {
      method: 'POST',
      body: JSON.stringify({}),
    })

    consola.info(data.message)
    consola.log('Synced:', data.synced.join(', '))
  },
})
