import { writable, derived, get } from 'svelte/store'
import { api, type AgentInfo, type SystemMetrics, type HistoryData, type DockerData, type LogEntry, type TailscaleStatus } from './api'

export const agents = writable<AgentInfo[]>([])
export const activeAgentId = writable<string | null>(null)

export type ConnectionMode = 'idle' | 'connecting' | 'live' | 'polling' | 'retrying' | 'offline'
export const connection = writable<{
  mode: ConnectionMode
  transport: 'sse' | 'polling' | 'none'
  failures: number
  nextRetryMs: number
  lastError: string | null
}>({
  mode: 'idle',
  transport: 'none',
  failures: 0,
  nextRetryMs: 0,
  lastError: null,
})

export async function loadAgents() {
  try {
    const list = await api.agents.list()
    agents.set(list)
    const current = get(activeAgentId)
    if (!current && list.length > 0) activeAgentId.set(list[0].id)
  } catch {}
}

export async function addAgent(name: string, url: string, secret: string) {
  const agent = await api.agents.add(name, url, secret)
  agents.update(list => [...list, agent])
  if (get(activeAgentId) === null) activeAgentId.set(agent.id)
  return agent
}

export async function renameAgent(id: string, name: string) {
  const updated = await api.agents.rename(id, name)
  agents.update(list => list.map(a => (a.id === id ? updated : a)))
  return updated
}

export async function removeAgent(id: string) {
  await api.agents.remove(id)
  agents.update(list => list.filter(a => a.id !== id))
  if (get(activeAgentId) === id) {
    const remaining = get(agents)
    activeAgentId.set(remaining[0]?.id ?? null)
  }
}

function asyncStore<T>(initial: T) {
  const data = writable<T>(initial)
  const loading = writable(true)
  const error = writable<string | null>(null)

  const combined = derived([data, loading, error], ([$data, $loading, $error]) => ({
    data: $data,
    loading: $loading,
    error: $error,
  }))

  async function doFetch(fetcher: () => Promise<T>) {
    loading.set(true)
    error.set(null)
    try {
      data.set(await fetcher())
      return true
    } catch (e: any) {
      error.set(e.message ?? 'Unknown error')
      return false
    } finally {
      loading.set(false)
    }
  }

  function setFromPush(next: T) {
    data.set(next)
    error.set(null)
    loading.set(false)
  }

  return { subscribe: combined.subscribe, data, loading, error, fetch: doFetch, setFromPush }
}

export const system   = asyncStore<SystemMetrics | null>(null)
export const history  = asyncStore<HistoryData | null>(null)
export const docker   = asyncStore<DockerData | null>(null)
export const logs     = asyncStore<LogEntry[]>([])
export const tailscale = asyncStore<TailscaleStatus | null>(null)

let pollTimer: ReturnType<typeof setTimeout> | null = null
let streamRetryTimer: ReturnType<typeof setTimeout> | null = null
let stream: EventSource | null = null
let streamToken = 0
let refreshInFlight = false
let consecutiveFailures = 0
let baseIntervalMs = 15_000
let destroyed = false
let pollingStarted = false
let visibilityHandler: (() => void) | null = null

function clearPollTimer() {
  if (pollTimer != null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

function clearStreamRetryTimer() {
  if (streamRetryTimer != null) {
    clearTimeout(streamRetryTimer)
    streamRetryTimer = null
  }
}

function closeStream() {
  if (stream) {
    stream.onopen = null
    stream.onerror = null
    stream.close()
    stream = null
  }
}

function scheduleStreamReconnect(id: string, delayMs: number) {
  clearStreamRetryTimer()
  streamRetryTimer = setTimeout(() => {
    if (destroyed) return
    if (document.hidden) return
    const active = get(activeAgentId)
    if (!active || active !== id) return
    connectStream(id)
  }, Math.max(300, delayMs))
}

function jittered(ms: number) {
  return ms + Math.floor(Math.random() * 400)
}

function backoffMs(failures: number) {
  return Math.min(60_000, 2_000 * Math.pow(2, Math.min(5, failures)))
}

async function refreshAgent(id: string) {
  if (refreshInFlight) return 0
  refreshInFlight = true
  const a = api.agent(id)
  const results = await Promise.all([
    system.fetch(a.metrics),
    history.fetch(a.history),
    docker.fetch(a.docker),
    logs.fetch(async () => { const r = await a.logs(80); return r.logs }),
    tailscale.fetch(api.tailscale.status),
  ])
  refreshInFlight = false
  return results.filter(Boolean).length
}

function applySnapshot(payload: any) {
  if (payload?.metrics) system.setFromPush(payload.metrics as SystemMetrics)
  if (payload?.history) history.setFromPush(payload.history as HistoryData)
  if (payload?.docker) docker.setFromPush(payload.docker as DockerData)
  if (payload?.logs?.logs) logs.setFromPush(payload.logs.logs as LogEntry[])
  if (payload?.tailscale) tailscale.setFromPush(payload.tailscale as TailscaleStatus)
}

function schedulePolling(delayMs: number) {
  clearPollTimer()
  pollTimer = setTimeout(async () => {
    const id = get(activeAgentId)
    if (!id || destroyed) return

    const okCount = await refreshAgent(id)
    if (okCount === 0) {
      consecutiveFailures += 1
      const next = jittered(backoffMs(consecutiveFailures))
      connection.set({ mode: 'retrying', transport: 'polling', failures: consecutiveFailures, nextRetryMs: next, lastError: 'All requests failed' })
      schedulePolling(next)
      return
    }

    consecutiveFailures = 0
    connection.set({ mode: 'polling', transport: 'polling', failures: 0, nextRetryMs: baseIntervalMs, lastError: null })

    if (!document.hidden && !stream) {
      scheduleStreamReconnect(id, 250)
    }

    schedulePolling(baseIntervalMs)
  }, Math.max(100, delayMs))
}

function connectStream(id: string) {
  if (destroyed) return
  clearStreamRetryTimer()
  closeStream()
  connection.set({ mode: 'connecting', transport: 'sse', failures: consecutiveFailures, nextRetryMs: 0, lastError: null })

  const token = ++streamToken
  const es = new EventSource(`/api/agents/${id}/stream`)
  stream = es

  es.addEventListener('snapshot', (ev: MessageEvent) => {
    if (token !== streamToken || stream !== es) return
    try {
      const payload = JSON.parse(ev.data)
      applySnapshot(payload)
      consecutiveFailures = 0
      connection.set({ mode: 'live', transport: 'sse', failures: 0, nextRetryMs: baseIntervalMs, lastError: null })
      clearPollTimer()
    } catch {
      connection.set({ mode: 'retrying', transport: 'sse', failures: consecutiveFailures, nextRetryMs: baseIntervalMs, lastError: 'Invalid stream payload' })
    }
  })

  es.addEventListener('stream-error', (ev: MessageEvent) => {
    if (token !== streamToken || stream !== es) return
    try {
      const payload = JSON.parse(ev.data)
      const msg = payload?.error ?? 'Stream error'
      connection.set({ mode: 'retrying', transport: 'sse', failures: consecutiveFailures, nextRetryMs: baseIntervalMs, lastError: msg })
    } catch {}
  })

  es.onopen = () => {
    if (token !== streamToken || stream !== es) return
    connection.set({ mode: 'live', transport: 'sse', failures: 0, nextRetryMs: baseIntervalMs, lastError: null })
  }

  es.onerror = () => {
    if (token !== streamToken || stream !== es) return
    closeStream()
    consecutiveFailures += 1
    const next = jittered(backoffMs(consecutiveFailures))
    connection.set({ mode: 'retrying', transport: 'sse', failures: consecutiveFailures, nextRetryMs: next, lastError: 'SSE disconnected' })

    schedulePolling(next)
    scheduleStreamReconnect(id, next)
  }
}

export function startPolling(intervalMs = 15_000) {
  pollingStarted = true
  baseIntervalMs = intervalMs
  destroyed = false
  consecutiveFailures = 0
  refreshInFlight = false
  clearPollTimer()
  clearStreamRetryTimer()

  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler)
    visibilityHandler = null
  }

  const id = get(activeAgentId)
  if (!id) {
    connection.set({ mode: 'idle', transport: 'none', failures: 0, nextRetryMs: 0, lastError: null })
    return
  }

  void refreshAgent(id)
  connectStream(id)

  visibilityHandler = () => {
    if (document.hidden) {
      closeStream()
      connection.update(v => ({ ...v, mode: 'polling', transport: 'polling' }))
      schedulePolling(Math.max(baseIntervalMs, 30_000))
    } else {
      clearPollTimer()
      const active = get(activeAgentId)
      if (active) {
        void refreshAgent(active)
        connectStream(active)
      }
    }
  }

  document.addEventListener('visibilitychange', visibilityHandler)
}

export function stopPolling() {
  pollingStarted = false
  destroyed = true
  closeStream()
  clearPollTimer()
  clearStreamRetryTimer()
  consecutiveFailures = 0
  refreshInFlight = false
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler)
    visibilityHandler = null
  }
  connection.set({ mode: 'idle', transport: 'none', failures: 0, nextRetryMs: 0, lastError: null })
}

activeAgentId.subscribe(id => {
  if (!pollingStarted) return

  if (id) {
    system.data.set(null)
    history.data.set(null)
    docker.data.set(null)
    logs.data.set([])
    tailscale.data.set(null)
    void refreshAgent(id)
    if (!document.hidden) {
      connectStream(id)
    } else {
      schedulePolling(500)
    }
  } else {
    closeStream()
    clearPollTimer()
    clearStreamRetryTimer()
    connection.set({ mode: 'idle', transport: 'none', failures: 0, nextRetryMs: 0, lastError: null })
  }
})
