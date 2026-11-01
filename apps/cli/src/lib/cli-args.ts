/** Shared `--dir` flag for download, sync, and pr propose (local skills workspace). */
export const skillsWorkspaceDirArg = {
  type: 'string' as const,
  description:
    'Local skills workspace directory (relative or absolute). Skill folders live directly under this path; manifest at <dir>/.zoo/manifest.json. Default: ZOO_SKILLS_LOCAL_DIR or ./skills.',
}

/** Shared `--mode` flag (overrides ZOO_MODE and config file for this invocation). */
export const zooModeArg = {
  type: 'string' as const,
  description:
    'Runtime mode: cs (client-server, default), local (Git only), or hosted (remote Git). Precedence: --mode > ZOO_MODE > .zoo/config.json.',
}

export const backendCliArgs = {
  dir: skillsWorkspaceDirArg,
  mode: zooModeArg,
} as const
