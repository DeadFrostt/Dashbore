<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import { prefs } from '../../lib/clientSettings'

  export const animations = true
  
  let data: { enabled: boolean; services: any[] } | null = null
  let error = ''
  let timer: any
  const TILE_COUNT = 14

  async function fetchUptime() {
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
    
    timer = setTimeout(fetchUptime, $prefs.pollingInterval)
  }

  onMount(fetchUptime)
  onDestroy(() => clearTimeout(timer))

  $: filteredServices = data?.services
    ? ($prefs.pinnedMonitors.length > 0
        ? data.services.filter((s) => $prefs.pinnedMonitors.includes(s.name))
        : data.services)
    : []

  function latestStatus(service: any): string {
    const ok = Boolean(service?.results?.[0]?.success)
    return ok ? 'Online' : 'Offline'
  }

  function latestLatency(service: any): string {
    const raw = service?.results?.[0]?.duration
    const ms = Math.round((Number(raw) || 0) / 1000000)
    return `${ms}ms`
  }

  function uptimePct(results: any[]): string {
    if (!results?.length) return '0%'
    const good = results.filter((r) => r.success).length
    return `${Math.round((good / results.length) * 100)}%`
  }

  function compactTiles(results: any[]) {
    const list = Array.isArray(results) ? [...results].reverse().slice(0, TILE_COUNT) : []
    return list
  }
</script>

<div class="uptime-card">
  {#if !data}
    <div class="empty">
      <p>Loading service uptime...</p>
    </div>
  {:else if !data.enabled}
    <div class="empty">
      <p>Service uptime disabled</p>
      <p class="sub">Configure your Gatus URL in <strong>Settings</strong></p>
    </div>
  {:else if error}
    <div class="empty error">
      <p>{error}</p>
    </div>
  {:else if filteredServices.length === 0}
    <div class="empty">
      <p>No uptime services available</p>
    </div>
  {:else}
    <div class="groups">
      <div class="svc-row hdr">
        <span />
        <span>App</span>
        <span>Tiles</span>
        <span style="text-align:right">Latency</span>
        <span style="text-align:right">Status</span>
      </div>
      {#each filteredServices as s (s.name)}
        <div class="svc-row">
          <span
            class="status-dot"
            class:on={s.results?.[0]?.success}
            class:bad={!s.results?.[0]?.success}
            class:pulse={s.results?.[0]?.success && $prefs.animations}
          />
          <div class="nm">
            <span class="lbl">{s.name}</span>
            <span class="meta mono">{uptimePct(s.results || [])} uptime{s.group ? ` · ${s.group}` : ''}</span>
          </div>
          <div class="tiles" aria-label="Recent checks">
            {#if compactTiles(s.results).length > 0}
              {#each compactTiles(s.results) as r, i (i)}
                <span class="tile" class:ok={r.success} class:fail={!r.success} title={r.success ? 'OK' : 'Fail'} />
              {/each}
            {:else}
              <span class="mono no-data">No checks</span>
            {/if}
          </div>
          <span class="m">{latestLatency(s)}</span>
          <span class="m" class:good={latestStatus(s) === 'Online'} class:bad-txt={latestStatus(s) === 'Offline'}>
            {latestStatus(s)}
          </span>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .uptime-card {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
    min-height: 0;
  }

  .empty {
    padding: 30px 20px;
    text-align: center;
    color: var(--fg-mute);
    font-size: 13px;
  }

  .sub {
    font-size: 11px;
    margin-top: 6px;
    font-family: var(--font-mono);
    color: var(--fg-faint);
    line-height: 1.6;
  }

  .error { color: var(--bad); }

  .groups {
    display: flex;
    flex-direction: column;
    gap: 0;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .hdr {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--fg-faint);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    padding: 7px 4px;
    border-bottom: 1px solid var(--line-soft);
  }

  .svc-row {
    display: grid;
    grid-template-columns: 14px minmax(0, 1.2fr) minmax(96px, 1fr) 62px 66px;
    gap: 12px;
    align-items: center;
    font-size: 12.5px;
    padding: 7px 4px;
    border-bottom: 1px solid var(--line-soft);
  }

  .svc-row:last-child { border-bottom: 0; }

  .status-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--fg-faint);
    flex: none;
  }

  .status-dot.on  { background: var(--good); box-shadow: 0 0 6px color-mix(in oklab, var(--good), transparent 40%); }
  .status-dot.bad { background: var(--bad);  box-shadow: 0 0 6px color-mix(in oklab, var(--bad), transparent 40%); }

  .status-dot.pulse {
    animation: pulse 2s infinite ease-in-out;
  }

  @keyframes pulse {
    0% { opacity: 0.78; }
    50% { opacity: 1; }
    100% { opacity: 0.78; }
  }

  .nm {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .lbl {
    color: var(--fg);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .meta {
    font-size: 11px;
    color: var(--fg-mute);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tiles {
    display: flex;
    align-items: center;
    gap: 3px;
    min-height: 10px;
  }

  .tile {
    width: 5px;
    height: 9px;
    border-radius: 2px;
    opacity: 0.92;
    border: 1px solid transparent;
  }

  .tile.ok {
    background: color-mix(in oklab, var(--good), #000 18%);
    border-color: color-mix(in oklab, var(--good), transparent 55%);
  }

  .tile.fail {
    background: color-mix(in oklab, var(--bad), #000 20%);
    border-color: color-mix(in oklab, var(--bad), transparent 55%);
  }

  .m {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--fg-dim);
    font-size: 11.5px;
    text-align: right;
  }

  .good { color: var(--good); }
  .bad-txt { color: var(--bad); }

  .mono { font-family: var(--font-mono); }
  .no-data {
    color: var(--fg-faint);
    font-size: 10px;
  }

  .groups::-webkit-scrollbar { width: 8px; }
  .groups::-webkit-scrollbar-thumb {
    background: var(--line-hi);
    border-radius: 8px;
  }

  @media (max-width: 820px) {
    .svc-row {
      grid-template-columns: 14px minmax(0, 1fr) 76px 58px;
    }

    .hdr span:nth-child(3),
    .svc-row .tiles {
      display: none;
    }

    .hdr span:nth-child(4),
    .hdr span:nth-child(5) {
      text-align: right;
    }
  }
</style>
