import type { RuntimeContext, RuntimeOverrides } from '../config/runtime-config.js'
import { resolveRuntimeContext } from '../config/runtime-config.js'
import { ClientServerBackend } from './client-server.js'
import { HostedBackend } from './hosted.js'
import { LocalBackend } from './local.js'
import type { SkillsBackend } from './types.js'

export async function createSkillsBackend(ctx: RuntimeContext): Promise<SkillsBackend> {
  switch (ctx.mode) {
    case 'cs':
      return new ClientServerBackend(ctx)
    case 'local':
      return new LocalBackend(ctx)
    case 'hosted':
      return new HostedBackend(ctx)
    default: {
      const _exhaustive: never = ctx.mode
      throw new Error(`Unknown mode: ${_exhaustive}`)
    }
  }
}

export async function resolveBackend(
  overrides: RuntimeOverrides = {},
): Promise<{ ctx: RuntimeContext; backend: SkillsBackend }> {
  const ctx = resolveRuntimeContext(overrides)
  const backend = await createSkillsBackend(ctx)
  return { ctx, backend }
}
