import fs from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { isolatedAcceptanceEnv, runZoo } from '../helpers/cli-runner.js'
import {
  addTuneBranch,
  createTempDir,
  initSampleSkillsRepo,
  writeZooConfig,
} from '../helpers/git-fixtures.js'
import { isServiceStackAvailable, startTestService, type TestServiceHandle } from '../helpers/service-fixture.js'

const envSnapshot = { ...process.env }
const serviceAvailable = await isServiceStackAvailable()

describe.skipIf(!serviceAvailable)('acceptance: cs mode (CLI + FastAPI service)', () => {
  let service: TestServiceHandle
  let skillsRepo: string
  let projectDir: string
  let isolatedHome: string

  beforeAll(async () => {
    skillsRepo = await createTempDir('zoo-acc-cs-repo-')
    await initSampleSkillsRepo(skillsRepo)
    service = await startTestService(skillsRepo)
  }, 60_000)

  afterAll(async () => {
    await service?.stop()
  })

  beforeEach(async () => {
    projectDir = await createTempDir('zoo-acc-cs-proj-')
    isolatedHome = await createTempDir('zoo-acc-home-')
    process.env = { ...envSnapshot }
  })

  function csEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
    return isolatedAcceptanceEnv({
      HOME: isolatedHome,
      ZOO_MODE: 'cs',
      ZOO_API_URL: service.baseUrl,
      ZOO_SKILLS_GIT_DIR: skillsRepo,
      ...extra,
    })
  }

  it('ping reaches running service', async () => {
    const result = await runZoo(['ping', '--mode', 'cs'], {
      cwd: projectDir,
      env: csEnv(),
    })
    expect(result.code).toBe(0)
    const res = await fetch(`${service.baseUrl}/ping`)
    expect(res.ok).toBe(true)
  })

  it('skills download --all materializes via service refs + local git archive', async () => {
    const result = await runZoo(['skills', 'download', '--all', '--mode', 'cs', '--dir', 'dl'], {
      cwd: projectDir,
      env: csEnv(),
    })
    expect(result.code).toBe(0)
    const skillMd = await fs.readFile(path.join(projectDir, 'dl', 'workflow', 'entry-skill', 'SKILL.md'), 'utf8')
    expect(skillMd).toContain('Entry Skill')
  })

  it('skills download --name entry-skill', async () => {
    const result = await runZoo(
      ['skills', 'download', '--name', 'entry-skill', '--mode', 'cs', '--dir', 'one'],
      { cwd: projectDir, env: csEnv() },
    )
    expect(result.code).toBe(0)
    await expect(
      fs.access(path.join(projectDir, 'one', 'workflow', 'entry-skill', 'SKILL.md')),
    ).resolves.toBeUndefined()
  })

  it('sync --name refreshes workspace from service catalog', async () => {
    await runZoo(['skills', 'download', '--all', '--mode', 'cs', '--dir', 'sync-ws'], {
      cwd: projectDir,
      env: csEnv(),
    })
    const result = await runZoo(
      ['sync', '--name', 'entry-skill', '--mode', 'cs', '--dir', 'sync-ws'],
      { cwd: projectDir, env: csEnv() },
    )
    expect(result.code).toBe(0)
    await expect(
      fs.access(path.join(projectDir, 'sync-ws', 'workflow', 'entry-skill', 'SKILL.md')),
    ).resolves.toBeUndefined()
  })

  it('sync all skills', async () => {
    const result = await runZoo(['sync', '--mode', 'cs', '--dir', 'sync-all'], {
      cwd: projectDir,
      env: csEnv(),
    })
    expect(result.code).toBe(0)
    await expect(
      fs.access(path.join(projectDir, 'sync-all', 'workflow', 'entry-skill', 'SKILL.md')),
    ).resolves.toBeUndefined()
  })

  it('pr propose via service after branch commit in skills repo', async () => {
    const repo = await createTempDir('zoo-acc-cs-prop-')
    await initSampleSkillsRepo(repo)
    await addTuneBranch(repo)
    const propService = await startTestService(repo)
    try {
      const result = await runZoo(
        [
          'pr',
          'propose',
          '--skill',
          'entry-skill',
          '--branch',
          'tune/entry',
          '--title',
          'CS acceptance propose',
          '--mode',
          'cs',
        ],
        {
          cwd: projectDir,
          env: isolatedAcceptanceEnv({
            HOME: isolatedHome,
            ZOO_MODE: 'cs',
            ZOO_API_URL: propService.baseUrl,
            ZOO_SKILLS_GIT_DIR: repo,
          }),
        },
      )
      expect(result.code).toBe(0)
      const subs = await fs.readFile(path.join(repo, '.zoo', 'submissions.json'), 'utf8')
      expect(subs).toContain('CS acceptance propose')
    } finally {
      await propService.stop()
    }
  })

  it('uses apiUrl from .zoo/config.json when ZOO_API_URL unset', async () => {
    await writeZooConfig(projectDir, {
      mode: 'cs',
      apiUrl: service.baseUrl,
      skillsGitDir: skillsRepo,
    })
    const result = await runZoo(['ping'], {
      cwd: projectDir,
      env: isolatedAcceptanceEnv({
        HOME: isolatedHome,
        ZOO_SKILLS_GIT_DIR: skillsRepo,
      }),
    })
    expect(result.code).toBe(0)
  })

  it('fails ping when service URL unreachable', async () => {
    const result = await runZoo(['ping', '--mode', 'cs'], {
      cwd: projectDir,
      env: isolatedAcceptanceEnv({ ZOO_API_URL: 'http://127.0.0.1:1/api' }),
    })
    expect(result.code).not.toBe(0)
  })

  it('fails download when ZOO_SKILLS_GIT_DIR unset in cs mode', async () => {
    const result = await runZoo(['skills', 'download', '--all', '--mode', 'cs'], {
      cwd: projectDir,
      env: isolatedAcceptanceEnv({
        HOME: isolatedHome,
        ZOO_API_URL: service.baseUrl,
      }),
      unsetEnv: ['ZOO_SKILLS_GIT_DIR'],
    })
    expect(result.code).not.toBe(0)
    expect(result.combined).toMatch(/ZOO_SKILLS_GIT_DIR|skillsGitDir|required/i)
  })
})

describe('acceptance: cs mode (misconfiguration without service stack)', () => {
  it('fails ping against closed port without starting service', async () => {
    const projectDir = await createTempDir('zoo-acc-cs-bad-')
    const home = await createTempDir('zoo-acc-home-')
    const result = await runZoo(['ping', '--mode', 'cs'], {
      cwd: projectDir,
      env: isolatedAcceptanceEnv({ HOME: home, ZOO_API_URL: 'http://127.0.0.1:1/api' }),
    })
    expect(result.code).not.toBe(0)
  })
})
