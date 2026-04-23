import { Elysia } from 'elysia'
import { readFile } from 'fs/promises'
import { listAgents, addAgent, removeAgent, updateAgentName } from './lib/agents'
import { agentFetch, agentHealth } from './lib/proxy'
import {
  listRules, addRule, updateRule, deleteRule,
  getHistory, getAllStates,
  evaluateAll, sendWebhook,
  type AlertRule,
} from './lib/alerts'
import { getServerSettings, patchServerSettings } from './lib/serverSettings'
import { sendTestEmail } from './lib/smtp'
import { auth } from './lib/auth'
import './lib/db'

const app = new Elysia()
const isDev = process.env.NODE_ENV !== 'production'

app.onRequest(async ({ request }) => {
  if (new URL(request.url).pathname.startsWith('/api/auth')) {
    return auth.handler(request)
  }
})

// health check endpoint for load balancers etc
app.get('/api/health', () => ({ status: 'ok', timestamp: new Date().toISOString() }))

app.onBeforeHandle(async ({ set, request }) => {
  const path = new URL(request.url).pathname
  if (!path.startsWith('/api/') || path.startsWith('/api/auth/') || path === '/api/health') return

  if (request.method !== 'GET') {
    const origin = request.headers.get('origin')
    const host = request.headers.get('host')
    if (origin && host) {
      try {
        if (new URL(origin).host !== host) {
          set.status = 403; return { error: 'CSRF Blocked' }
        }
      } catch {
        set.status = 403; return { error: 'Invalid Origin' }
      }
    }
  }

  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user) {
    set.status = 401
    return { error: 'Unauthorized' }
  }
})

app.group('/api/agents', app => app // agent management routes: list, add, rename, remove, ping

  .get('/', async () => listAgents())

  .post('/', async ({ body }) => {
    const { name, url, secret } = body as { name: string; url: string; secret: string }
    if (!name?.trim() || !url?.trim() || !secret?.trim()) {
      return new Response(JSON.stringify({ error: 'name, url and secret are required' }), { status: 400 })
    }
    const agent = await addAgent({ name: name.trim(), url: url.trim(), secret: secret.trim() })
    const { secret: _, ...safe } = agent
    return safe
  })

  .delete('/:id', async ({ params }) => {
    const ok = await removeAgent(params.id)
    if (!ok) return new Response(JSON.stringify({ error: 'not found' }), { status: 404 })
    return { ok: true }
  })

  .put('/:id', async ({ params, body }) => {
    const { name } = body as { name?: string }
    if (!name?.trim()) {
      return new Response(JSON.stringify({ error: 'name is required' }), { status: 400 })
    }

    const updated = await updateAgentName(params.id, name.trim())
    if (!updated) return new Response(JSON.stringify({ error: 'not found' }), { status: 404 })

    const { secret: _, ...safe } = updated
    return safe
  })

  .post('/ping', async ({ body }) => {
    const { url, secret } = body as { url: string; secret: string }
    try {
      const res = await fetch(`${url.replace(/\/$/, '')}/health`, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(5000),
      })
      if (res.status === 401) return { ok: false, error: 'Wrong secret' }
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
      const data: any = await res.json()
      return { ok: true, timestamp: data.timestamp }
    } catch (e: any) {
      return { ok: false, error: e.message ?? 'Unreachable' }
    }
  })
)

app.group('/api/agents/:id', app => app

  .get('/stream', async ({ params, request }) => {
    const enc = new TextEncoder()
    const agentId = params.id

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false

        const send = (event: string, payload: unknown) => {
          if (closed) return
          try {
            controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`))
          } catch {
            close()
          }
        }

        const sendSnapshot = async () => {
          try {
            const [metrics, history, dockerData, logs, tailscale] = await Promise.all([
              agentFetch(agentId, '/metrics'),
              agentFetch(agentId, '/metrics/history'),
              agentFetch(agentId, '/docker'),
              agentFetch(agentId, '/logs?n=80'),
              fetchTailscaleStatus().catch(() => null),
            ])

            send('snapshot', {
              ts: Date.now(),
              metrics,
              history,
              docker: dockerData,
              logs,
              tailscale,
            })
          } catch (e: any) {
            send('stream-error', { error: e.message ?? 'snapshot failed' })
          }
        }

        const snapTimer = setInterval(sendSnapshot, 8_000)
        const pingTimer = setInterval(() => send('ping', { ts: Date.now() }), 8_000)

        sendSnapshot().catch(() => {})

        const close = () => {
          if (closed) return
          closed = true
          clearInterval(snapTimer)
          clearInterval(pingTimer)
          try { controller.close() } catch {}
        }

        request.signal.addEventListener('abort', close)
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    })
  })

  .get('/health', async ({ params }) => {
    const status = await agentHealth(params.id)
    return { status }
  })

  .get('/metrics', async ({ params }) => {
    try {
      return await agentFetch(params.id, '/metrics')
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 502 })
    }
  })

  .get('/metrics/history', async ({ params }) => {
    try {
      return await agentFetch(params.id, '/metrics/history')
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 502 })
    }
  })

  .get('/docker', async ({ params }) => {
    try {
      return await agentFetch(params.id, '/docker')
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 502 })
    }
  })

  .get('/logs', async ({ params, query }) => {
    try {
      const n = (query as any).n ?? '80'
      return await agentFetch(params.id, `/logs?n=${n}`)
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 502 })
    }
  })

  .get('/processes', async ({ params, query }) => {
    try {
      const n = (query as any).n ?? '30'
      return await agentFetch(params.id, `/processes?n=${n}`)
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 502 })
    }
  })
)

const BACKCLONE_URL = process.env.BACKCLONE_URL?.trim()
if (!BACKCLONE_URL) {
  throw new Error('BACKCLONE_URL is required')
}

app.group('/api/backups', app => app

  .get('/jobs', async () => {
    const res = await fetch(`${BACKCLONE_URL}/api/jobs`)
    if (!res.ok) return new Response(JSON.stringify({ error: `backclone ${res.status}` }), { status: 502 })
    return Response.json(await res.json())
  })

  .post('/jobs', async ({ request }) => {
    const body = await request.json()
    const res = await fetch(`${BACKCLONE_URL}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return new Response(await res.text(), { status: res.status, headers: { 'Content-Type': 'application/json' } })
  })

  .post('/jobs/:id/trigger', async ({ params }) => {
    const res = await fetch(`${BACKCLONE_URL}/api/jobs/${params.id}/trigger`, { method: 'POST' })
    return new Response(null, { status: res.status })
  })

  .put('/jobs/:id', async ({ params, request }) => {
    const body = await request.json()
    const res = await fetch(`${BACKCLONE_URL}/api/jobs/${params.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return new Response(await res.text(), { status: res.status, headers: { 'Content-Type': 'application/json' } })
  })

  .delete('/jobs/:id', async ({ params }) => {
    const res = await fetch(`${BACKCLONE_URL}/api/jobs/${params.id}`, { method: 'DELETE' })
    return new Response(null, { status: res.status })
  })
)

app.group('/api/alerts', app => app

  .get('/rules', async () => {
    const rules = await listRules()
    const states = getAllStates()
    return rules.map(r => ({ ...r, state: states[r.id] ?? { status: 'ok', breachCount: 0, firedAt: null, lastValue: 0, agentName: '' } }))
  })

  .post('/rules', async ({ body }) => {
    const b = body as Omit<AlertRule, 'id' | 'createdAt'>
    if (!b.name?.trim()) return new Response(JSON.stringify({ error: 'name required' }), { status: 400 })
    return addRule(b)
  })

  .put('/rules/:id', async ({ params, body }) => {
    const updated = await updateRule(params.id, body as Partial<AlertRule>)
    if (!updated) return new Response(JSON.stringify({ error: 'not found' }), { status: 404 })
    return updated
  })

  .delete('/rules/:id', async ({ params }) => {
    const ok = await deleteRule(params.id)
    if (!ok) return new Response(JSON.stringify({ error: 'not found' }), { status: 404 })
    return { ok: true }
  })

  .get('/history', async () => getHistory())

  .post('/rules/:id/test', async ({ params }) => {
    const rules = await listRules()
    const rule = rules.find(r => r.id === params.id)
    if (!rule) return new Response(JSON.stringify({ error: 'not found' }), { status: 404 })
    const testEvent = {
      id: crypto.randomUUID(), ruleId: rule.id, ruleName: rule.name,
      type: 'fired' as const, metric: rule.metric,
      value: rule.threshold + (rule.operator === 'gt' ? 1 : -1),
      threshold: rule.threshold, agentName: 'test', timestamp: new Date().toISOString(),
    }
    try {
      await sendWebhook(rule.webhookUrl, rule, testEvent)
      return { ok: true }
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 502 })
    }
  })
)

setInterval(() => evaluateAll().catch(console.error), 60_000)
evaluateAll().catch(console.error)

app.get('/api/settings', async () => getServerSettings())

app.put('/api/settings', async ({ body }) => {
  return patchServerSettings(body as any)
})

app.post('/api/settings/smtp/test', async () => {
  try {
    await sendTestEmail()
    return { ok: true }
  } catch (e: any) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), { status: 502 })
  }
})


// tailscale status fetching with support for preferred device
async function fetchTailscaleStatus() {
  const apiKey = process.env.TAILSCALE_API_KEY?.trim()
  if (!apiKey) {
    return {
      configured: false,
      tailnet: null,
      devices: [],
      message: 'TAILSCALE_API_KEY is not configured',
    }
  }

  const tailnet = (process.env.TAILSCALE_TAILNET?.trim() || '-')
  const preferredDevice = process.env.TAILSCALE_DEVICE_NAME?.trim().toLowerCase()
  const authHeader = `Basic ${btoa(`${apiKey}:`)}`

  try {
    const res = await fetch(`https://api.tailscale.com/api/v2/tailnet/${encodeURIComponent(tailnet)}/devices`, {
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(8000),
    })

    if (!res.ok) {
      return new Response(JSON.stringify({ error: `Tailscale HTTP ${res.status}` }), { status: 502 })
    }

    const payload = await res.json() as { devices?: Array<any> }
    const devices = Array.isArray(payload?.devices) ? payload.devices : []
    if (devices.length === 0) {
      return {
        configured: true,
        tailnet,
        devices: [],
        message: 'No devices found for this tailnet',
      }
    }

    const normalize = (v: unknown) => String(v ?? '').toLowerCase()
    const filtered = preferredDevice
      ? devices.filter(d => [normalize(d?.name), normalize(d?.hostname)].includes(preferredDevice))
      : devices

    const isLikelyOnline = (device: any): boolean => {
      if (typeof device?.online === 'boolean') return device.online

      const state = String(device?.state ?? device?.status ?? device?.machineStatus ?? '').toLowerCase()
      if (state.includes('online') || state.includes('connected') || state.includes('active')) return true
      if (state.includes('offline') || state.includes('disconnected') || state.includes('stopped')) return false

      const lastSeen = device?.lastSeen
      if (typeof lastSeen === 'string') {
        const seenAt = new Date(lastSeen).getTime()
        if (!Number.isNaN(seenAt)) {
          return Date.now() - seenAt <= 5 * 60 * 1000
        }
      }

      return false // default to offline if we can't determine
    }

    const mapped = filtered.map((device: any) => {
      const addresses: string[] = Array.isArray(device?.addresses)
        ? device.addresses.filter((x: unknown): x is string => typeof x === 'string')
        : []
      const ip = addresses.find((addr) => addr.startsWith('100.')) ?? addresses[0] ?? null

      return {
        id: String(device?.id ?? crypto.randomUUID()),
        name: String(device?.name ?? device?.hostname ?? 'unknown'),
        hostname: String(device?.hostname ?? device?.name ?? 'unknown'),
        ip,
        addresses,
        online: isLikelyOnline(device),
        updateAvailable: Boolean(device?.updateAvailable),
        lastSeen: (device?.lastSeen ?? null) as string | null,
        os: (device?.os ?? null) as string | null,
        clientVersion: (device?.clientVersion ?? null) as string | null,
      }
    }).sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1
      return a.name.localeCompare(b.name)
    })

    return {
      configured: true,
      tailnet,
      devices: mapped,
      message: mapped.length === 0 ? 'No devices matched TAILSCALE_DEVICE_NAME' : undefined,
    }
  } catch (e: any) {
    return { configured: false, tailnet: null, devices: [], message: e.message ?? 'Failed to contact Tailscale' }
  }
}

app.get('/api/tailscale', fetchTailscaleStatus)

app.get('/api/gatus', async () => {
  const { gatusUrl } = await getServerSettings()
  if (!gatusUrl?.trim()) return { enabled: false }

  try {
    const res = await fetch(`${gatusUrl.replace(/\/$/, '')}/api/v1/endpoints/statuses`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return new Response(JSON.stringify({ error: `Gatus HTTP ${res.status}` }), { status: 502 })
    const data: any[] = await res.json()

    const services = data.map(d => ({
      name: d.name,
      group: d.group,
      results: (d.results || []).map((r: any) => ({
        success: r.success,
        duration: r.duration,
        status: r.status,
        timestamp: r.timestamp,
        errors: r.errors || [],
      }))
    }))

    return { enabled: true, services }
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? 'Unreachable' }), { status: 502 })
  }
})

app.get('/*', async ({ params }) => {
  if (!isDev) {
    const asset = params['*']
    if (asset && !asset.includes('..')) {
      const f = Bun.file(`dist/public/${asset}`)
      if (await f.exists()) return new Response(f)
    }
  }
  const filePath = isDev ? 'index.html' : 'dist/public/index.html'
  try {
    return new Response(await readFile(filePath), { headers: { 'Content-Type': 'text/html' } })
  } catch {
    return new Response('Not found', { status: 404 })
  }
})

const PORT = parseInt(process.env.PORT ?? '3000', 10)
app.listen({ port: PORT, idleTimeout: 0 })
console.log(`Dashbore dashboard on :${PORT}`)
