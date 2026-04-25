<script lang="ts">
  import { Bot, Activity, Cpu, HardDrive, Network, Database, FileText, ShieldCheck, AlertTriangle, RefreshCw, Monitor, WifiOff } from 'lucide-svelte'
  import { agents, activeAgentId, system, docker, logs, tailscale, connection } from '../../lib/store'

  type ConnectionState = typeof $connection

  const statusLabel: Record<ConnectionState['mode'], string> = {
    idle: 'Idle',
    connecting: 'Connecting',
    live: 'Live',
    polling: 'Polling',
    retrying: 'Retrying',
    offline: 'Offline',
  }

  let agent: { id: string; name: string } | null = null
  let topContainer: { name: string; image: string; status: string; cpuPercent: number; memUsedMiB: number } | null = null

  $: agent = $agents.find(a => a.id === $activeAgentId) ?? null
  $: topContainer = $docker.data?.containers?.[0] ?? null

  $: host = $system.data?.hostname ?? agent?.name ?? 'Hermes'
  $: runningContainers = $docker.data?.running ?? 0
  $: totalContainers = $docker.data?.total ?? 0
  $: logCount = $logs.data.length
  $: onlineTailscale = $tailscale.data?.configured ? $tailscale.data.devices.filter(d => d.online).length : null
  $: totalTailscale = $tailscale.data?.configured ? $tailscale.data.devices.length : null
  $: conn = $connection
  $: latestLog = $logs.data[0] ?? null

  function formatPercent(value: number | null | undefined) {
    if (value == null) return '—'
    return `${value.toFixed(1)}%`
  }

  function formatNumber(value: number | null | undefined) {
    if (value == null) return '—'
    return value.toLocaleString()
  }

  function formatGiB(value: number | null | undefined) {
    if (value == null) return '—'
    return `${value.toFixed(1)} GiB`
  }
</script>

<section class="hermes-page">
  <header class="hero">
    <div class="hero-copy">
      <div class="eyebrow">
        <Bot size={14} />
        <span>Hermes</span>
      </div>
      <h1>{host}</h1>
      <p>
        Live console for Hermes agent stats, container state, logs, and connectivity.
      </p>
    </div>

    <div class="hero-status">
      <div class={`status-pill ${conn.mode}`}>
        <span class="dot" />
        <span>{statusLabel[conn.mode]}</span>
      </div>
      <div class="status-meta">
        <span>Transport: {conn.transport === 'none' ? 'none' : conn.transport.toUpperCase()}</span>
        <span>Retries: {conn.failures}</span>
      </div>
    </div>
  </header>

  <div class="stats-grid">
    <article class="stat-card accent">
      <div class="stat-head">
        <Activity size={16} />
        <span>Live pulse</span>
      </div>
      <strong>{formatPercent($system.data?.cpu.current)}</strong>
      <small>CPU currently sampled from the active Hermes agent</small>
    </article>

    <article class="stat-card">
      <div class="stat-head">
        <Database size={16} />
        <span>Containers</span>
      </div>
      <strong>{runningContainers}/{totalContainers}</strong>
      <small>Running containers versus total observed</small>
    </article>

    <article class="stat-card">
      <div class="stat-head">
        <ShieldCheck size={16} />
        <span>Tailscale</span>
      </div>
      <strong>{onlineTailscale == null ? '—' : `${onlineTailscale}/${totalTailscale}`}</strong>
      <small>{ $tailscale.data?.configured ? 'Devices online' : 'Not configured' }</small>
    </article>

    <article class="stat-card">
      <div class="stat-head">
        <FileText size={16} />
        <span>Logs</span>
      </div>
      <strong>{formatNumber(logCount)}</strong>
      <small>Recent log entries cached in the dashboard</small>
    </article>
  </div>

  <div class="content-grid">
    <section class="panel large">
      <div class="panel-title">
        <span>System overview</span>
        <RefreshCw size={14} />
      </div>

      <div class="metric-list">
        <div class="metric-row">
          <span>Memory</span>
          <strong>{formatPercent($system.data?.memory.percentage)}</strong>
        </div>
        <div class="metric-row">
          <span>Disk usage</span>
          <strong>{formatPercent($system.data?.disk.percentage)}</strong>
        </div>
        <div class="metric-row">
          <span>Disk total</span>
          <strong>{formatGiB($system.data?.disk.totalGiB)}</strong>
        </div>
        <div class="metric-row">
          <span>Uptime</span>
          <strong>{$system.data?.uptime ?? '—'}</strong>
        </div>
        <div class="metric-row">
          <span>Network RX / TX</span>
          <strong>{formatPercent($system.data?.network.rxMbps)} / {formatPercent($system.data?.network.txMbps)}</strong>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="panel-title">
        <span>Last event</span>
        <AlertTriangle size={14} />
      </div>

      {#if latestLog}
        <div class="log-card">
          <div class="log-meta">
            <span class="log-level">{latestLog.level}</span>
            <span>{latestLog.timestamp}</span>
          </div>
          <p>{latestLog.message}</p>
        </div>
      {:else}
        <div class="empty-state">No recent logs captured yet.</div>
      {/if}
    </section>

    <section class="panel">
      <div class="panel-title">
        <span>Container focus</span>
        <Monitor size={14} />
      </div>

      {#if topContainer}
        <div class="container-card">
          <strong>{topContainer.name}</strong>
          <small>{topContainer.image}</small>
          <div class="container-stats">
            <span>{topContainer.status}</span>
            <span>{topContainer.cpuPercent.toFixed(1)}% CPU</span>
            <span>{topContainer.memUsedMiB.toFixed(0)} MiB</span>
          </div>
        </div>
      {:else}
        <div class="empty-state">No container data available.</div>
      {/if}
    </section>

    <section class="panel">
      <div class="panel-title">
        <span>Connectivity</span>
        <WifiOff size={14} />
      </div>

      <div class="conn-list">
        <div class="conn-row">
          <span>Agent</span>
          <strong>{$activeAgentId ? agent?.name ?? 'Selected' : 'None'}</strong>
        </div>
        <div class="conn-row">
          <span>Transport</span>
          <strong>{conn.transport === 'none' ? 'None' : conn.transport.toUpperCase()}</strong>
        </div>
        <div class="conn-row">
          <span>Next retry</span>
          <strong>{conn.nextRetryMs ? `${Math.round(conn.nextRetryMs / 1000)}s` : '—'}</strong>
        </div>
        <div class="conn-row">
          <span>Error</span>
          <strong>{conn.lastError ?? '—'}</strong>
        </div>
      </div>
    </section>
  </div>
</section>

<style>
  .hermes-page {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    padding: 20px 22px;
    border: 1px solid var(--line);
    border-radius: 18px;
    background:
      radial-gradient(120% 140% at 0% 0%, rgba(210, 54, 61, 0.18), transparent 45%),
      radial-gradient(120% 140% at 100% 0%, rgba(255, 194, 92, 0.14), transparent 38%),
      linear-gradient(180deg, var(--panel-hi), var(--panel));
  }

  .hero-copy h1 {
    margin: 10px 0 8px;
    font-size: clamp(28px, 4vw, 44px);
    line-height: 1;
    letter-spacing: -0.04em;
  }

  .hero-copy p {
    margin: 0;
    max-width: 60ch;
    color: var(--fg-faint);
    line-height: 1.5;
  }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.03);
    color: var(--fg);
    font-family: var(--font-mono);
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .hero-status {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 10px;
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 999px;
    border: 1px solid var(--line);
    font-size: 12px;
    font-weight: 600;
    background: rgba(255, 255, 255, 0.03);
  }

  .status-pill.live .dot { background: #37c07f; }
  .status-pill.connecting .dot,
  .status-pill.retrying .dot { background: #ffb84d; }
  .status-pill.offline .dot { background: #ef5350; }
  .status-pill.idle .dot,
  .status-pill.polling .dot { background: var(--accent); }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.03);
  }

  .status-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    color: var(--fg-faint);
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  .stat-card,
  .panel {
    border: 1px solid var(--line);
    border-radius: 16px;
    background: var(--panel);
    padding: 16px;
  }

  .stat-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 132px;
  }

  .stat-card.accent {
    background: linear-gradient(180deg, rgba(210, 54, 61, 0.12), var(--panel));
  }

  .stat-head,
  .panel-title,
  .metric-row,
  .conn-row,
  .log-meta,
  .container-stats {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .stat-head {
    color: var(--fg-faint);
    font-size: 12px;
  }

  .stat-card strong {
    font-size: 34px;
    letter-spacing: -0.04em;
  }

  .stat-card small,
  .empty-state,
  .panel-title,
  .metric-row span,
  .conn-row span,
  .container-card small {
    color: var(--fg-faint);
  }

  .content-grid {
    display: grid;
    grid-template-columns: 1.6fr 1fr;
    gap: 12px;
  }

  .large {
    min-height: 100%;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .metric-list,
  .conn-list {
    display: grid;
    gap: 10px;
  }

  .metric-row,
  .conn-row {
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }

  .metric-row:last-child,
  .conn-row:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  .metric-row strong,
  .conn-row strong {
    font-weight: 600;
    text-align: right;
  }

  .log-card,
  .container-card {
    padding: 14px;
    border-radius: 14px;
    border: 1px solid var(--line);
    background: var(--panel-lo);
  }

  .log-card p {
    margin: 10px 0 0;
    line-height: 1.5;
  }

  .log-level {
    font-family: var(--font-mono);
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .container-card {
    display: grid;
    gap: 6px;
  }

  .container-stats {
    justify-content: flex-start;
    flex-wrap: wrap;
    color: var(--fg-faint);
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .empty-state {
    padding: 8px 0 2px;
  }

  @media (max-width: 1100px) {
    .stats-grid,
    .content-grid {
      grid-template-columns: 1fr 1fr;
    }

    .hero {
      align-items: flex-start;
      flex-direction: column;
    }

    .hero-status {
      align-items: flex-start;
    }
  }

  @media (max-width: 720px) {
    .stats-grid,
    .content-grid {
      grid-template-columns: 1fr;
    }

    .stat-card strong {
      font-size: 30px;
    }
  }
</style>