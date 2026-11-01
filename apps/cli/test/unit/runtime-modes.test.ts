import fs from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createSkillsBackend } from '../../src/backend/resolve.js'
import {
  parseZooMode,
  requireSkillsGitDir,
  resolveRuntimeContext,
} from '../../src/config/runtime-config.js'
import { applyDownloadToWorkspace } from '../../src/lib/workspace-ops.js'
import {
  createTempDir,
  initBareRemote,
  initSampleSkillsRepo,
} from '../helpers/git-fixtures.js'

const envSnapshot = { ...process.env }

afterEach(() => {
  process.env = { ...envSnapshot }
  vi.unstubAllGlobals()
})

describe('runtime config', () => {
  it('defaults to cs mode', () => {
    delete process.env.ZOO_MODE
    const ctx = resolveRuntimeContext({ cwd: '/tmp/project' })
    expect(ctx.mode).toBe('cs')
    expect(ctx.apiUrl).toContain('/api')
  })

  it('precedence: CLI mode over env', () => {
    process.env.ZOO_MODE = 'cs'
    expect(resolveRuntimeContext({ mode: 'local', cwd: '/tmp' }).mode).toBe('local')
  })

  it('parses mode aliases', () => {
    expect(parseZooMode('client-server')).toBe('cs')
    expect(parseZooMode('local')).toBe('local')
  })

  it('requires skills git dir for cs materialization', () => {
    delete process.env.ZOO_SKILLS_GIT_DIR
    const ctx = resolveRuntimeContext({ mode: 'cs' })
    expect(() => requireSkillsGitDir(ctx)).toThrow(/ZOO_SKILLS_GIT_DIR/)
  })

  it('loads mode from .zoo/config.json', async () => {
    const dir = await createTempDir('zoo-cfg-')
    await fs.mkdir(path.join(dir, '.zoo'), { recursive: true })
    await fs.writeFile(
      path.join(dir, '.zoo', 'config.json'),
      JSON.stringify({ mode: 'local', skillsGitDir: '/tmp/skills.git' }),
    )
    delete process.env.ZOO_MODE
    delete process.env.ZOO_SKILLS_GIT_DIR
    const ctx = resolveRuntimeContext({ cwd: dir })
    expect(ctx.mode).toBe('local')
    expect(ctx.skillsGitDir).toBe('/tmp/skills.git')
  })
})

describe('local backend', () => {
  it('download + materialize all skills', async () => {
    const repo = await createTempDir('zoo-local-repo-')
    await initSampleSkillsRepo(repo)
    const workspace = await createTempDir('zoo-local-ws-')
    process.env.ZOO_SKILLS_GIT_DIR = repo
    const ctx = resolveRuntimeContext({ mode: 'local', cwd: workspace })
    const backend = await createSkillsBackend(ctx)
    const data = await backend.downloadSkills({ all: true })
    expect(data.downloaded).toContain('entry-skill')
    await applyDownloadToWorkspace(data, ctx, path.join(workspace, 'skills'))
    const skillMd = await fs.readFile(
      path.join(workspace, 'skills', 'entry-skill', 'SKILL.md'),
      'utf8',
    )
    expect(skillMd).toContain('Entry Skill')
  })

  it('sync lists refreshed slugs', async () => {
    const repo = await createTempDir('zoo-sync-repo-')
    await initSampleSkillsRepo(repo)
    process.env.ZOO_SKILLS_GIT_DIR = repo
    const ctx = resolveRuntimeContext({ mode: 'local' })
    const backend = await createSkillsBackend(ctx)
    const sync = await backend.syncSkills({})
    expect(sync.synced).toContain('entry-skill')
    const catalog = await backend.listSkills()
    expect(catalog.skills.some((s) => s.slug === 'entry-skill')).toBe(true)
  })

  it('propose records submission after branch commit', async () => {
    const repo = await createTempDir('zoo-prop-repo-')
    await initSampleSkillsRepo(repo)
    await runGitInRepo(repo, ['checkout', '-b', 'tune/entry'])
    await fs.appendFile(path.join(repo, 'skills', 'entry-skill', 'SKILL.md'), '\nMore copy.\n')
    await runGitInRepo(repo, ['add', '.'])
    await runGitInRepo(repo, ['commit', '-m', 'tune copy'])
    process.env.ZOO_SKILLS_GIT_DIR = repo
    const ctx = resolveRuntimeContext({ mode: 'local' })
    const backend = await createSkillsBackend(ctx)
    const result = await backend.proposeSubmission({
      skillName: 'entry-skill',
      branch: 'tune/entry',
      title: 'Improve copy',
    })
    expect(result.submission.status).toBe('open')
    const raw = await fs.readFile(path.join(repo, '.zoo', 'submissions.json'), 'utf8')
    expect(raw).toContain('Improve copy')
  })
})

describe('client-server backend', () => {
  it('ping uses HTTP apiUrl', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ ok: true, service: 'zoo-v5', timestamp: 't' }),
      })),
    )
    const ctx = resolveRuntimeContext({ mode: 'cs', cwd: '/tmp' })
    ctx.apiUrl = 'http://example.test/api'
    const backend = await createSkillsBackend(ctx)
    const ping = await backend.ping()
    expect(ping.ok).toBe(true)
    expect(fetch).toHaveBeenCalledWith(
      'http://example.test/api/ping',
      expect.objectContaining({ headers: expect.any(Object) }),
    )
  })

  it('fails ping when API unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 503, text: async () => 'down' })),
    )
    const ctx = resolveRuntimeContext({ mode: 'cs' })
    const backend = await createSkillsBackend(ctx)
    await expect(backend.ping()).rejects.toThrow(/API 503/)
  })
})

describe('hosted backend', () => {
  it('clone remote and download skills', async () => {
    const source = await createTempDir('zoo-host-src-')
    await initSampleSkillsRepo(source)
    const bare = await createTempDir('zoo-host-bare-')
    await initBareRemote(bare, source)
    const workspace = await createTempDir('zoo-host-ws-')
    process.env.ZOO_HOSTED_REMOTE_URL = path.resolve(bare)
    const ctx = resolveRuntimeContext({ mode: 'hosted', cwd: workspace })
    const backend = await createSkillsBackend(ctx)
    const data = await backend.downloadSkills({ name: 'entry-skill' })
    expect(data.downloaded).toEqual(['entry-skill'])
    await applyDownloadToWorkspace(data, ctx, path.join(workspace, 'skills'))
    await expect(
      fs.access(path.join(workspace, 'skills', 'entry-skill', 'SKILL.md')),
    ).resolves.toBeUndefined()
  })
})

async function runGitInRepo(repo: string, args: string[]): Promise<void> {
  const { runGitGlobal } = await import('../../src/lib/workspace.js')
  await runGitGlobal(['-C', repo, ...args])
}
