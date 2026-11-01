import { defineCommand } from 'citty'
import consola from 'consola'
import { resolveBackend } from '../backend/resolve.js'
import { zooModeArg } from '../lib/cli-args.js'

export const pingCommand = defineCommand({
  meta: {
    name: 'ping',
    description: 'Check connectivity to the configured backend (service or local Git).',
  },
  args: {
    mode: zooModeArg,
  },
  run: async ({ args }) => {
    try {
      const { backend } = await resolveBackend({ mode: args.mode })
      const data = await backend.ping()
      consola.success(`[${backend.mode}] ${data.service} @ ${data.timestamp}`)
    } catch (e) {
      consola.error(e instanceof Error ? e.message : e)
      process.exitCode = 1
    }
  },
})
