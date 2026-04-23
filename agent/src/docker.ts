// Docker Engine API via Unix socket — no SDK needed

const SOCKET = process.env.DOCKER_SOCKET ?? '/var/run/docker.sock'

async function dockerFetch(path: string): Promise<any> {
  const res = await fetch(`http://localhost${path}`, {
    // Bun supports unix socket via this undocumented option
    // @ts-ignore
    unix: SOCKET,
  })
  if (!res.ok) throw new Error(`Docker API ${path} → ${res.status}`)
  return res.json()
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

export async function listContainers(): Promise<{ containers: Container[]; total: number; running: number }> {
  const raw: any[] = await dockerFetch('/containers/json?all=true')

  const containers = await Promise.all(
    raw.map(async (c): Promise<Container> => {
      const name = (c.Names?.[0] ?? '').replace(/^\//, '')
      const state: string = c.State ?? 'unknown'
      const status = (['running', 'exited', 'paused', 'restarting', 'dead'].includes(state)
        ? state
        : 'exited') as Container['status']

      let cpuPercent = 0
      let memUsedMiB = 0
      let memLimitMiB = 0

      if (state === 'running') {
        try {
          const stats = await dockerFetch(`/containers/${c.Id}/stats?stream=false`)
          const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage
          const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage
          const numCpus = stats.cpu_stats.online_cpus ?? stats.cpu_stats.cpu_usage.percpu_usage?.length ?? 1
          cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * numCpus * 100 : 0
          memUsedMiB = (stats.memory_stats.usage ?? 0) / (1024 * 1024)
          memLimitMiB = (stats.memory_stats.limit ?? 0) / (1024 * 1024)
        } catch {}
      }

      const uptime = c.Status ?? ''

      return { id: c.Id.slice(0, 12), name, image: c.Image, status, cpuPercent, memUsedMiB, memLimitMiB, uptime }
    })
  )

  const running = containers.filter(c => c.status === 'running').length
  return { containers, total: containers.length, running }
}
