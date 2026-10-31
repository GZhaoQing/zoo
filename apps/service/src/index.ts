import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { api } from './routes/api.js'

const app = new Hono()
app.route('/api', api)

const port = Number(process.env.PORT ?? 43124)

serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(`@zoo-v5/service listening on http://localhost:${info.port}`)
  },
)
