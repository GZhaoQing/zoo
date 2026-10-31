import type { PingResponse } from '@zoo-v5/contracts'
import { defineCommand } from 'citty'
import consola from 'consola'
import { apiFetch } from '../client.js'

export const pingCommand = defineCommand({
  meta: {
    name: 'ping',
    description: 'Check connectivity to the zoo-v5 service (/api/ping).',
  },
  run: async () => {
    const data = await apiFetch<PingResponse>('/ping')
    consola.success(`${data.service} @ ${data.timestamp}`)
  },
})
