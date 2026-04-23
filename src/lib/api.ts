export interface AgentInfo {
  id: string
  name: string
  url: string
  addedAt: string
}

export interface MountInfo {
  device: string
  mountpoint: string
  totalGiB: number
  usedGiB: number
  freeGiB: number
  percentage: number
  fs: string
}

export interface SystemMetrics {
  hostname: string
  uptime: string
  cpu: { current: number }
  memory: { usedGiB: number; totalGiB: number; percentage: number }
  disk: { usedGiB: number; totalGiB: number; percentage: number; fs: string }
  diskIO: { readMbps: number; writeMbps: number }
  mounts: MountInfo[]
  network: { rxMbps: number; txMbps: number }
}

export interface HistoryData {
  cpu: number[]
  memory: number[]
  networkRx: number[]
  networkTx: number[]
  diskRead: number[]
  diskWrite: number[]
  timestamps: number[]
}

export interface Container {
  id: string
  name: string
  image: string
  status: 'running' | 'exited' | 'paused' | 'restarting' | 'dead'
  cpuPercent: number
  memUsedMiB: number
  memLimitMiB: number
  uptime: string
}

export interface DockerData {
  containers: Container[]
  total: number
  running: number
  error?: string
}

export interface LogEntry {
  ts?: string
  timestamp: string
  level: 'OK' | 'INFO' | 'WARN' | 'ERR'
  message: string
}

export interface TailscaleDevice {
  id: string
  name: string
  hostname: string
  ip: string | null
  addresses: string[]
  online: boolean
  updateAvailable: boolean
  lastSeen: string | null
  os: string | null
  clientVersion: string | null
}

export interface TailscaleStatus {
  configured: boolean
  tailnet: string | null
  devices: TailscaleDevice[]
  message?: string
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return res.json() as Promise<T>
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return res.json() as Promise<T>
}

async function put<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return res.json() as Promise<T>
}

async function del<T>(path: string): Promise<T> {
  const res = await fetch(path, { method: 'DELETE' })
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return res.json() as Promise<T>
}

// api routes and related types
export const api = {
  agents: {
    list:   ()                                          => get<AgentInfo[]>('/api/agents/'),
    add:    (name: string, url: string, secret: string) => post<AgentInfo>('/api/agents/', { name, url, secret }),
    rename: (id: string, name: string)                  => put<AgentInfo>(`/api/agents/${id}`, { name }),
    remove: (id: string)                                => del<{ ok: boolean }>(`/api/agents/${id}`),
    ping:   (url: string, secret: string)               => post<{ ok: boolean; error?: string }>('/api/agents/ping', { url, secret }),
  },

  agent: (id: string) => ({
    metrics: ()          => get<SystemMetrics>(`/api/agents/${id}/metrics`),
    history: ()          => get<HistoryData>(`/api/agents/${id}/metrics/history`),
    docker:  ()          => get<DockerData>(`/api/agents/${id}/docker`),
    logs:    (n = 80)    => get<{ logs: LogEntry[]; error?: string }>(`/api/agents/${id}/logs?n=${n}`),
    health:  ()          => get<{ status: string }>(`/api/agents/${id}/health`),
  }),

  tailscale: {
    status: () => get<TailscaleStatus>('/api/tailscale'),
  },
}
