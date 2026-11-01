import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { runGitGlobal } from '../lib/workspace.js'

export async function createTempDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix))
}

/** Minimal skills Git repo with one skill slug `entry-skill`. */
export async function initSampleSkillsRepo(repoDir: string): Promise<void> {
  await fs.mkdir(path.join(repoDir, 'skills', 'entry-skill'), { recursive: true })
  await fs.writeFile(
    path.join(repoDir, 'skills', 'entry-skill', 'SKILL.md'),
    '# Entry Skill\n\nSample skill body.\n',
  )
  await runGitGlobal(['init', '-b', 'main', repoDir])
  await runGitGlobal(['-C', repoDir, 'add', '.'])
  await runGitGlobal(['-C', repoDir, 'commit', '-m', 'init sample skill'])
}

export async function initBareRemote(bareDir: string, sourceRepo: string): Promise<void> {
  await runGitGlobal(['init', '--bare', '-b', 'main', bareDir])
  await runGitGlobal(['-C', sourceRepo, 'remote', 'add', 'origin', path.resolve(bareDir)])
  await runGitGlobal(['-C', sourceRepo, 'push', '-u', 'origin', 'main'])
}
