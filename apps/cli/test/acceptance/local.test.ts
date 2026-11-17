import fs from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { isolatedAcceptanceEnv, runZoo } from '../helpers/cli-runner.js'
import {
  addTuneBranch,
  createTempDir,
  initSampleSkillsRepo,
  writeZooConfig,
} from '../helpers/git-fixtures.js'

const envSnapshot = { ...process.env }

describe('acceptance: local mode (CLI process)', () => {
  let skillsRepo: string
  let projectDir: string
  let isolatedHome: string

  beforeEach(async () => {
    skillsRepo = await createTempDir('zoo-acc-local-repo-')
    projectDir = await createTempDir('zoo-acc-local-proj-')
    isolatedHome = await createTempDir('zoo-acc-home-')
    await initSampleSkillsRepo(skillsRepo)
    process.env = { ...envSnapshot }
  })

  afterEach(() => {
    process.env = { ...envSnapshot }
  })

  function localEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
    return isolatedAcceptanceEnv({
      HOME: isolatedHome,
      ZOO_SKILLS_GIT_DIR: skillsRepo,
      ...extra,
    })
  }

  it('ping succeeds against local Git backend', async () => {
    const result = await runZoo(['ping', '--mode', 'local'], {
      cwd: projectDir,
      env: localEnv(),
    })
    expect(result.code).toBe(0)
  })

  it('skills download --all materializes under default workspace', async () => {
    const result = await runZoo(['skills', 'download', '--all', '--mode', 'local'], {
      cwd: projectDir,
      env: localEnv({ ZOO_SKILLS_LOCAL_DIR: './skills-out' }),
    })
    expect(result.code).toBe(0)
    const skillMd = await fs.readFile(
      path.join(projectDir, 'skills-out', 'workflow', 'entry-skill', 'SKILL.md'),
      'utf8',
    )
    expect(skillMd).toContain('Entry Skill')
  })

  it('skills download --name with --dir', async () => {
    const agentsDir = path.join(projectDir, '.agents', 'skills')
    const result = await runZoo(
      [
        'skills',
        'download',
        '--name',
        'entry-skill',
        '--dir',
        '.agents/skills',
        '--mode',
        'local',
      ],
      { cwd: projectDir, env: localEnv() },
    )
    expect(result.code).toBe(0)
    await expect(fs.access(path.join(agentsDir, 'workflow', 'entry-skill', 'SKILL.md'))).resolves.toBeUndefined()
  })

  it('sync refreshes a named skill into --dir workspace', async () => {
    const ws = path.join(projectDir, 'ws')
    await runZoo(
      ['skills', 'download', '--all', '--mode', 'local', '--dir', 'ws'],
      { cwd: projectDir, env: localEnv() },
    )
    const result = await runZoo(
      ['sync', '--name', 'entry-skill', '--mode', 'local', '--dir', 'ws'],
      { cwd: projectDir, env: localEnv() },
    )
    expect(result.code).toBe(0)
    await expect(fs.access(path.join(ws, 'workflow', 'entry-skill', 'SKILL.md'))).resolves.toBeUndefined()
  })

  it('sync all skills without --name', async () => {
    const result = await runZoo(['sync', '--mode', 'local', '--dir', 'skills-cache'], {
      cwd: projectDir,
      env: localEnv(),
    })
    expect(result.code).toBe(0)
    await expect(
      fs.access(path.join(projectDir, 'skills-cache', 'workflow', 'entry-skill', 'SKILL.md')),
    ).resolves.toBeUndefined()
  })

  it('pr propose records submission after Git branch work', async () => {
    await addTuneBranch(skillsRepo)
    const result = await runZoo(
      [
        'pr',
        'propose',
        '--skill',
        'entry-skill',
        '--branch',
        'tune/entry',
        '--title',
        'Acceptance proposal',
        '--mode',
        'local',
      ],
      { cwd: projectDir, env: localEnv() },
    )
    expect(result.code).toBe(0)
    const subs = await fs.readFile(path.join(skillsRepo, '.zoo', 'submissions.json'), 'utf8')
    expect(subs).toContain('Acceptance proposal')
  })

  it('respects .zoo/config.json mode and skillsGitDir when --mode omitted', async () => {
    await writeZooConfig(projectDir, {
      mode: 'local',
      skillsGitDir: skillsRepo,
    })
    const result = await runZoo(['ping'], {
      cwd: projectDir,
      env: localEnv(),
    })
    expect(result.code).toBe(0)
  })

  it('CLI --mode overrides config file mode', async () => {
    await writeZooConfig(projectDir, { mode: 'local', skillsGitDir: skillsRepo })
    const result = await runZoo(['ping', '--mode', 'cs'], {
      cwd: projectDir,
      env: localEnv({ ZOO_API_URL: 'http://127.0.0.1:9/api' }),
    })
    expect(result.code).not.toBe(0)
  })

  it('fails clearly when skills git dir missing in local mode', async () => {
    const result = await runZoo(['ping', '--mode', 'local'], {
      cwd: projectDir,
      env: isolatedAcceptanceEnv({ HOME: isolatedHome }),
      unsetEnv: ['ZOO_SKILLS_GIT_DIR', 'ZOO_MODE'],
    })
    expect(result.code).not.toBe(0)
    expect(result.combined).toMatch(/ZOO_SKILLS_GIT_DIR|skillsGitDir|required/i)
  })
})
