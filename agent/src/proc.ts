import { readFile, readdir } from 'fs/promises'

// CPU — diff two /proc/stat samples
export interface CpuSample { idle: number; total: number }

export async function readCpuSample(): Promise<CpuSample> {
  const raw = await readFile('/proc/stat', 'utf8')
  const line = raw.split('\n')[0].trim() // "cpu  ..."
  const nums = line.replace(/^cpu\s+/, '').split(/\s+/).map(Number)
  // fields: user nice system idle iowait irq softirq steal guest guest_nice
  const idle = nums[3] + (nums[4] ?? 0)
  const total = nums.reduce((a, b) => a + b, 0)
  return { idle, total }
}

export function cpuPercent(a: CpuSample, b: CpuSample): number {
  const totalDiff = b.total - a.total
  const idleDiff = b.idle - a.idle
  if (totalDiff === 0) return 0
  return Math.min(100, Math.max(0, (1 - idleDiff / totalDiff) * 100))
}

export interface MemInfo {
  totalGiB: number
  usedGiB: number
  percentage: number
}

export async function readMemInfo(): Promise<MemInfo> {
  const raw = await readFile('/proc/meminfo', 'utf8')
  const get = (key: string) => {
    const m = raw.match(new RegExp(`^${key}:\\s+(\\d+)`, 'm'))
    return m ? parseInt(m[1]) : 0
  }
  const total = get('MemTotal')
  const free = get('MemFree')
  const buffers = get('Buffers')
  const cached = get('Cached')
  const sReclaimable = get('SReclaimable')
  const used = total - free - buffers - cached - sReclaimable
  const GiB = 1024 * 1024
  return {
    totalGiB: total / GiB,
    usedGiB: used / GiB,
    percentage: total > 0 ? (used / total) * 100 : 0,
  }
}

export interface DiskInfo {
  totalGiB: number
  usedGiB: number
  percentage: number
  fs: string
}

export async function readDiskInfo(mountpoint = '/'): Promise<DiskInfo> {
  // statfs via Bun.spawn — df is always available on Linux
  const proc = Bun.spawn(['df', '-B1', '--output=size,used,fstype', mountpoint], {
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const out = await new Response(proc.stdout).text()
  const lines = out.trim().split('\n')
  if (lines.length < 2) return { totalGiB: 0, usedGiB: 0, percentage: 0, fs: 'unknown' }
  const [size, used, fstype] = lines[1].trim().split(/\s+/)
  const GiB = 1024 ** 3
  const t = parseInt(size)
  const u = parseInt(used)
  return {
    totalGiB: t / GiB,
    usedGiB: u / GiB,
    percentage: t > 0 ? (u / t) * 100 : 0,
    fs: fstype ?? 'unknown',
  }
}

export interface NetSample {
  [iface: string]: { rx: number; tx: number }
}

export async function readNetSample(): Promise<NetSample> {
  // With pid:host, /proc/1/net/dev reads the host's network namespace
  let raw: string
  try {
    raw = await readFile('/proc/1/net/dev', 'utf8')
  } catch {
    raw = await readFile('/proc/net/dev', 'utf8')
  }
  const result: NetSample = {}
  for (const line of raw.split('\n').slice(2)) {
    const m = line.trim().match(/^(\S+):\s+(\d+)\s+\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+(\d+)/)
    if (!m) continue
    const iface = m[1]
    if (iface === 'lo') continue
    result[iface] = { rx: parseInt(m[2]), tx: parseInt(m[3]) }
  }
  return result
}

export function netMbps(a: NetSample, b: NetSample, intervalMs: number) {
  const result: { iface: string; rxMbps: number; txMbps: number }[] = []
  const sec = intervalMs / 1000
  for (const iface of Object.keys(b)) {
    const prev = a[iface]
    const curr = b[iface]
    if (!prev) continue
    const rxMbps = Math.max(0, ((curr.rx - prev.rx) * 8) / (sec * 1_000_000))
    const txMbps = Math.max(0, ((curr.tx - prev.tx) * 8) / (sec * 1_000_000))
    result.push({ iface, rxMbps, txMbps })
  }
  return result
}

export async function readUptime(): Promise<string> {
  const raw = await readFile('/proc/uptime', 'utf8')
  const secs = parseFloat(raw.split(' ')[0])
  const d = Math.floor(secs / 86400)
  const h = Math.floor((secs % 86400) / 3600)
  const m = Math.floor((secs % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export async function readHostname(): Promise<string> {
  try {
    const raw = await readFile('/proc/sys/kernel/hostname', 'utf8')
    return raw.trim()
  } catch {
    return 'localhost'
  }
}

// ─── All real mount points ────────────────────────────────────────────────────

const PSEUDO_FS = new Set([
  'tmpfs', 'devtmpfs', 'devfs', 'overlay', 'aufs', 'squashfs',
  'nsfs', 'cgroup', 'cgroup2', 'proc', 'sysfs', 'pstore',
  'securityfs', 'debugfs', 'hugetlbfs', 'mqueue', 'fusectl', 'bpf',
  'tracefs', 'configfs', 'efivarfs', 'ramfs',
])

export interface MountInfo {
  device: string
  mountpoint: string
  totalGiB: number
  usedGiB: number
  freeGiB: number
  percentage: number
  fs: string
}

export async function readAllMounts(): Promise<MountInfo[]> {
  const proc = Bun.spawn(
    ['df', '-B1', '--output=source,target,size,used,fstype'],
    { stdout: 'pipe', stderr: 'pipe' }
  )
  const out = await new Response(proc.stdout).text()
  const GiB = 1024 ** 3
  const seen = new Set<string>()
  const result: MountInfo[] = []

  for (const line of out.trim().split('\n').slice(1)) {
    const parts = line.trim().split(/\s+/)
    if (parts.length < 5) continue
    const [device, mountpoint, size, used, fstype] = parts
    if (PSEUDO_FS.has(fstype)) continue
    if (device === 'none' || device === 'tmpfs' || device === 'overlay') continue
    if (seen.has(device)) continue
    seen.add(device)
    const t = parseInt(size)
    const u = parseInt(used)
    if (!t) continue
    result.push({
      device,
      mountpoint,
      totalGiB: t / GiB,
      usedGiB: u / GiB,
      freeGiB: (t - u) / GiB,
      percentage: (u / t) * 100,
      fs: fstype,
    })
  }
  return result.sort((a, b) => b.totalGiB - a.totalGiB)
}

// ─── Disk I/O from /proc/diskstats ───────────────────────────────────────────

export interface DiskIOSample {
  [device: string]: { readSectors: number; writeSectors: number }
}

export async function readDiskIOSample(): Promise<DiskIOSample> {
  const raw = await readFile('/proc/diskstats', 'utf8')
  const result: DiskIOSample = {}
  for (const line of raw.trim().split('\n')) {
    const p = line.trim().split(/\s+/)
    if (p.length < 10) continue
    const device = p[2]
    // Skip loop, dm-, ram, and partition devices
    if (device.startsWith('loop') || device.startsWith('dm-') || device.startsWith('ram')) continue
    if (/^(sd|hd|vd)[a-z]+\d+$/.test(device)) continue  // sda1, sdb2
    if (/^nvme\d+n\d+p\d+$/.test(device)) continue       // nvme0n1p1
    result[device] = { readSectors: parseInt(p[5]), writeSectors: parseInt(p[9]) }
  }
  return result
}

// 1 sector = 512 bytes; result in Mbps (megabits per second)
export function diskIOMbps(
  a: DiskIOSample,
  b: DiskIOSample,
  intervalMs: number
): { readMbps: number; writeMbps: number } {
  const sec = Math.max(intervalMs / 1000, 0.001)
  const SECTOR = 512
  let readBytes = 0, writeBytes = 0
  for (const dev of Object.keys(b)) {
    const prev = a[dev]
    const curr = b[dev]
    if (!prev) continue
    readBytes  += Math.max(0, curr.readSectors  - prev.readSectors)  * SECTOR
    writeBytes += Math.max(0, curr.writeSectors - prev.writeSectors) * SECTOR
  }
  return {
    readMbps:  (readBytes  * 8) / (sec * 1_000_000),
    writeMbps: (writeBytes * 8) / (sec * 1_000_000),
  }
}

// ─── Top processes ────────────────────────────────────────────────────────────

export interface ProcessInfo {
  pid: number
  name: string       // binary basename + truncated first arg
  user: string
  state: string      // raw ps STAT field e.g. Ss, R, Dl+
  cpuPercent: number
  memPercent: number
  memRssMiB: number
}

export async function readTopProcesses(limit = 30): Promise<ProcessInfo[]> {
  try {
    const CLK_TCK = 100 // standard on Linux

    const [uptimeRaw, memRaw, entries] = await Promise.all([
      readFile('/proc/uptime', 'utf8'),
      readFile('/proc/meminfo', 'utf8'),
      readdir('/proc'),
    ])

    const uptime = parseFloat(uptimeRaw.split(' ')[0])

    const memTotalKb = parseInt(memRaw.match(/^MemTotal:\s+(\d+)/m)?.[1] ?? '0')

    // Build UID → username map
    const uidMap: Record<number, string> = {}
    try {
      const passwd = await readFile('/etc/passwd', 'utf8')
      for (const line of passwd.split('\n')) {
        const p = line.split(':')
        if (p.length >= 3) uidMap[parseInt(p[2])] = p[0]
      }
    } catch {}

    const result: ProcessInfo[] = []

    await Promise.all(entries.map(async entry => {
      const pid = parseInt(entry)
      if (isNaN(pid)) return
      try {
        const [statRaw, statusRaw] = await Promise.all([
          readFile(`/proc/${pid}/stat`, 'utf8'),
          readFile(`/proc/${pid}/status`, 'utf8'),
        ])

        // stat format: pid (comm) state ... — handle comm containing spaces/parens
        const commEnd = statRaw.lastIndexOf(')')
        const comm = statRaw.slice(statRaw.indexOf('(') + 1, commEnd)
        const fields = statRaw.slice(commEnd + 2).split(' ')

        const state = fields[0]
        const utime = parseInt(fields[11])
        const stime = parseInt(fields[12])
        const starttime = parseInt(fields[19])

        const elapsed = uptime - starttime / CLK_TCK
        const cpuPercent = elapsed > 0
          ? Math.min(999, ((utime + stime) / CLK_TCK / elapsed) * 100)
          : 0

        const getStatus = (key: string) => statusRaw.match(new RegExp(`^${key}:\\s+(.+)`, 'm'))?.[1]?.trim() ?? ''
        const vmRssKb = parseInt(getStatus('VmRSS')) || 0
        const uid = parseInt(getStatus('Uid').split(/\s+/)[0])
        const user = uidMap[uid] ?? String(uid)
        const memPercent = memTotalKb > 0 ? (vmRssKb / memTotalKb) * 100 : 0

        let name = comm
        try {
          const cmdline = await readFile(`/proc/${pid}/cmdline`, 'utf8')
          const cmd = cmdline.replace(/\0/g, ' ').trim()
          if (cmd) name = cmd.replace(/^(?:\/[^/\s]+)+\/([^/\s]+)/, '$1').slice(0, 52)
        } catch {}

        result.push({ pid, name, user, state, cpuPercent, memPercent, memRssMiB: vmRssKb / 1024 })
      } catch {}
    }))

    return result
      .sort((a, b) => b.cpuPercent - a.cpuPercent)
      .slice(0, limit)
  } catch {
    return []
  }
}
