<script lang="ts">
  import { Search, Wrench, Bell, LogOut, Grid } from 'lucide-svelte'
  import { onMount, onDestroy } from 'svelte'
  import { prefs } from '../lib/clientSettings'
  import { connection } from '../lib/store'

  export let tweaksOpen = false
  export let page = 'overview'
  export let onTweaks: () => void = () => {}
  export let onNavigate: (page: string) => void = () => {}
  export let sessionUser: { name: string; email: string } | null = null
  export let signOut: () => void = () => {}

  let time = ''
  let clockTimer: ReturnType<typeof setInterval>

  interface FiringAlert {
    id: string; name: string; state: { status: string; lastValue: number; agentName: string; firedAt: string | null }
    metric: string; threshold: number; operator: string
  }
  let firingAlerts: FiringAlert[] = []
  let bellOpen = false
  let cardsOpen = false
  let alertTimer: ReturnType<typeof setInterval>

  const overviewCards = [
    { id: 'system', title: 'System load' },
    { id: 'network', title: 'Network' },
    { id: 'docker', title: 'Docker containers' },
    { id: 'uptime', title: 'Service uptime' },
    { id: 'tailscale', title: 'Tailscale' },
    { id: 'logs', title: 'Journal logs' },
  ]

  $: hidden = new Set($prefs.hiddenCards ?? [])
  $: conn = $connection
  $: connLabel = conn.mode === 'live'
    ? `LIVE ${conn.transport.toUpperCase()}`
    : conn.mode === 'retrying'
      ? `RETRY ${Math.ceil(conn.nextRetryMs / 1000)}s`
      : conn.mode === 'polling'
        ? 'POLLING'
        : conn.mode === 'connecting'
          ? 'CONNECTING'
          : conn.mode.toUpperCase()

  const UNITS: Record<string, string> = {
    cpu: '%', memory: '%', disk: '%', net_rx: ' Mb/s', net_tx: ' Mb/s', agent_down: ''
  }
  const LABELS: Record<string, string> = {
    cpu: 'CPU', memory: 'Memory', disk: 'Disk',
    net_rx: 'Net RX', net_tx: 'Net TX', agent_down: 'Agent Down'
  }

  async function fetchAlerts() {
    try {
      const res = await fetch('/api/alerts/rules')
      if (!res.ok) return
      const rules: any[] = await res.json()
      firingAlerts = rules.filter(r => r.state?.status === 'firing')
    } catch {}
  }

  function relativeTime(iso: string | null): string {
    if (!iso) return ''
    const diff = Date.now() - new Date(iso).getTime()
    const m = Math.floor(diff / 60000)
    const h = Math.floor(m / 60)
    if (h > 0) return `${h}h ago`
    if (m > 0) return `${m}m ago`
    return 'just now'
  }

  function closeBell() { bellOpen = false }
  function closeCards() { cardsOpen = false }

  function toggleCardVisibility(id: string) {
    const next = new Set($prefs.hiddenCards ?? [])
    if (next.has(id)) {
      next.delete(id)
    } else {
      if (next.size >= overviewCards.length - 1) return
      next.add(id)
    }
    prefs.patch({ hiddenCards: Array.from(next) })
  }

  function showAllCards() {
    prefs.patch({ hiddenCards: [] })
  }

  function handleClickOutside(e: MouseEvent) {
    const target = e.target as HTMLElement
    if (bellOpen && !target.closest('.bell-wrap')) closeBell()
    if (cardsOpen && !target.closest('.cards-wrap')) closeCards()
  }

  onMount(() => {
    const updateTime = () => {
      const now = new Date()
      time = [now.getHours(), now.getMinutes(), now.getSeconds()]
        .map(n => String(n).padStart(2, '0')).join(':')
    }
    updateTime()
    clockTimer = setInterval(updateTime, 1000)

    fetchAlerts()
    alertTimer = setInterval(fetchAlerts, 30_000)

    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  })

  onDestroy(() => {
    clearInterval(clockTimer)
    clearInterval(alertTimer)
  })
</script>

<header class="topbar">
  <div class="crumbs">
    <button class="crumb-link mute" on:click={() => onNavigate('overview')}>home</button>
    <span class="sep">/</span>
    <span class="host">shiganshina</span>
    <span class="sep">/</span>
    <span class="mute">{page}</span>
    <span class="tag">v1.0.0</span>
  </div>

  <div class="topbar-spacer" />

  <div class="search">
    <Search size={13} />
    <span>Search services, VMs, logs…</span>
    <kbd>⌘K</kbd>
  </div>

  <div class="conn-chip" class:live={conn.mode === 'live'} class:retry={conn.mode === 'retrying'} title={conn.lastError ?? 'Connection status'}>
    <span class="conn-dot" />
    <span class="mono">{connLabel}</span>
  </div>

  <div class="bell-wrap">
    <button
      class="icon-btn"
      class:on={bellOpen}
      class:firing={firingAlerts.length > 0 && !bellOpen}
      title="Alerts"
      on:click|stopPropagation={() => { bellOpen = !bellOpen; if (bellOpen) fetchAlerts() }}
    >
      <Bell size={14} />
      {#if firingAlerts.length > 0}
        <span class="badge">{firingAlerts.length}</span>
      {/if}
    </button>

    {#if bellOpen}
      <div class="bell-panel" role="dialog">
        <div class="bell-header">
          {#if firingAlerts.length > 0}
            <span class="bell-title"><span class="firing-dot" /> {firingAlerts.length} alert{firingAlerts.length > 1 ? 's' : ''} firing</span>
          {:else}
            <span class="bell-title all-ok">All clear</span>
          {/if}
        </div>

        {#if firingAlerts.length === 0}
          <div class="bell-empty">No alerts are currently firing.</div>
        {:else}
          <div class="bell-list">
            {#each firingAlerts.slice(0, 6) as a (a.id)}
              <div class="bell-item">
                <div class="bell-item-top">
                  <span class="bell-name">{a.name}</span>
                  {#if a.state.firedAt}
                    <span class="bell-age mono">{relativeTime(a.state.firedAt)}</span>
                  {/if}
                </div>
                <div class="bell-meta mono">
                  <span>{LABELS[a.metric] ?? a.metric}</span>
                  <span class="bull">·</span>
                  <span class="bad-val">{a.state.lastValue.toFixed(1)}{UNITS[a.metric] ?? ''}</span>
                  {#if a.state.agentName}
                    <span class="bull">·</span>
                    <span>{a.state.agentName}</span>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}

        <button
          class="bell-footer"
          on:click={() => { onNavigate('alerts'); closeBell() }}
        >
          View all alerts →
        </button>
      </div>
    {/if}
  </div>

  <div class="cards-wrap">
    <button class="icon-btn" class:on={cardsOpen} title="Cards" on:click|stopPropagation={() => cardsOpen = !cardsOpen}>
      <Grid size={14} />
    </button>

    {#if cardsOpen}
      <div class="cards-panel" role="dialog">
        <div class="cards-header">
          <span class="cards-title">Overview Cards</span>
          <button class="cards-reset" on:click={showAllCards}>Show all</button>
        </div>
        <div class="cards-list">
          {#each overviewCards as c (c.id)}
            <button class="cards-item" on:click={() => toggleCardVisibility(c.id)}>
              <span class="cards-name">{c.title}</span>
              <span class="cards-state" class:on={!hidden.has(c.id)}>{hidden.has(c.id) ? 'Hidden' : 'Visible'}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <button class="icon-btn" class:on={tweaksOpen} title="Tweaks" on:click={onTweaks}>
    <Wrench size={14} />
  </button>

  <div style="border-left: 1px solid var(--line); height: 22px; margin: 0 4px" />
  <div class="mono tnum" style="font-size: 12px; color: var(--fg-dim)">{time}</div>

  {#if sessionUser}
    <div style="border-left: 1px solid var(--line); height: 22px; margin: 0 4px" />
    <div class="user-chip">
      <span class="user-avatar">{(sessionUser.name || sessionUser.email)[0].toUpperCase()}</span>
      <span class="user-name">{sessionUser.name || sessionUser.email}</span>
    </div>
    <button class="icon-btn" title="Sign out" on:click={signOut}>
      <LogOut size={14} />
    </button>
  {/if}
</header>

<style>
  .topbar {
    grid-row: 1; grid-column: 2;
    border-bottom: 1px solid var(--line);
    display: flex; align-items: center; gap: 14px; padding: 0 18px;
    background: linear-gradient(180deg, rgba(255,255,255,0.01), transparent 60%), var(--bg);
  }

  .crumbs { display: flex; align-items: center; gap: 8px; font-size: 13px; }
  .sep   { color: var(--fg-faint); }
  .host  { color: var(--fg); font-weight: 500; }
  .mute  { color: var(--fg-dim); }
  .tag {
    font-family: var(--font-mono); font-size: 11px; color: var(--fg-mute);
    padding: 2px 7px; border: 1px solid var(--line); border-radius: 999px;
  }
  .crumb-link {
    background: none; border: none; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; transition: color var(--t);
  }
  .crumb-link:hover { color: var(--fg); }
  .topbar-spacer { flex: 1; }

  .search {
    display: flex; align-items: center; gap: 8px;
    background: var(--panel); border: 1px solid var(--line);
    padding: 6px 10px; border-radius: var(--radius-sm);
    width: 280px; color: var(--fg-mute); font-size: 12.5px;
    transition: border-color var(--t), background var(--t);
  }
  .search:hover { border-color: var(--line-hi); }
  .search kbd {
    font-family: var(--font-mono); font-size: 10.5px; color: var(--fg-mute);
    padding: 1px 5px; border: 1px solid var(--line); border-radius: 4px; margin-left: auto;
  }

  .conn-chip {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 9px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--panel);
    color: var(--fg-mute);
    font-size: 10.5px;
  }

  .conn-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--warn);
    box-shadow: 0 0 4px color-mix(in oklab, var(--warn), transparent 40%);
  }

  .conn-chip.live {
    color: var(--good);
    border-color: color-mix(in oklab, var(--good), transparent 70%);
  }

  .conn-chip.live .conn-dot {
    background: var(--good);
    box-shadow: 0 0 6px color-mix(in oklab, var(--good), transparent 40%);
  }

  .conn-chip.retry {
    color: var(--warn);
    border-color: color-mix(in oklab, var(--warn), transparent 70%);
  }

  /* Icon button */
  .icon-btn {
    width: 30px; height: 30px; border-radius: var(--radius-sm);
    display: grid; place-items: center; color: var(--fg-dim);
    border: 1px solid transparent; background: none; cursor: pointer; position: relative;
    transition: background var(--t), color var(--t), border-color var(--t);
  }
  .icon-btn:hover { background: var(--panel); color: var(--fg); border-color: var(--line); }
  .icon-btn.on { color: var(--accent); border-color: var(--accent-edge); background: var(--accent-soft); }
  .icon-btn.firing { color: var(--bad); animation: pulse-bell 2s ease-in-out infinite; }

  @keyframes pulse-bell {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.6; }
  }

  /* Badge */
  .badge {
    position: absolute; top: -4px; right: -4px;
    min-width: 16px; height: 16px; padding: 0 4px;
    background: var(--bad); color: #fff;
    font-family: var(--font-mono); font-size: 9px; font-weight: 700;
    border-radius: 999px; display: grid; place-items: center;
    border: 1.5px solid var(--bg);
    animation: badge-pop 0.2s cubic-bezier(.34,1.56,.64,1);
  }
  @keyframes badge-pop { from { transform: scale(0); } to { transform: scale(1); } }

  /* Bell wrap + panel */
  .bell-wrap { position: relative; }
  .cards-wrap { position: relative; }

  .bell-panel {
    position: absolute; top: calc(100% + 10px); right: 0;
    width: 320px; z-index: 200;
    background: rgba(10,10,10,0.96);
    backdrop-filter: blur(16px) saturate(1.2);
    -webkit-backdrop-filter: blur(16px) saturate(1.2);
    border: 1px solid var(--line-hi);
    border-radius: 12px;
    box-shadow: 0 20px 60px rgba(0,0,0,0.7);
    animation: drop-in 150ms cubic-bezier(.2,.7,.2,1);
    overflow: hidden;
  }
  @keyframes drop-in {
    from { opacity: 0; transform: translateY(-6px) scale(0.97); }
    to   { opacity: 1; transform: translateY(0)   scale(1); }
  }

  .bell-header {
    padding: 12px 16px 10px;
    border-bottom: 1px solid var(--line);
    display: flex; align-items: center;
  }
  .bell-title {
    font-size: 12px; font-weight: 600; color: var(--fg);
    display: flex; align-items: center; gap: 7px;
  }
  .bell-title.all-ok { color: var(--good); }

  .firing-dot {
    width: 7px; height: 7px; border-radius: 50%; background: var(--bad);
    box-shadow: 0 0 6px color-mix(in oklab, var(--bad), transparent 30%);
    animation: pulse-dot 1.6s ease-in-out infinite;
    display: inline-block;
  }
  @keyframes pulse-dot { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }

  .bell-empty {
    padding: 20px 16px;
    font-size: 12px; color: var(--fg-mute); font-family: var(--font-mono);
    text-align: center;
  }

  .bell-list { padding: 6px 0; }

  .bell-item {
    padding: 9px 16px;
    border-bottom: 1px solid var(--line-soft);
    transition: background var(--t);
  }
  .bell-item:last-child { border-bottom: none; }
  .bell-item:hover { background: rgba(255,255,255,0.03); }

  .bell-item-top {
    display: flex; justify-content: space-between; align-items: baseline;
    margin-bottom: 4px;
  }
  .bell-name { font-size: 13px; font-weight: 500; color: var(--fg); }
  .bell-age  { font-size: 10px; color: var(--fg-faint); }

  .bell-meta {
    display: flex; align-items: center; gap: 5px;
    font-size: 11px; color: var(--fg-mute);
  }
  .bull { color: var(--fg-faint); }
  .bad-val { color: var(--bad); font-weight: 600; }

  .bell-footer {
    display: flex; align-items: center; justify-content: center;
    width: 100%; padding: 10px 16px;
    font-family: var(--font-mono); font-size: 11px; color: var(--accent);
    border-top: 1px solid var(--line);
    background: var(--panel-lo);
    transition: background var(--t);
  }
  .bell-footer:hover { background: var(--panel-hi); }

  .cards-panel {
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    width: 280px;
    z-index: 200;
    background: rgba(10,10,10,0.96);
    backdrop-filter: blur(16px) saturate(1.2);
    -webkit-backdrop-filter: blur(16px) saturate(1.2);
    border: 1px solid var(--line-hi);
    border-radius: 12px;
    box-shadow: 0 20px 60px rgba(0,0,0,0.7);
    overflow: hidden;
    animation: drop-in 150ms cubic-bezier(.2,.7,.2,1);
  }

  .cards-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 11px 14px;
    border-bottom: 1px solid var(--line);
  }

  .cards-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--fg);
  }

  .cards-reset {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--accent);
    border: 1px solid color-mix(in oklab, var(--accent), transparent 60%);
    background: var(--accent-soft);
    border-radius: 999px;
    padding: 2px 8px;
  }

  .cards-list {
    display: flex;
    flex-direction: column;
    max-height: 260px;
    overflow-y: auto;
  }

  .cards-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 9px 14px;
    border-bottom: 1px solid var(--line-soft);
    transition: background var(--t);
  }

  .cards-item:hover {
    background: rgba(255,255,255,0.03);
  }

  .cards-item:last-child {
    border-bottom: 0;
  }

  .cards-name {
    font-size: 12.5px;
    color: var(--fg-dim);
  }

  .cards-state {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-faint);
  }

  .cards-state.on {
    color: var(--good);
  }

  .mono { font-family: var(--font-mono); font-feature-settings: 'tnum' 1, 'ss01' 1; }
  .tnum { font-variant-numeric: tabular-nums; }

  .user-chip {
    display: flex; align-items: center; gap: 7px;
    padding: 3px 10px 3px 4px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: var(--panel);
  }

  .user-avatar {
    width: 20px; height: 20px; border-radius: 50%;
    background: var(--accent-soft); border: 1px solid var(--accent-edge);
    color: var(--accent); font-size: 10px; font-weight: 700;
    display: grid; place-items: center; flex-shrink: 0;
  }

  .user-name {
    font-size: 11.5px; color: var(--fg-dim);
    max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
</style>
