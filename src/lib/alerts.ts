import { listAgents } from './agents'
import { agentFetch, agentHealth } from './proxy'
import { sendAlertEmail } from './smtp'
import { db } from './db'

const HISTORY_MAX = 150

export type AlertMetric = 'cpu' | 'memory' | 'disk' | 'net_rx' | 'net_tx' | 'agent_down'
export type AlertOperator = 'gt' | 'lt'
export type AlertStatus = 'ok' | 'pending' | 'firing'

export interface AlertRule {
  id: string
  name: string
  metric: AlertMetric
  operator: AlertOperator
  threshold: number
  forSamples: number   // consecutive breaching evals before firing
  webhookUrl: string
  enabled: boolean
  createdAt: string
}

export interface AlertEvent {
  id: string
  ruleId: string
  ruleName: string
  type: 'fired' | 'resolved'
  metric: AlertMetric
  value: number
  threshold: number
  agentName: string
  timestamp: string
}

export interface AlertStateEntry {
  status: AlertStatus
  breachCount: number
  firedAt: string | null
  lastValue: number
  agentName: string
}

const state = new Map<string, AlertStateEntry>()

export function getAllStates(): Record<string, AlertStateEntry> {
  return Object.fromEntries(state)
}

export async function listRules(): Promise<AlertRule[]> {
  const rules = db.query('SELECT * FROM alert_rule').all() as any[]
  return rules.map(r => ({ ...r, enabled: r.enabled === 1 }))
}

export async function getHistory(): Promise<AlertEvent[]> {
  return db.query('SELECT * FROM alert_event ORDER BY timestamp DESC').all() as AlertEvent[]
}

// returns the created rule
export async function addRule(rule: Omit<AlertRule, 'id' | 'createdAt'>): Promise<AlertRule> {
  const r: AlertRule = { ...rule, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
  db.prepare('INSERT INTO alert_rule (id, name, metric, operator, threshold, forSamples, webhookUrl, enabled, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    r.id, r.name, r.metric, r.operator, r.threshold, r.forSamples, r.webhookUrl, r.enabled ? 1 : 0, r.createdAt
  )
  return r
}

export async function updateRule(id: string, patch: Partial<Omit<AlertRule, 'id' | 'createdAt'>>): Promise<AlertRule | null> {
  const rules = await listRules()
  const current = rules.find(r => r.id === id)
  if (!current) return null
  const updated = { ...current, ...patch }
  db.prepare('UPDATE alert_rule SET name = ?, metric = ?, operator = ?, threshold = ?, forSamples = ?, webhookUrl = ?, enabled = ? WHERE id = ?').run(
    updated.name, updated.metric, updated.operator, updated.threshold, updated.forSamples, updated.webhookUrl, updated.enabled ? 1 : 0, id
  )
  return updated
}

export async function deleteRule(id: string): Promise<boolean> {
  const info = db.prepare('DELETE FROM alert_rule WHERE id = ?').run(id)
  if (info.changes > 0) {
    state.delete(id) // also clear in memory state to avoid memory leak from deleted rules
    return true
  }
  return false
}

export async function evaluateAll() {
  const rules = await listRules()
  const enabledRules = rules.filter(r => r.enabled)
  if (!enabledRules.length) return

  const agents = await listAgents().catch(() => [])
  if (!agents.length) return

  let dirty = false

  for (const agent of agents) {
    let metrics: any = null
    let up = true

    try {
      up = (await agentHealth(agent.id)) === 'ok'
    } catch { up = false }

    if (up) {
      try { metrics = await agentFetch(agent.id, '/metrics') } catch {}
    }

    for (const rule of enabledRules) {
      let value = 0
      let skip = false

      if (rule.metric === 'agent_down') {
        value = up ? 0 : 1
      } else if (!metrics) {
        skip = true
      } else {
        value =
          rule.metric === 'cpu'    ? (metrics.cpu?.current ?? 0) :
          rule.metric === 'memory' ? (metrics.memory?.percentage ?? 0) :
          rule.metric === 'disk'   ? (metrics.disk?.percentage ?? 0) :
          rule.metric === 'net_rx' ? (metrics.network?.rxMbps ?? 0) :
                                     (metrics.network?.txMbps ?? 0)
      }
      if (skip) continue

      const breaching = rule.metric === 'agent_down'
        ? value === 1
        : rule.operator === 'gt' ? value > rule.threshold : value < rule.threshold

      const prev = state.get(rule.id) ?? { status: 'ok' as AlertStatus, breachCount: 0, firedAt: null, lastValue: 0, agentName: agent.name }
      const next = { ...prev, lastValue: value, agentName: agent.name }

      if (breaching) {
        next.breachCount = prev.breachCount + 1
        if (prev.status !== 'firing') {
          if (next.breachCount >= rule.forSamples) {
            next.status = 'firing'
            next.firedAt = new Date().toISOString()
            const ev = mkEvent(rule, 'fired', value, agent.name)
            
            db.prepare('INSERT INTO alert_event (id, ruleId, ruleName, type, metric, value, threshold, agentName, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
              ev.id, ev.ruleId, ev.ruleName, ev.type, ev.metric, ev.value, ev.threshold, ev.agentName, ev.timestamp
            )
            dirty = true
            
            sendWebhook(rule.webhookUrl, rule, ev).catch(() => {})
            sendAlertEmail(rule, ev).catch(() => {})
          } else {
            next.status = 'pending'
          }
        }
      } else {
        if (prev.status === 'firing') {
          next.status = 'ok'
          next.breachCount = 0
          next.firedAt = null
          const ev = mkEvent(rule, 'resolved', value, agent.name)
          
          db.prepare('INSERT INTO alert_event (id, ruleId, ruleName, type, metric, value, threshold, agentName, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
            ev.id, ev.ruleId, ev.ruleName, ev.type, ev.metric, ev.value, ev.threshold, ev.agentName, ev.timestamp
          )
          dirty = true
          
          sendWebhook(rule.webhookUrl, rule, ev).catch(() => {})
          sendAlertEmail(rule, ev).catch(() => {})
        } else {
          next.status = 'ok'
          next.breachCount = 0
        }
      }

      state.set(rule.id, next)
    }
  }

  if (dirty) {
    db.prepare('DELETE FROM alert_event WHERE id NOT IN (SELECT id FROM alert_event ORDER BY timestamp DESC LIMIT ?)').run(HISTORY_MAX)
  }
}

function mkEvent(rule: AlertRule, type: 'fired' | 'resolved', value: number, agentName: string): AlertEvent {
  return {
    id: crypto.randomUUID(),
    ruleId: rule.id,
    ruleName: rule.name,
    type,
    metric: rule.metric,
    value,
    threshold: rule.threshold,
    agentName,
    timestamp: new Date().toISOString(),
  }
}

const LABELS: Record<AlertMetric, string> = {
  cpu: 'CPU Usage', memory: 'Memory Usage', disk: 'Disk Usage',
  net_rx: 'Network RX', net_tx: 'Network TX', agent_down: 'Agent Down',
}
const UNITS: Record<AlertMetric, string> = {
  cpu: '%', memory: '%', disk: '%', net_rx: ' Mb/s', net_tx: ' Mb/s', agent_down: '',
}

export async function sendWebhook(url: string, rule: AlertRule, event: AlertEvent) {
  if (!url?.trim()) return
  const fired = event.type === 'fired'
  const isDiscord = url.includes('discord.com') || url.includes('discordapp.com')
  const unit = UNITS[rule.metric]
  const label = LABELS[rule.metric]
  const opStr = rule.operator === 'gt' ? '>' : '<'

  let body: unknown
  if (isDiscord) {
    body = {
      username: 'Shiganshina Alerts',
      avatar_url: 'https://i.imgur.com/g9OBIml.png',
      embeds: [{
        title: fired ? `🚨 Alert Firing: ${rule.name}` : `✅ Resolved: ${rule.name}`,
        description: fired
          ? `**${label}** is **${event.value.toFixed(1)}${unit}** — threshold ${opStr} ${rule.threshold}${unit}`
          : `**${label}** returned to normal (${event.value.toFixed(1)}${unit})`,
        color: fired ? 15158332 : 3066993,
        fields: [
          { name: 'Agent',     value: event.agentName,                                inline: true },
          { name: 'Value',     value: `${event.value.toFixed(2)}${unit}`,             inline: true },
          { name: 'Threshold', value: `${opStr} ${rule.threshold}${unit}`,            inline: true },
        ],
        timestamp: event.timestamp,
        footer: { text: 'Shiganshina · Homelab Dashboard' },
      }],
    }
  } else {
    body = {
      alert: rule.name, status: event.type, metric: event.metric,
      value: event.value, threshold: rule.threshold,
      operator: opStr, agent: event.agentName, timestamp: event.timestamp,
    }
  }

  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {})
}
