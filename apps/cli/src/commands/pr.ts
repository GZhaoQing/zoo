import type { ProposeSubmissionResponse } from '@zoo-v5/contracts'
import { defineCommand } from 'citty'
import consola from 'consola'
import { apiFetch } from '../client.js'
import { skillRepoPath } from '../config.js'
import { assertProposePreconditionsWithLog } from '../lib/workspace.js'

export const prProposeCommand = defineCommand({
  meta: {
    name: 'propose',
    description:
      'Propose skill changes: branch must exist in ZOO_SKILLS_GIT_DIR with commits under skills/<slug>/.',
  },
  args: {
    skill: {
      type: 'string',
      description: 'Skill slug being modified.',
      required: true,
    },
    branch: {
      type: 'string',
      description: 'Feature branch with your commits (must exist in ZOO_SKILLS_GIT_DIR).',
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
  },
  run: async ({ args }) => {
    try {
      consola.info(
        `Prep: edit ${skillRepoPath(args.skill)}/ in ZOO_SKILLS_GIT_DIR, commit on branch "${args.branch}", then propose.`,
      )
      await assertProposePreconditionsWithLog(
        args.skill,
        args.branch,
        args.base,
        (msg) => consola.info(msg),
      )

      const data = await apiFetch<ProposeSubmissionResponse>('/submissions/propose', {
        method: 'POST',
        body: JSON.stringify({
          skillName: args.skill,
          branch: args.branch,
          baseBranch: args.base,
          title: args.title,
        }),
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
    description: 'PR/MR-style review proposals for skill changes (local Git branches).',
  },
  subCommands: {
    propose: prProposeCommand,
  },
})
