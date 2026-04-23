<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import { Globe, RefreshCw, Star } from 'lucide-svelte'
  import { prefs } from '../../lib/clientSettings'

  export let animations = true
  export let pollingInterval = 15000

  let data: { enabled: boolean; services: any[] } | null = null
  let error = ''
  let timer: any
  let loading = false

  async function fetchGatus() {
    loading = true
    try {
      const res = await fetch('/api/gatus')
      if (res.ok) {
        data = await res.json()
        error = ''
      } else {
        error = 'Failed to fetch Gatus data'
      }
    } catch (e: any) {
      error = e.message
    }
    loading = false
    timer = setTimeout(fetchGatus, pollingInterval)
  }

  onMount(fetchGatus)
  onDestroy(() => clearTimeout(timer))
  
  $: grouped = data?.services ? data.services.reduce((acc: any, s: any) => {
    const g = s.group || 'Services'
    if (!acc[g]) acc[g] = []
    acc[g].push(s)
    return acc
  }, {}) : {}

  function togglePin(name: string) {
    const current = new Set($prefs.pinnedMonitors)
    if (current.has(name)) {
      current.delete(name)
    } else {
      current.add(name)
    }
    prefs.patch({ pinnedMonitors: Array.from(current) })
  }

  function getUptime(results: any[]) {
    if (!results || results.length === 0) return 0
    const successful = results.filter((r) => r.success).length
    return Math.round((successful / results.length) * 100)
  }
</script>

<div class="page">
  <div class="page-header">
    <div class="page-title"><Globe size={16} /><span>Monitors</span></div>
    <div class="controls">
      {#if loading}<RefreshCw size={14} class="spin" />{/if}
    </div>
  </div>

  {#if !data && !error}
    <div class="empty">Loading monitors...</div>
  {:else if error}
    <div class="empty error">{error}</div>
  {:else if !data.enabled}
    <div class="empty">
      <p>Service uptime disabled</p>
      <p class="sub">Configure your Gatus URL in <strong>Settings</strong></p>
    </div>
  {:else}
    <div class="monitor-grid">
      {#each Object.entries(grouped) as [groupName, services]}
        <div class="group-card">
          <div class="group-header">{groupName}</div>
          <div class="service-list">
            {#each services as s (s.name)}
               <div class="service-row">
                 
                 <!-- Identity & Uptime -->
                 <div class="svc-main">
                   <div class="dot" class:success={s.results?.[0]?.success} class:pulse={s.results?.[0]?.success && animations}></div>
                   <div class="svc-info">
                     <div class="name">{s.name}</div>
                     <div class="uptime-pct">
                       {getUptime(s.results)}% recorded uptime
                     </div>
                   </div>
                 </div>

                 <!-- Historical Sparkline (reversed so right-most is newest) -->
                 <div class="sparkline">
                   {#if s.results && s.results.length > 0}
                     {#each [...s.results].reverse() as r}
                       <div class="block" class:success={r.success} title="Status: {r.status} • {Math.round(r.duration / 1000000)}ms {r.errors?.length ? `\nErrors: ${r.errors.join(', ')}` : ''}"></div>
                     {/each}
                   {:else}
                     <div class="no-history">No history</div>
                   {/if}
                 </div>

                 <!-- Metric & Pin Action -->
                 <div class="actions">
                   <div class="duration">{Math.round((s.results?.[0]?.duration || 0) / 1000000)}ms</div>
                   <button class="pin-btn" class:active={$prefs.pinnedMonitors.includes(s.name)} on:click={() => togglePin(s.name)} title="Pin to overview dashboard">
                     <Star size={14} />
                   </button>
                 </div>

               </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .page {
    display: flex; flex-direction: column;
  }

  .page-header {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid var(--line);
    flex-shrink: 0;
  }

  .page-title {
    display: flex; align-items: center; gap: 9px;
    font-size: 15px; font-weight: 600; letter-spacing: -0.01em;
  }

  .controls { display: flex; align-items: center; gap: 12px; color: var(--fg-mute); }
  :global(.spin) { animation: spin 1s linear infinite; }
  @keyframes spin { 100% { transform: rotate(360deg); } }

  .empty {
    text-align: center; color: var(--fg-mute); font-size: 13px; margin-top: 40px;
  }
  .sub {
    font-size: 11px; margin-top: 6px; font-family: var(--font-mono); color: var(--fg-faint); line-height: 1.6;
  }
  .error { color: var(--bad); }

  .monitor-grid {
    display: flex; flex-direction: column; gap: 20px;
    padding-bottom: 40px;
  }

  .group-card {
    background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius); overflow: hidden;
    display: flex; flex-direction: column;
  }

  .group-header {
    background: var(--panel-lo); border-bottom: 1px solid var(--line);
    padding: 10px 14px; font-family: var(--font-mono); font-size: 10.5px;
    color: var(--fg-faint); text-transform: uppercase; letter-spacing: 0.1em;
  }

  .service-list {
    display: flex; flex-direction: column;
  }

  .service-row {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 12px 14px; border-bottom: 1px solid var(--line-soft);
  }
  .service-row:last-child { border-bottom: none; }

  /* Identity Column */
  .svc-main {
    display: flex; align-items: center; gap: 12px;
    width: 280px; flex-shrink: 0;
  }

  .dot {
    width: 8px; height: 8px; border-radius: 50%; background: var(--bad); flex-shrink: 0;
    box-shadow: 0 0 5px color-mix(in oklab, var(--bad), transparent 50%);
  }
  .dot.success { 
    background: var(--good); 
    box-shadow: 0 0 5px color-mix(in oklab, var(--good), transparent 50%);
  }
  .dot.pulse { animation: pulse 2s infinite ease-in-out; }
  @keyframes pulse {
    0% { opacity: 0.8; box-shadow: 0 0 2px color-mix(in oklab, var(--good), transparent 80%); }
    50% { opacity: 1; box-shadow: 0 0 8px color-mix(in oklab, var(--good), transparent 30%); }
    100% { opacity: 0.8; box-shadow: 0 0 2px color-mix(in oklab, var(--good), transparent 80%); }
  }

  .svc-info { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .name { font-size: 13.5px; color: var(--fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
  .uptime-pct { font-family: var(--font-mono); font-size: 10.5px; color: var(--fg-mute); }

  /* Sparkline History Column */
  .sparkline {
    display: flex; align-items: center; gap: 4px;
    flex: 1; justify-content: flex-end; padding-right: 12px;
  }
  .block {
    width: 8px; height: 22px; border-radius: 3px;
    background: var(--bad); transition: opacity 0.2s, transform 0.2s;
    cursor: crosshair;
  }
  .block.success { background: var(--good); opacity: 0.8; }
  .block:hover { opacity: 1; transform: scaleY(1.15); }
  .no-history { font-family: var(--font-mono); font-size: 11px; color: var(--fg-faint); }

  /* Actions column */
  .actions {
    display: flex; align-items: center; gap: 16px; flex-shrink: 0;
    width: 100px; justify-content: flex-end;
  }
  .duration { font-family: var(--font-mono); font-size: 12.5px; color: var(--fg-dim); text-align: right; }

  .pin-btn {
    background: color-mix(in oklab, var(--panel-hi), transparent 50%); 
    border: 1px solid var(--line-soft); cursor: pointer; color: var(--fg-faint);
    padding: 6px; border-radius: 6px; transition: color var(--t), background var(--t), border-color var(--t);
    flex-shrink: 0;
  }
  .pin-btn:hover { background: var(--panel-hi); color: var(--fg-dim); border-color: var(--line) }
  .pin-btn.active { color: var(--accent); border-color: color-mix(in oklab, var(--accent), transparent 60%); background: var(--accent-soft); }
</style>
