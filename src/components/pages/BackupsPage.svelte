<script lang="ts">
  import { onMount } from 'svelte'
  import { Archive, Play, ToggleLeft, ToggleRight, RefreshCw, Clock, HardDrive, FileCode } from 'lucide-svelte'

  interface BackupJob {
    id: string
    name: string
    jobType: 'rclone' | 'script'
    sourcePath: string
    destinationPath: string
    scriptPath: string
    cronSchedule: string
    enabled: boolean
    lastRun: string
    lastStatus: string
  }

  let jobs: BackupJob[] = []
  let loading = true
  let error: string | null = null
  let triggering: Set<string> = new Set()
  let toggling: Set<string> = new Set()

  async function fetchJobs() {
    try {
      const res = await fetch('/api/backups/jobs')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      jobs = await res.json()
      jobs = jobs.sort((a, b) => a.name.localeCompare(b.name))
      error = null
    } catch (e: any) {
      error = e.message
    } finally {
      loading = false
    }
  }

  async function trigger(job: BackupJob) {
    triggering = new Set([...triggering, job.id])
    try {
      await fetch(`/api/backups/jobs/${job.id}/trigger`, { method: 'POST' })
    } catch {}
    setTimeout(() => {
      triggering = new Set([...triggering].filter(id => id !== job.id))
    }, 2000)
  }

  async function toggleEnabled(job: BackupJob) {
    toggling = new Set([...toggling, job.id])
    try {
      const updated = { ...job, enabled: !job.enabled }
      const res = await fetch(`/api/backups/jobs/${job.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      })
      if (res.ok) {
        jobs = jobs.map(j => j.id === job.id ? { ...j, enabled: !j.enabled } : j)
      }
    } catch {}
    toggling = new Set([...toggling].filter(id => id !== job.id))
  }

  function statusColor(status: string): string {
    if (!status) return 'var(--fg-faint)'
    if (status.startsWith('Success')) return 'var(--good)'
    if (status.startsWith('Failed')) return 'var(--bad)'
    return 'var(--fg-mute)'
  }

  function formatLastRun(iso: string): string {
    if (!iso || iso.startsWith('0001')) return 'Never'
    const d = new Date(iso)
    const now = new Date()
    const diff = now.getTime() - d.getTime()
    const mins = Math.floor(diff / 60000)
    const hrs = Math.floor(mins / 60)
    const days = Math.floor(hrs / 24)
    if (days > 1) return `${days}d ago`
    if (hrs >= 1) return `${hrs}h ago`
    if (mins >= 1) return `${mins}m ago`
    return 'Just now'
  }

  function formatCron(cron: string): string {
    const c = cron.trim()
    if (c === '0 * * * *') return 'Every hour'
    if (c === '0 0 * * *') return 'Daily at midnight'
    const parts = c.split(/\s+/)
    if (parts.length === 5) {
      const [min, hr, dom, , dow] = parts
      if (dom === '*' && dow === '*') {
        const h = parseInt(hr), m = parseInt(min)
        if (!isNaN(h) && !isNaN(m)) {
          const time = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
          return `Daily at ${time}`
        }
      }
      if (dom.startsWith('*/')) return `Every ${dom.slice(2)}d at ${hr.padStart(2,'0')}:${min.padStart(2,'0')}`
    }
    return c
  }

  $: enabled = jobs.filter(j => j.enabled).length
  $: successCount = jobs.filter(j => j.lastStatus?.startsWith('Success')).length

  onMount(fetchJobs)
</script>

<div class="backups-page">
  <!-- Header -->
  <div class="page-header">
    <div class="page-title">
      <Archive size={16} />
      <span>Backups</span>
    </div>
    <div class="header-stats">
      {#if !loading}
        <span class="stat-chip"><span class="chip-val">{enabled}/{jobs.length}</span> enabled</span>
        <span class="stat-chip good"><span class="chip-val">{successCount}</span> last ok</span>
      {/if}
      <button class="refresh-btn" on:click={fetchJobs} title="Refresh">
        <RefreshCw size={13} />
      </button>
    </div>
  </div>

  {#if loading}
    <div class="jobs-grid">
      {#each [1,2,3,4] as _}
        <div class="job-card skel-card">
          <div class="skel" style="width:60%;height:16px;border-radius:4px" />
          <div class="skel" style="width:40%;height:12px;border-radius:4px;margin-top:8px" />
          <div class="skel" style="width:80%;height:12px;border-radius:4px;margin-top:6px" />
        </div>
      {/each}
    </div>
  {:else if error}
    <div class="empty-state">
      <span class="mono" style="color:var(--bad)">{error}</span>
      <button class="btn-secondary" on:click={fetchJobs}>Retry</button>
    </div>
  {:else if jobs.length === 0}
    <div class="empty-state">
      <Archive size={28} style="color:var(--fg-faint)" />
      <span style="color:var(--fg-mute)">No backup jobs found</span>
    </div>
  {:else}
    <div class="jobs-grid">
      {#each jobs as job (job.id)}
        <div class="job-card" class:disabled={!job.enabled}>
          <div class="job-top">
            <div class="job-name-row">
              <span class="job-name">{job.name}</span>
              <span class="type-badge" class:script={job.jobType === 'script'}>
                {#if job.jobType === 'script'}
                  <FileCode size={10} /> script
                {:else}
                  <HardDrive size={10} /> rclone
                {/if}
              </span>
            </div>
            <button
              class="toggle-btn"
              class:spinning={toggling.has(job.id)}
              on:click={() => toggleEnabled(job)}
              title={job.enabled ? 'Disable' : 'Enable'}
            >
              {#if job.enabled}
                <ToggleRight size={20} style="color:var(--good)" />
              {:else}
                <ToggleLeft size={20} style="color:var(--fg-faint)" />
              {/if}
            </button>
          </div>

          <div class="job-meta">
            <div class="meta-row">
              <Clock size={10} />
              <span class="mono">{formatCron(job.cronSchedule)}</span>
            </div>
            {#if job.jobType === 'script'}
              <div class="meta-row path">
                <FileCode size={10} />
                <span class="mono path-val">{job.scriptPath}</span>
              </div>
            {:else}
              <div class="meta-row path">
                <HardDrive size={10} />
                <span class="mono path-val">{job.sourcePath} → {job.destinationPath}</span>
              </div>
            {/if}
          </div>

          <div class="job-footer">
            <div class="last-run">
              <span class="run-time">{formatLastRun(job.lastRun)}</span>
              {#if job.lastStatus}
                <span class="run-status" style="color:{statusColor(job.lastStatus)}">
                  {job.lastStatus.split(' on ')[0]}
                </span>
              {/if}
            </div>
            <button
              class="trigger-btn"
              class:running={triggering.has(job.id)}
              on:click={() => trigger(job)}
              disabled={triggering.has(job.id)}
              title="Run now"
            >
              <Play size={11} />
              {triggering.has(job.id) ? 'Running…' : 'Run now'}
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .backups-page {
    padding: 0 0 40px;
  }

  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
  }

  .page-title {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--fg);
  }

  .header-stats {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .stat-chip {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--fg-mute);
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 3px 10px;
  }

  .stat-chip.good .chip-val { color: var(--good); }
  .chip-val { color: var(--fg); }

  .refresh-btn {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-sm);
    color: var(--fg-mute);
    transition: color var(--t), background var(--t);
  }
  .refresh-btn:hover { color: var(--fg); background: var(--panel); }

  .jobs-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: var(--gap);
  }

  .job-card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: var(--pad);
    display: flex;
    flex-direction: column;
    gap: 10px;
    transition: border-color var(--t), opacity var(--t);
  }

  .job-card:hover { border-color: var(--line-hi); }
  .job-card.disabled { opacity: 0.55; }

  .skel-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 130px;
  }

  .job-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }

  .job-name-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    min-width: 0;
  }

  .job-name {
    font-size: 14px;
    font-weight: 500;
    color: var(--fg);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .type-badge {
    display: flex;
    align-items: center;
    gap: 4px;
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--fg-mute);
    background: var(--panel-hi);
    border: 1px solid var(--line);
    border-radius: 4px;
    padding: 2px 6px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .type-badge.script { color: var(--accent); border-color: var(--accent-soft); background: var(--accent-soft); }

  .toggle-btn {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    padding: 2px;
    border-radius: 4px;
    transition: opacity var(--t);
  }
  .toggle-btn.spinning { opacity: 0.5; pointer-events: none; }

  .job-meta {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .meta-row {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--fg-faint);
    font-size: 11px;
  }

  .meta-row .mono { color: var(--fg-dim); font-size: 11px; }

  .meta-row.path { align-items: flex-start; }

  .path-val {
    word-break: break-all;
    line-height: 1.4;
    color: var(--fg-mute) !important;
    font-size: 10.5px !important;
  }

  .job-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--line-soft);
    margin-top: auto;
  }

  .last-run {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .run-time {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--fg-mute);
  }

  .run-status {
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .trigger-btn {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    font-size: 11.5px;
    font-family: var(--font-mono);
    color: var(--fg-dim);
    background: var(--panel-hi);
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    transition: color var(--t), border-color var(--t), background var(--t);
    white-space: nowrap;
  }

  .trigger-btn:hover:not(:disabled) {
    color: var(--accent);
    border-color: var(--accent-soft);
    background: var(--accent-soft);
  }

  .trigger-btn.running {
    color: var(--warn);
    border-color: color-mix(in oklab, var(--warn), transparent 70%);
    cursor: default;
  }

  .trigger-btn:disabled { cursor: default; }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 60px 20px;
    color: var(--fg-mute);
    font-size: 13px;
  }

  .btn-secondary {
    padding: 6px 16px;
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--fg-dim);
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    transition: color var(--t), border-color var(--t);
  }
  .btn-secondary:hover { color: var(--fg); border-color: var(--line-hi); }

  .skel {
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }

  @media (max-width: 700px) { .jobs-grid { grid-template-columns: 1fr; } }
</style>
