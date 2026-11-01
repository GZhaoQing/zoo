import { spawn, type ChildProcess } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'

import { workspaceRootPath } from './cli-runner.js'

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') {
        server.close()
        reject(new Error('Could not allocate port'))
        return
      }
      const port = addr.port
      server.close((err) => (err ? reject(err) : resolve(port)))
    })
    server.on('error', reject)
  })
}

async function waitForPing(baseUrl: string, attempts = 40, delayMs = 250): Promise<void> {
  const url = `${baseUrl}/ping`
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, delayMs))
  }
  throw new Error(`Service did not respond at ${url}`)
}

export interface TestServiceHandle {
  baseUrl: string
  port: number
  stop: () => Promise<void>
}

/** Start FastAPI uvicorn against a temp skills Git dir (monorepo apps/service). */
export async function startTestService(skillsGitDir: string): Promise<TestServiceHandle> {
  const port = await freePort()
  const serviceDir = path.join(workspaceRootPath(), 'apps/service')
  const baseUrl = `http://127.0.0.1:${port}/api`
  const env = {
    ...process.env,
    ZOO_SKILLS_GIT_DIR: skillsGitDir,
  }

  let proc: ChildProcess | undefined
  await new Promise<void>((resolve, reject) => {
    proc = spawn(
      'python3',
      ['-m', 'uvicorn', 'zoo_service.main:app', '--host', '127.0.0.1', '--port', String(port)],
      {
        cwd: serviceDir,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    proc.on('error', reject)
    proc.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      if (text.includes('Application startup complete') || text.includes('Uvicorn running')) {
        resolve()
      }
    })
    proc.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      if (text.includes('Application startup complete') || text.includes('Uvicorn running')) {
        resolve()
      }
    })
    setTimeout(() => resolve(), 800)
  })

  await waitForPing(baseUrl)

  return {
    baseUrl,
    port,
    stop: async () => {
      if (!proc || proc.killed) return
      proc.kill('SIGTERM')
      await new Promise<void>((resolve) => {
        if (!proc) return resolve()
        proc.on('close', () => resolve())
        setTimeout(() => {
          proc?.kill('SIGKILL')
          resolve()
        }, 3000)
      })
    },
  }
}

export async function isServiceStackAvailable(): Promise<boolean> {
  try {
    const { spawnSync } = await import('node:child_process')
    const py = spawnSync('python3', ['-c', 'import uvicorn, zoo_service'], {
      cwd: path.join(workspaceRootPath(), 'apps/service'),
      encoding: 'utf8',
    })
    return py.status === 0
  } catch {
    return false
  }
}
