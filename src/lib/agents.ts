import { db } from './db'

export interface Agent {
  id: string
  name: string
  url: string
  secret: string
  addedAt: string
}

// db operations for agents
export async function listAgents(): Promise<Agent[]> {
  const agents = db.query('SELECT * FROM agent').all() as Agent[]
  return agents.map(({ secret: _, ...rest }) => rest as any)
}

export async function getAgent(id: string): Promise<Agent | undefined> {
  return db.query('SELECT * FROM agent WHERE id = $id').get({ $id: id }) as Agent | undefined
}

export async function addAgent(data: Omit<Agent, 'id' | 'addedAt'>): Promise<Agent> {
  const agent: Agent = {
    id: crypto.randomUUID(),
    addedAt: new Date().toISOString(),
    ...data,
  }
  db.prepare('INSERT INTO agent (id, name, url, secret, addedAt) VALUES (?, ?, ?, ?, ?)').run(
    agent.id, agent.name, agent.url, agent.secret, agent.addedAt
  )
  return agent
}

export async function removeAgent(id: string): Promise<boolean> {
  const info = db.prepare('DELETE FROM agent WHERE id = ?').run(id)
  return info.changes > 0
}

export async function updateAgentName(id: string, name: string): Promise<Agent | undefined> {
  const info = db.prepare('UPDATE agent SET name = ? WHERE id = ?').run(name, id)
  if (info.changes === 0) return undefined
  return db.query('SELECT * FROM agent WHERE id = $id').get({ $id: id }) as Agent | undefined
}
