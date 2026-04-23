<script lang="ts">
  import { ChevronDown, ChevronUp } from 'lucide-svelte'
  import { docker } from '../../lib/store'

  export const animations = true

  const PAGE_SIZE = 7
  let expanded = false
  const ROW_H = 42
  const BUFFER = 8
  let scrollTop = 0
  let viewportH = 0

  function handleScroll(e: Event) {
    scrollTop = (e.currentTarget as HTMLDivElement).scrollTop
  }

  $: d = $docker.data
  $: loading = $docker.loading && !d
  $: err = $docker.error
  $: allRows = d ? (expanded ? d.containers : d.containers.slice(0, PAGE_SIZE)) : []
  $: hidden = d ? Math.max(0, d.containers.length - PAGE_SIZE) : 0
  $: start = Math.max(0, Math.floor(scrollTop / ROW_H) - BUFFER)
  $: end = Math.min(allRows.length, start + Math.ceil(viewportH / ROW_H) + BUFFER * 2)
  $: visible = allRows.slice(start, end)
  $: padTop = start * ROW_H
  $: padBottom = Math.max(0, (allRows.length - end) * ROW_H)
</script>

{#if loading}
  <div class="skel-list">
    {#each Array(4) as _}
      <div class="skel-row" />
    {/each}
  </div>
{:else if err}
  <div class="empty">
    <p style="color:var(--bad)">Docker unavailable</p>
    <p style="font-size:11px;margin-top:4px">{err}</p>
  </div>
{:else if !d || d.containers.length === 0}
  <div class="empty">
    <p>No containers found</p>
  </div>
{:else}
  <div class="docker-list" on:scroll={handleScroll} bind:clientHeight={viewportH}>
    <div class="svc-row hdr">
      <span />
      <span>Container</span>
      <span style="text-align:right">CPU</span>
      <span style="text-align:right">MEM</span>
      <span style="text-align:right">Status</span>
      <span />
    </div>
    <div style={`height:${padTop}px`} />
    {#each visible as c (c.id)}
      <div class="svc-row">
        <span
          class="status-dot"
          class:on={c.status === 'running'}
          class:bad={c.status === 'dead'}
          class:warn={c.status === 'paused' || c.status === 'restarting'}
        />
        <div class="nm">
          <span class="lbl">{c.name}</span>
          <span class="img">{c.image}</span>
        </div>
        <span class="m">{c.status === 'running' ? c.cpuPercent.toFixed(1) + '%' : '—'}</span>
        <span class="m">{c.status === 'running' ? c.memUsedMiB.toFixed(0) + ' MiB' : '—'}</span>
        <span class="m">{c.uptime}</span>
        <button class="kebab">···</button>
      </div>
    {/each}
    <div style={`height:${padBottom}px`} />

    {#if hidden > 0}
      <button class="expand-btn" on:click={() => (expanded = !expanded)}>
        {#if expanded}
          <ChevronUp size={12} />
          <span>Show less</span>
        {:else}
          <ChevronDown size={12} />
          <span>Show {hidden} more container{hidden === 1 ? '' : 's'}</span>
        {/if}
      </button>
    {/if}
  </div>
{/if}

<style>
  .docker-list {
    height: 100%;
    min-height: 0;
    overflow-y: auto;
  }

  .docker-list::-webkit-scrollbar { width: 8px; }
  .docker-list::-webkit-scrollbar-thumb {
    background: var(--line-hi);
    border-radius: 8px;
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
    grid-template-columns: 14px minmax(0,1.4fr) 70px 90px 80px 22px;
    gap: 12px;
    align-items: center;
    font-size: 12.5px;
    padding: 7px 4px;
    border-bottom: 1px solid var(--line-soft);
  }

  .svc-row:last-of-type { border-bottom: 0; }

  .status-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--fg-faint);
    flex: none;
  }

  .status-dot.on  { background: var(--good); box-shadow: 0 0 6px color-mix(in oklab, var(--good), transparent 40%); }
  .status-dot.warn{ background: var(--warn); box-shadow: 0 0 6px color-mix(in oklab, var(--warn), transparent 40%); }
  .status-dot.bad { background: var(--bad);  box-shadow: 0 0 6px color-mix(in oklab, var(--bad),  transparent 40%); }

  .nm { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .lbl { color: var(--fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .img { font-family: var(--font-mono); font-size: 11px; color: var(--fg-mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .m { font-family: var(--font-mono); font-variant-numeric: tabular-nums; color: var(--fg-dim); font-size: 11.5px; text-align: right; }

  .kebab { color: var(--fg-faint); background: none; border: none; cursor: pointer; }
  .kebab:hover { color: var(--fg-mute); }

  .expand-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 8px 4px;
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--fg-faint);
    border-top: 1px solid var(--line-soft);
    transition: color var(--t), background var(--t);
    border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  }
  .expand-btn:hover { color: var(--fg-dim); background: rgba(255,255,255,0.02); }

  .empty {
    padding: 40px 20px;
    text-align: center;
    color: var(--fg-mute);
    font-size: 13px;
  }

  .skel-list { display: flex; flex-direction: column; gap: 6px; padding: 4px 0; }
  .skel-row {
    height: 32px;
    border-radius: 4px;
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 1; }
  }
</style>
