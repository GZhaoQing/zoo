import { defineCommand } from 'citty'
import consola from 'consola'
import { requireSkillsGitDir } from '../config/runtime-config.js'
import { resolveBackend } from '../backend/resolve.js'
import { backendCliArgs } from '../lib/cli-args.js'
import { skillRepoPathForPrefix, resolveLocalSkillsRoot } from '../lib/workspace-ops.js'
import { assertProposePreconditionsWithLog } from '../lib/workspace.js'

export const prProposeCommand = defineCommand({
  meta: {
    name: 'propose',
    description:
      'Propose skill changes: branch must exist in the skills Git repo with commits under the directory that contains that skill’s SKILL.md.',
  },
  args: {
    skill: {
      type: 'string',
      description: 'Skill slug being modified.',
      required: true,
    },
    branch: {
      type: 'string',
      description: 'Feature branch with your commits (must exist in the skills Git repo).',
      required: true,
    },
    title: {
      type: 'string',
      description: 'Proposal title.',
      required: true,
    },
    base: {
      type: 'string',
      description: 'Target base branch (default: main).',
      default: 'main',
    },
    ...backendCliArgs,
  },
  run: async ({ args }) => {
    try {
      const { ctx, backend } = await resolveBackend({ mode: args.mode })
      requireSkillsGitDir(ctx)
      const localRoot = resolveLocalSkillsRoot(ctx, args.dir)
      const catalog = await backend.listSkills()
      const skill = catalog.skills.find((item) => item.slug === args.skill)
      const skillPath = skill?.path ?? args.skill
      const repoPath = skillRepoPathForPrefix(skillPath, ctx.skillsPrefix)
      consola.info(
        `Mode ${backend.mode}: edit ${repoPath}/ in ${ctx.skillsGitDir}, commit on branch "${args.branch}", then propose.`,
      )
      consola.info(`Local skills workspace: ${localRoot}`)
      await assertProposePreconditionsWithLog(
        args.skill,
        args.branch,
        args.base,
        (msg) => consola.info(msg),
        localRoot,
        ctx.skillsGitDir,
        ctx.skillsPrefix,
        skillPath,
      )

      const data = await backend.proposeSubmission({
        skillName: args.skill,
        branch: args.branch,
        baseBranch: args.base,
        title: args.title,
      })

      consola.success(data.message)
      consola.log(
        'Submission:',
        data.submission.id,
        data.submission.status,
        `@ ${data.submission.headCommitSha}`,
      )
    } catch (e) {
      consola.error(e instanceof Error ? e.message : e)
      process.exitCode = 1
    }
  },
})

export const prCommand = defineCommand({
  meta: {
    name: 'pr',
    description: 'PR/MR-style review proposals for skill changes (Git branches).',
  },
  subCommands: {
    propose: prProposeCommand,
  },
})
