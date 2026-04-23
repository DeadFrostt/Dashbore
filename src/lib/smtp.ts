import nodemailer from 'nodemailer'
import { getServerSettings } from './serverSettings'
import type { AlertRule, AlertEvent } from './alerts'

const LABELS: Record<string, string> = {
  cpu: 'CPU Usage', memory: 'Memory Usage', disk: 'Disk Usage',
  net_rx: 'Network RX', net_tx: 'Network TX', agent_down: 'Agent Down',
}
const UNITS: Record<string, string> = {
  cpu: '%', memory: '%', disk: '%', net_rx: ' Mb/s', net_tx: ' Mb/s', agent_down: '',
}

function statusColor(type: 'fired' | 'resolved'): string {
  return type === 'fired' ? '#e53e3e' : '#38a169'
}

function buildHtml(rule: AlertRule, event: AlertEvent): string {
  const fired = event.type === 'fired'
  const label = LABELS[rule.metric] ?? rule.metric
  const unit  = UNITS[rule.metric]  ?? ''
  const opStr = rule.operator === 'gt' ? '>' : '<'
  const color = statusColor(event.type)
  const emoji = fired ? '🚨' : '✅'
  const ts    = new Date(event.timestamp).toLocaleString()

  return `<!DOCTYPE html><html>
<head><meta charset="utf-8"><style>
  body { background:#0a0a0a; color:#f5f5f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin:0; padding:32px; }
  .card { background:#111; border:1px solid #222; border-radius:12px; max-width:540px; margin:0 auto; overflow:hidden; }
  .header { background:${fired ? '#1a0808' : '#081a0e'}; border-bottom:1px solid ${color}44; padding:20px 24px; }
  .header h1 { margin:0; font-size:18px; font-weight:600; color:${color}; }
  .header p  { margin:6px 0 0; font-size:13px; color:#6e6e73; }
  .body { padding:20px 24px; }
  .row { display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid #1a1a1a; font-size:13px; }
  .row:last-child { border-bottom:none; }
  .row .k { color:#6e6e73; }
  .row .v { color:#f5f5f5; font-family:monospace; }
  .badge { display:inline-block; padding:3px 10px; border-radius:999px; font-size:11px; font-weight:600;
           background:${color}22; color:${color}; border:1px solid ${color}44; }
  .footer { background:#050505; padding:12px 24px; font-size:11px; color:#3a3a3d; text-align:center; }
</style></head>
<body>
  <div class="card">
    <div class="header">
      <h1>${emoji} ${fired ? 'Alert Firing' : 'Alert Resolved'}: ${rule.name}</h1>
      <p>${fired
        ? `${label} is <strong style="color:${color}">${event.value.toFixed(2)}${unit}</strong> — threshold ${opStr} ${rule.threshold}${unit}`
        : `${label} returned to normal (${event.value.toFixed(2)}${unit})`
      }</p>
    </div>
    <div class="body">
      <div class="row"><span class="k">Status</span><span class="badge">${fired ? 'FIRING' : 'RESOLVED'}</span></div>
      <div class="row"><span class="k">Agent</span><span class="v">${event.agentName}</span></div>
      <div class="row"><span class="k">Metric</span><span class="v">${label}</span></div>
      <div class="row"><span class="k">Current value</span><span class="v">${event.value.toFixed(2)}${unit}</span></div>
      <div class="row"><span class="k">Threshold</span><span class="v">${opStr} ${rule.threshold}${unit}</span></div>
      <div class="row"><span class="k">Time</span><span class="v">${ts}</span></div>
    </div>
    <div class="footer">Shiganshina · Homelab Dashboard</div>
  </div>
</body></html>`
}

export async function sendAlertEmail(rule: AlertRule, event: AlertEvent): Promise<void> {
  const settings = await getServerSettings()
  const s = settings.smtp
  if (!s.host?.trim() || !s.to?.trim()) return

  const transporter = nodemailer.createTransport({
    host: s.host,
    port: s.port || 587,
    secure: s.secure,
    auth: s.user ? { user: s.user, pass: s.pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  })

  const fired   = event.type === 'fired'
  const subject = fired ? `🚨 Alert Firing: ${rule.name}` : `✅ Resolved: ${rule.name}`
  const from    = s.from?.trim() || s.user || 'alerts@shiganshina'

  await transporter.sendMail({
    from,
    to: s.to,
    subject,
    html: buildHtml(rule, event),
  })
}

export async function sendTestEmail(): Promise<void> {
  const fakeRule: AlertRule = {
    id: 'test', name: 'Test Alert', metric: 'cpu', operator: 'gt',
    threshold: 80, forSamples: 3, webhookUrl: '', enabled: true,
    createdAt: new Date().toISOString(),
  }
  const fakeEvent: AlertEvent = {
    id: crypto.randomUUID(), ruleId: 'test', ruleName: 'Test Alert',
    type: 'fired', metric: 'cpu', value: 92.5, threshold: 80,
    agentName: 'test-host', timestamp: new Date().toISOString(),
  }
  await sendAlertEmail(fakeRule, fakeEvent)
}
