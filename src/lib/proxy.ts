import { getAgent } from './agents'


// shared proxy logic for fetching from agents with auth and error handling
export async function agentFetch<T>(agentId: string, path: string, timeoutMs = 8000): Promise<T> {
  const agent = await getAgent(agentId)
  if (!agent) throw new Error(`Agent ${agentId} not found`)

  const url = `${agent.url.replace(/\/$/, '')}${path}`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${agent.secret}` },
    signal: AbortSignal.timeout(timeoutMs),
  })

  if (res.status === 401) throw new Error('Agent rejected auth — check secret')
  if (!res.ok) throw new Error(`Agent ${path} → ${res.status}`)
  return res.json() as Promise<T>
}

export async function agentHealth(agentId: string): Promise<'ok' | 'unreachable'> {
  try {
    await agentFetch(agentId, '/health', 3000)
    return 'ok'
  } catch {
    return 'unreachable'
  }
}
