import { db } from './db'

export interface SmtpConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
  to: string
}

export interface ServerSettings {
  defaultWebhookUrl: string
  gatusUrl: string
  smtp: SmtpConfig
}

const SMTP_DEFAULTS: SmtpConfig = {
  host: '', port: 587, secure: false, user: '', pass: '', from: '', to: '',
}

const DEFAULTS: ServerSettings = {
  defaultWebhookUrl: '',
  gatusUrl: '',
  smtp: { ...SMTP_DEFAULTS },
}

export async function getServerSettings(): Promise<ServerSettings> {
  const row = db.query('SELECT data FROM server_settings WHERE id = 1').get() as { data: string } | undefined
  if (!row) {
    return { ...DEFAULTS, smtp: { ...SMTP_DEFAULTS } }
  }
  try {
    const raw = JSON.parse(row.data)
    return {
      ...DEFAULTS,
      ...raw,
      smtp: { ...SMTP_DEFAULTS, ...(raw.smtp ?? {}) },
    }
  } catch {
    return { ...DEFAULTS, smtp: { ...SMTP_DEFAULTS } }
  }
}

export async function patchServerSettings(patch: Partial<ServerSettings>): Promise<ServerSettings> {
  const current = await getServerSettings()
  const next: ServerSettings = {
    ...current,
    ...patch,
    smtp: { ...current.smtp, ...(patch.smtp ?? {}) },
  }
  db.prepare('INSERT OR REPLACE INTO server_settings (id, data) VALUES (1, ?)').run(JSON.stringify(next))
  return next
}
