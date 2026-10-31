import type { ProposeSubmissionResponse } from '@zoo-v5/contracts'
import { defineCommand } from 'citty'
import consola from 'consola'
import { apiFetch } from '../client.js'

export const prProposeCommand = defineCommand({
  meta: {
    name: 'propose',
    description:
      'Propose local skill changes as a Git-backed PR/MR before submit (skill tuning flow).',
  },
  args: {
    skill: {
      type: 'string',
      description: 'Skill slug being modified.',
      required: true,
    },
    branch: {
      type: 'string',
      description: 'Feature branch with your commits.',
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
    consola.log('Submission:', data.submission.id, data.submission.status)
  },
})

export const prCommand = defineCommand({
  meta: {
    name: 'pr',
    description: 'PR/MR-style review proposals for skill changes (Git history).',
  },
  subCommands: {
    propose: prProposeCommand,
  },
})
