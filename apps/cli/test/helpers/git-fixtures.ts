import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { runGitGlobal } from '../../src/lib/workspace.js'

export async function createTempDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix))
}

const ENTRY_SKILL_MD = '# Entry Skill\n\nSample skill body.\n'

/** Categorized skills repo: `skills/workflow/entry-skill/SKILL.md`, no index file. */
export async function initSampleSkillsRepo(repoDir: string): Promise<void> {
  const skillDir = path.join(repoDir, 'skills', 'workflow', 'entry-skill')
  await fs.mkdir(skillDir, { recursive: true })
  await fs.writeFile(path.join(skillDir, 'SKILL.md'), ENTRY_SKILL_MD)
  await runGitGlobal(['init', '-b', 'main', repoDir])
  await runGitGlobal(['-C', repoDir, 'add', '.'])
  await runGitGlobal(['-C', repoDir, 'commit', '-m', 'init sample skill'])
}

/** Flat skills repo: `skills/entry-skill/SKILL.md`. */
export async function initFlatSkillsRepo(repoDir: string): Promise<void> {
  await fs.mkdir(path.join(repoDir, 'skills', 'entry-skill'), { recursive: true })
  await fs.writeFile(path.join(repoDir, 'skills', 'entry-skill', 'SKILL.md'), ENTRY_SKILL_MD)
  await runGitGlobal(['init', '-b', 'main', repoDir])
  await runGitGlobal(['-C', repoDir, 'add', '.'])
  await runGitGlobal(['-C', repoDir, 'commit', '-m', 'init flat skill'])
}

export async function initBareRemote(bareDir: string, sourceRepo: string): Promise<void> {
  await runGitGlobal(['init', '--bare', '-b', 'main', bareDir])
  await runGitGlobal(['-C', sourceRepo, 'remote', 'add', 'origin', path.resolve(bareDir)])
  await runGitGlobal(['-C', sourceRepo, 'push', '-u', 'origin', 'main'])
}

/** Feature branch with a commit under skills/workflow/entry-skill/ for pr propose flows. */
export async function addTuneBranch(repoDir: string, branch = 'tune/entry'): Promise<void> {
  await runGitGlobal(['-C', repoDir, 'checkout', '-b', branch])
  await fs.appendFile(
    path.join(repoDir, 'skills', 'workflow', 'entry-skill', 'SKILL.md'),
    '\nAcceptance tune line.\n',
  )
  await runGitGlobal(['-C', repoDir, 'add', '.'])
  await runGitGlobal(['-C', repoDir, 'commit', '-m', 'acceptance tune'])
}

export async function writeZooConfig(
  projectDir: string,
  config: Record<string, unknown>,
): Promise<void> {
  await fs.mkdir(path.join(projectDir, '.zoo'), { recursive: true })
  await fs.writeFile(
    path.join(projectDir, '.zoo', 'config.json'),
    `${JSON.stringify(config, null, 2)}\n`,
  )
}
