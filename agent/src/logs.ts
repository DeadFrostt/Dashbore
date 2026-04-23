export interface LogEntry {
  ts?: string
  timestamp: string
  level: 'OK' | 'INFO' | 'WARN' | 'ERR'
  message: string
}

export async function readJournalLogs(lines = 80): Promise<LogEntry[]> {
  try {
    return await readViaJournalctl(lines)
  } catch {
    try {
      return await readViaSyslogTail(lines)
    } catch {
      return []
    }
  }
}

async function readViaJournalctl(lines: number): Promise<LogEntry[]> {
  const proc = Bun.spawn(
    ['journalctl', '-n', String(lines), '--no-pager', '-o', 'short-iso', '--no-hostname'],
    { stdout: 'pipe', stderr: 'pipe' }
  )
  const raw = await new Response(proc.stdout).text()
  if (!raw.trim()) throw new Error('empty output')
  return parseJournalLines(raw.split('\n'))
}

// Use `tail` — O(1) seek to end of file, never reads the whole thing
async function readViaSyslogTail(lines: number): Promise<LogEntry[]> {
  const candidates = [
    '/host/var/log/syslog',
    '/host/var/log/messages',
    '/host/var/log/kern.log',
  ]
  for (const path of candidates) {
    try {
      const proc = Bun.spawn(['tail', '-n', String(lines), path], {
        stdout: 'pipe',
        stderr: 'pipe',
      })
      const raw = await new Response(proc.stdout).text()
      if (!raw.trim()) continue
      return parseSyslogLines(raw.split('\n').filter(l => l.trim())).reverse()
    } catch {}
  }
  throw new Error('no log source')
}

function parseJournalLines(lines: string[]): LogEntry[] {
  const result: LogEntry[] = []
  for (const line of lines) {
    if (!line.trim()) continue
    const m = line.match(/^(\S+)\s+\S+\s+\S+:\s+(.+)$/)
    const rawMsg = m ? m[2] : line
    const tsRaw = m ? m[1] : ''
    let timestamp = ''
    let ts: string | undefined
    try {
      const d = new Date(tsRaw)
      ts = isNaN(d.getTime()) ? undefined : d.toISOString()
      timestamp = d.toTimeString().slice(0, 8)
    } catch {
      timestamp = tsRaw.slice(11, 19) || ''
    }
    result.push({ ts, timestamp, level: classifyLevel(rawMsg), message: rawMsg.slice(0, 200) })
  }
  return result.reverse()
}

function parseSyslogLines(lines: string[]): LogEntry[] {
  return lines.map(line => {
    // ISO format: "2026-04-18T14:19:59.683725-05:00 hostname service[pid]: message"
    const isoM = line.match(/^(\d{4}-\d{2}-\d{2}T[\d:.+-]+)\s+\S+\s+\S+:\s+(.+)$/)
    if (isoM) {
      let timestamp = ''
      let ts: string | undefined
      try {
        const d = new Date(isoM[1])
        ts = isNaN(d.getTime()) ? undefined : d.toISOString()
        timestamp = d.toTimeString().slice(0, 8)
      }
      catch { timestamp = isoM[1].slice(11, 19) }
      return { ts, timestamp, level: classifyLevel(isoM[2]), message: isoM[2].slice(0, 200) }
    }
    // Traditional format: "Apr 18 17:53:44 hostname service[pid]: message"
    const tradM = line.match(/^(\w+\s+\d+\s+[\d:]+)\s+\S+\s+\S+:\s+(.+)$/)
    const rawMsg = tradM ? tradM[2] : line
    const tsRaw = tradM ? tradM[1] : ''
    let timestamp = ''
    let ts: string | undefined
    try {
      const d = new Date(`${new Date().getFullYear()} ${tsRaw}`)
      timestamp = isNaN(d.getTime()) ? tsRaw.slice(-8) : d.toTimeString().slice(0, 8)
      ts = isNaN(d.getTime()) ? undefined : d.toISOString()
    } catch { timestamp = tsRaw.slice(-8) }
    return { ts, timestamp, level: classifyLevel(rawMsg), message: rawMsg.slice(0, 200) }
  })
}

function classifyLevel(msg: string): LogEntry['level'] {
  const lower = msg.toLowerCase()
  if (/error|fail|fatal|crit/.test(lower)) return 'ERR'
  if (/warn/.test(lower)) return 'WARN'
  if (/start|complet|success|ok|done/.test(lower)) return 'OK'
  return 'INFO'
}
