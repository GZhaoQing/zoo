#!/usr/bin/env node
import { defineCommand, runMain } from 'citty'
import { pingCommand } from './commands/ping.js'
import { prCommand } from './commands/pr.js'
import { skillsCommand } from './commands/skills.js'
import { syncCommand } from './commands/sync.js'

const main = defineCommand({
  meta: {
    name: 'zoo',
    description:
      'zoo-v5 CLI — skill library download, sync, and Git-backed PR proposals.',
  },
  subCommands: {
    ping: pingCommand,
    skills: skillsCommand,
    pr: prCommand,
    sync: syncCommand,
  },
})

runMain(main)
