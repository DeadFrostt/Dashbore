import { Elysia } from 'elysia'
import {
  readCpuSample, cpuPercent, readMemInfo, readDiskInfo,
  readNetSample, netMbps, readUptime, readHostname,
  readDiskIOSample, diskIOMbps, readAllMounts, readTopProcesses,
  type CpuSample, type NetSample, type DiskIOSample,
} from './proc'
import { listContainers } from './docker'
import { readJournalLogs } from './logs'

const SECRET = process.env.AGENT_SECRET
if (!SECRET) {
  console.error('AGENT_SECRET env var is required')
  process.exit(1)
}

function authorized(req: Request): boolean {
  const header = req.headers.get('authorization') ?? ''
  const [scheme, token] = header.split(' ')
  return scheme === 'Bearer' && token === SECRET
}

const HISTORY_LEN = 60

const history = {
  cpu:       Array<number>(HISTORY_LEN).fill(0),
  memory:    Array<number>(HISTORY_LEN).fill(0),
  networkRx: Array<number>(HISTORY_LEN).fill(0),
  networkTx: Array<number>(HISTORY_LEN).fill(0),
  diskRead:  Array<number>(HISTORY_LEN).fill(0),
  diskWrite: Array<number>(HISTORY_LEN).fill(0),
  timestamps: Array.from({ length: HISTORY_LEN }, (_, i) => Date.now() - (HISTORY_LEN - i) * 5000),
}

let prevCpu: CpuSample | null = null
let prevNet: NetSample | null = null
let prevDiskIO: DiskIOSample | null = null
let prevNetTime = Date.now()
let prevDiskIOTime = Date.now()

readCpuSample().then(s => { prevCpu = s }).catch(() => {})
readNetSample().then(s => { prevNet = s }).catch(() => {})
readDiskIOSample().then(s => { prevDiskIO = s }).catch(() => {})

setInterval(async () => {
  try {
    const [cpuB, mem, netB, diskIOB] = await Promise.all([
      readCpuSample(), readMemInfo(), readNetSample(), readDiskIOSample(),
    ])
    const now = Date.now()
    const cpu = prevCpu ? cpuPercent(prevCpu, cpuB) : 0
    const nets = prevNet ? netMbps(prevNet, netB, now - prevNetTime) : []
    const io = prevDiskIO ? diskIOMbps(prevDiskIO, diskIOB, now - prevDiskIOTime) : { readMbps: 0, writeMbps: 0 }

    prevCpu = cpuB; prevNet = netB; prevNetTime = now
    prevDiskIO = diskIOB; prevDiskIOTime = now

    history.cpu.shift();       history.cpu.push(cpu)
    history.memory.shift();    history.memory.push(mem.percentage)
    history.networkRx.shift(); history.networkRx.push(nets.reduce((s, n) => s + n.rxMbps, 0))
    history.networkTx.shift(); history.networkTx.push(nets.reduce((s, n) => s + n.txMbps, 0))
    history.diskRead.shift();  history.diskRead.push(io.readMbps)
    history.diskWrite.shift(); history.diskWrite.push(io.writeMbps)
    history.timestamps.shift(); history.timestamps.push(now)
  } catch {}
}, 5000)

const app = new Elysia()

app.onRequest(({ request, set }) => {
  if (new URL(request.url).pathname === '/health') return
  if (!authorized(request)) {
    set.status = 401
    return { error: 'Unauthorized' }
  }
})

app.get('/health', () => ({ status: 'ok', timestamp: new Date().toISOString() }))

app.get('/metrics', async () => {
  const [mem, disk, uptime, hostname, mounts] = await Promise.all([
    readMemInfo(), readDiskInfo('/'), readUptime(), readHostname(), readAllMounts(),
  ])
  const cpu = history.cpu.at(-1) ?? 0
  return {
    hostname,
    uptime,
    cpu:     { current: cpu },
    memory:  { usedGiB: mem.usedGiB, totalGiB: mem.totalGiB, percentage: mem.percentage },
    disk:    { usedGiB: disk.usedGiB, totalGiB: disk.totalGiB, percentage: disk.percentage, fs: disk.fs },
    diskIO:  { readMbps: history.diskRead.at(-1) ?? 0, writeMbps: history.diskWrite.at(-1) ?? 0 },
    mounts,
    network: { rxMbps: history.networkRx.at(-1) ?? 0, txMbps: history.networkTx.at(-1) ?? 0 },
  }
})

app.get('/metrics/history', () => ({
  cpu:        history.cpu.slice(),
  memory:     history.memory.slice(),
  networkRx:  history.networkRx.slice(),
  networkTx:  history.networkTx.slice(),
  diskRead:   history.diskRead.slice(),
  diskWrite:  history.diskWrite.slice(),
  timestamps: history.timestamps.slice(),
}))

app.get('/docker', async () => {
  try {
    return await listContainers()
  } catch (e: any) {
    return { error: e.message, containers: [], total: 0, running: 0 }
  }
})

app.get('/logs', async ({ query }) => {
  const n = Math.min(200, parseInt((query as any).n ?? '80', 10))
  try {
    return { logs: await readJournalLogs(n) }
  } catch (e: any) {
    return { error: e.message, logs: [] }
  }
})

app.get('/processes', async ({ query }) => {
  const n = Math.min(50, parseInt((query as any).n ?? '30', 10))
  return { processes: await readTopProcesses(n) }
})

const PORT = parseInt(process.env.AGENT_PORT ?? '3001', 10)
app.listen(PORT, () => console.log(`Dashbore agent on :${PORT}`))
