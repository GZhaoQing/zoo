import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type {
  DownloadSkillsRequest,
  ProposeSubmissionRequest,
  ProjectContextInitRequest,
  ReviewActionRequest,
  SyncSkillsRequest,
} from '@zoo-v5/contracts'
import {
  downloadSkills,
  getPing,
  getSkill,
  initProjectContext,
  listSkills,
  listSubmissions,
  proposeSubmission,
  reviewAction,
  syncSkills,
} from '../store.js'

export const api = new Hono()

api.use('/*', cors())

api.get('/ping', (c) => c.json(getPing()))
api.get('/health', (c) => c.json(getPing()))

api.get('/skills', (c) => c.json({ skills: listSkills() }))

api.get('/skills/:slug', (c) => {
  const skill = getSkill(c.req.param('slug'))
  if (!skill) {
    return c.json({ error: 'Skill not found' }, 404)
  }
  return c.json({ skill })
})

api.post('/projects/context-init', async (c) => {
  const body = (await c.req.json()) as ProjectContextInitRequest
  return c.json(initProjectContext(body))
})

api.post('/skills/download', async (c) => {
  const body = (await c.req.json()) as DownloadSkillsRequest
  return c.json(downloadSkills(body))
})

api.post('/skills/sync', async (c) => {
  const body = (await c.req.json()) as SyncSkillsRequest
  return c.json(syncSkills(body))
})

api.post('/submissions/propose', async (c) => {
  const body = (await c.req.json()) as ProposeSubmissionRequest
  return c.json(proposeSubmission(body))
})

api.get('/submissions', (c) => c.json({ submissions: listSubmissions() }))

api.post('/submissions/review', async (c) => {
  const body = (await c.req.json()) as ReviewActionRequest
  try {
    return c.json(reviewAction(body))
  } catch {
    return c.json({ error: 'Submission not found' }, 404)
  }
})
