import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const helpersDir = path.dirname(fileURLToPath(import.meta.url))
export const cliPackageRoot = path.resolve(helpersDir, '../..')
const workspaceRoot = path.resolve(cliPackageRoot, '../..')

function resolveTsxCli(): string[] {
  const cliMjs = path.join(cliPackageRoot, 'node_modules/tsx/dist/cli.mjs')
  if (fs.existsSync(cliMjs)) {
    return [process.execPath, cliMjs]
  }
  const hoisted = path.join(workspaceRoot, 'node_modules/tsx/dist/cli.mjs')
  if (fs.existsSync(hoisted)) {
    return [process.execPath, hoisted]
  }
  throw new Error('tsx is not installed; run pnpm install from the monorepo root.')
}

export interface ZooRunResult {
  code: number | null
  stdout: string
  stderr: string
  combined: string
}

/** Spawn the real zoo CLI entry (tsx → src/index.ts). */
export async function runZoo(
  args: string[],
  options: {
    cwd?: string
    env?: NodeJS.ProcessEnv
    unsetEnv?: string[]
    timeoutMs?: number
  } = {},
): Promise<ZooRunResult> {
  const [node, tsxCli] = resolveTsxCli()
  const entry = path.join(cliPackageRoot, 'src/index.ts')
  const cwd = options.cwd ?? cliPackageRoot
  const env: NodeJS.ProcessEnv = { ...process.env, ...options.env }
  for (const key of options.unsetEnv ?? []) {
    delete env[key]
  }
  const timeoutMs = options.timeoutMs ?? 30_000

  return new Promise((resolve, reject) => {
    const child = spawn(node, [tsxCli, entry, ...args], {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (c: Buffer) => {
      stdout += c.toString()
    })
    child.stderr.on('data', (c: Buffer) => {
      stderr += c.toString()
    })
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`zoo ${args.join(' ')} timed out after ${timeoutMs}ms`))
    }, timeoutMs)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({
        code,
        stdout,
        stderr,
        combined: stdout + stderr,
      })
    })
  })
}

export function workspaceRootPath(): string {
  return workspaceRoot
}

/** Reduce accidental pickup of user ~/.zoo/config.json (still walks up from cwd). */
export function isolatedAcceptanceEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return { ...extra }
}
