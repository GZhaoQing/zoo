/** Shared `--dir` flag for download, sync, and pr propose (local skills workspace). */
export const skillsWorkspaceDirArg = {
  type: 'string' as const,
  description:
    'Local skills workspace directory (relative or absolute). Skill folders live directly under this path; manifest at <dir>/.zoo/manifest.json. Default: ZOO_SKILLS_LOCAL_DIR or ./skills.',
}
