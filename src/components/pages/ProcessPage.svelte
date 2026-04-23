<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import { Cpu, RefreshCw, Search, X, ArrowUp, ArrowDown } from 'lucide-svelte'
  import { activeAgentId } from '../../lib/store'

  interface ProcessInfo {
    pid: number; name: string; user: string; state: string
    cpuPercent: number; memPercent: number; memRssMiB: number
  }

  let processes: ProcessInfo[] = []
  let loading = true
  let error: string | null = null
  let search = ''
  let sortBy: 'cpu' | 'mem' = 'cpu'
  let limit = 30
  let timer: ReturnType<typeof setInterval>

  async function fetchProcesses() {
    const id = $activeAgentId
    if (!id) { loading = false; return }
    loading = true; error = null
    try {
      const res = await fetch(`/api/agents/${id}/processes?n=${limit}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      processes = data.processes ?? []
    } catch (e: any) {
      error = e.message
    } finally {
      loading = false
    }
  }

  $: filtered = processes
    .filter(p => {
      if (!search) return true
      const q = search.toLowerCase()
      return p.name.toLowerCase().includes(q) || p.user.toLowerCase().includes(q)
    })
    .sort((a, b) => sortBy === 'cpu' ? b.cpuPercent - a.cpuPercent : b.memRssMiB - a.memRssMiB)

  // State colour + label
  function stateColor(s: string) {
    const c = s[0]
    if (c === 'R') return 'var(--good)'
    if (c === 'D') return 'var(--warn)'
    if (c === 'Z') return 'var(--bad)'
    return 'var(--fg-faint)'
  }
  function stateLabel(s: string) {
    const map: Record<string, string> = { R: 'run', S: 'sleep', D: 'disk-wait', Z: 'zombie', T: 'stop', I: 'idle' }
    return map[s[0]] ?? s
  }

  function fmtMiB(n: number) {
    if (n >= 1024) return (n / 1024).toFixed(1) + ' GiB'
    return n.toFixed(0) + ' MiB'
  }

  // bar width capped at 100%
  const maxCpu = 100

  activeAgentId.subscribe(() => fetchProcesses())

  onMount(() => {
    fetchProcesses()
    timer = setInterval(fetchProcesses, 15_000)
  })
  onDestroy(() => clearInterval(timer))
</script>

<div class="proc-page">
  <div class="page-header">
    <div class="page-title">
      <Cpu size={16} />
      <span>Processes</span>
    </div>

    <div class="controls">
      <!-- Search -->
      <div class="search-wrap">
        <span class="search-icon"><Search size={12} /></span>
        <input class="search-input" placeholder="filter by name or user…" bind:value={search} />
        {#if search}
          <button class="clear-btn" on:click={() => (search = '')}><X size={11} /></button>
        {/if}
      </div>

      <!-- Sort toggle -->
      <div class="seg">
        <button class:on={sortBy === 'cpu'} on:click={() => (sortBy = 'cpu')}>CPU</button>
        <button class:on={sortBy === 'mem'} on:click={() => (sortBy = 'mem')}>MEM</button>
      </div>

      <!-- Limit picker -->
      <select class="n-select" bind:value={limit} on:change={fetchProcesses}>
        <option value={20}>Top 20</option>
        <option value={30}>Top 30</option>
        <option value={50}>Top 50</option>
      </select>

      <!-- Refresh -->
      <button class="icon-btn" on:click={fetchProcesses} title="Refresh">
        <span class:spin={loading} style="display:contents"><RefreshCw size={13} /></span>
      </button>
    </div>
  </div>

  <!-- Count bar -->
  <div class="status-bar">
    {#if !loading}
      <span class="mono">{filtered.length} / {processes.length} processes · refreshes every 15 s</span>
    {/if}
  </div>

  {#if !$activeAgentId}
    <div class="empty">No agent connected</div>
  {:else if loading && !processes.length}
    <!-- Skeleton -->
    <div class="table-wrap">
      <div class="table-hdr"><span/><span>Process</span><span>User</span><span>State</span><span>CPU</span><span>Memory</span></div>
      {#each Array(12) as _}
        <div class="skel-row" />
      {/each}
    </div>
  {:else if error}
    <div class="empty" style="color:var(--bad)">{error}</div>
  {:else if !filtered.length}
    <div class="empty">No matching processes</div>
  {:else}
    <div class="table-wrap">
      <!-- Header -->
      <div class="table-hdr mono">
        <span>PID</span>
        <span>Process</span>
        <span>User</span>
        <span>State</span>
        <span class:sort-active={sortBy === 'cpu'} on:click={() => (sortBy = 'cpu')} role="button" tabindex="0" on:keydown>
          CPU {#if sortBy === 'cpu'}<ArrowDown size={10} />{/if}
        </span>
        <span class:sort-active={sortBy === 'mem'} on:click={() => (sortBy = 'mem')} role="button" tabindex="0" on:keydown>
          MEM {#if sortBy === 'mem'}<ArrowDown size={10} />{/if}
        </span>
      </div>

      <!-- Rows -->
      {#each filtered as p (p.pid)}
        <div class="proc-row">
          <span class="mono pid">{p.pid}</span>

          <div class="name-cell">
            <span class="proc-name" title={p.name}>{p.name}</span>
          </div>

          <span class="mono user" title={p.user}>{p.user}</span>

          <span class="state-badge" style="color:{stateColor(p.state)}">{stateLabel(p.state)}</span>

          <!-- CPU column with inline bar -->
          <div class="meter-cell">
            <span class="mono mval">{p.cpuPercent.toFixed(1)}%</span>
            <div class="mini-bar">
              <div
                class="mini-fill"
                style="width:{Math.min(p.cpuPercent, maxCpu)}%;
                       background:{p.cpuPercent > 80 ? 'var(--bad)' : p.cpuPercent > 50 ? 'var(--warn)' : 'var(--accent)'}"
              />
            </div>
          </div>

          <!-- MEM column with inline bar -->
          <div class="meter-cell">
            <span class="mono mval">{fmtMiB(p.memRssMiB)}</span>
            <div class="mini-bar">
              <div
                class="mini-fill"
                style="width:{Math.min(p.memPercent * 3, 100)}%;
                       background:{p.memPercent > 20 ? 'var(--bad)' : p.memPercent > 10 ? 'var(--warn)' : 'var(--good)'}"
              />
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .proc-page { display: flex; flex-direction: column; height: calc(100vh - 56px - 2 * var(--pad) - 40px); }

  .page-header {
    display: flex; align-items: center; justify-content: space-between;
    gap: 12px; margin-bottom: 10px; flex-shrink: 0; flex-wrap: wrap;
  }

  .page-title {
    display: flex; align-items: center; gap: 9px;
    font-size: 15px; font-weight: 600; letter-spacing: -0.01em; flex-shrink: 0;
  }

  .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

  /* Search */
  .search-wrap { position: relative; display: flex; align-items: center; }
  .search-icon { position: absolute; left: 8px; color: var(--fg-faint); pointer-events: none; display: flex; align-items: center; }
  .search-input {
    background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius-sm); color: var(--fg);
    font-family: var(--font-mono); font-size: 11.5px;
    padding: 5px 28px 5px 26px; width: 200px; outline: none;
    transition: border-color var(--t);
  }
  .search-input:focus { border-color: var(--line-hi); }
  .search-input::placeholder { color: var(--fg-faint); }
  .clear-btn { position: absolute; right: 6px; color: var(--fg-mute); display: grid; place-items: center; }
  .clear-btn:hover { color: var(--fg); }

  /* Sort seg */
  .seg { display: flex; background: var(--panel-lo); border: 1px solid var(--line); border-radius: 7px; padding: 2px; }
  .seg button { padding: 4px 12px; font-size: 11.5px; color: var(--fg-mute); border-radius: 5px; font-family: var(--font-mono); background: none; border: none; cursor: pointer; transition: background var(--t), color var(--t); }
  .seg button.on { background: var(--panel-hi); color: var(--fg); }

  /* Select */
  .n-select {
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius-sm);
    color: var(--fg-dim); font-family: var(--font-mono); font-size: 11.5px;
    padding: 4px 8px; outline: none; cursor: pointer; transition: border-color var(--t);
  }
  .n-select:focus { border-color: var(--line-hi); }

  /* Icon button */
  .icon-btn {
    display: grid; place-items: center; width: 28px; height: 28px;
    border-radius: var(--radius-sm); color: var(--fg-mute);
    border: 1px solid var(--line); background: var(--panel);
    transition: color var(--t), border-color var(--t);
  }
  .icon-btn:hover { color: var(--fg); border-color: var(--line-hi); }
  .spin { animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  /* Status */
  .status-bar {
    font-family: var(--font-mono); font-size: 10.5px; color: var(--fg-faint);
    padding: 0 2px 6px; flex-shrink: 0;
  }

  /* Table */
  .table-wrap {
    flex: 1; overflow-y: auto;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
  }
  .table-wrap::-webkit-scrollbar { width: 6px; }
  .table-wrap::-webkit-scrollbar-thumb { background: var(--panel-hi); border-radius: 4px; }
  .table-wrap::-webkit-scrollbar-thumb:hover { background: var(--line-hi); }

  /* Header */
  .table-hdr {
    display: grid;
    grid-template-columns: 52px minmax(0,1fr) 80px 72px 140px 140px;
    gap: 10px; padding: 8px 12px;
    font-size: 10px; color: var(--fg-faint);
    text-transform: uppercase; letter-spacing: 0.08em;
    border-bottom: 1px solid var(--line);
    background: var(--panel-lo);
    position: sticky; top: 0; z-index: 1;
  }
  .table-hdr span[role] { cursor: pointer; display: flex; align-items: center; gap: 4px; user-select: none; }
  .table-hdr .sort-active { color: var(--accent); }

  /* Process row */
  .proc-row {
    display: grid;
    grid-template-columns: 52px minmax(0,1fr) 80px 72px 140px 140px;
    gap: 10px; padding: 7px 12px;
    border-bottom: 1px solid var(--line-soft);
    align-items: center;
    transition: background var(--t);
  }
  .proc-row:last-child { border-bottom: none; }
  .proc-row:hover { background: rgba(255,255,255,0.025); }

  .pid { font-size: 11px; color: var(--fg-faint); }

  .name-cell { min-width: 0; }
  .proc-name { font-size: 12.5px; color: var(--fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }

  .user { font-size: 11px; color: var(--fg-mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .state-badge {
    font-family: var(--font-mono); font-size: 10px;
    text-transform: uppercase; letter-spacing: 0.06em;
  }

  /* Meter (value + bar) */
  .meter-cell { display: flex; align-items: center; gap: 7px; }
  .mval { font-size: 11.5px; color: var(--fg-dim); font-variant-numeric: tabular-nums; width: 48px; text-align: right; flex-shrink: 0; }
  .mini-bar { flex: 1; height: 3px; background: var(--panel-hi); border-radius: 2px; overflow: hidden; }
  .mini-fill { height: 100%; border-radius: 2px; transition: width 300ms var(--t); }

  /* Skeleton */
  .skel-row { height: 34px; margin: 2px 8px; border-radius: 3px; background: var(--panel-hi); animation: shimmer 1.4s ease-in-out infinite; }
  @keyframes shimmer { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }

  /* Empty */
  .empty { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--fg-mute); font-family: var(--font-mono); font-size: 12px; }

  .mono { font-family: var(--font-mono); }

  @media (max-width: 820px) {
    .table-hdr, .proc-row { grid-template-columns: 48px minmax(0,1fr) 70px 120px; }
    .table-hdr :nth-child(3), .proc-row :nth-child(3),
    .table-hdr :nth-child(4), .proc-row :nth-child(4) { display: none; }
  }
</style>
