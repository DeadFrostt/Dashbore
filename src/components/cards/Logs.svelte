<script lang="ts">
  import { logs } from '../../lib/store'

  export const animations = true

  $: entries = $logs.data
  $: loading = $logs.loading && !entries.length
  $: err = $logs.error

  const ROW_H = 26
  const BUFFER = 12
  let scrollTop = 0
  let viewportH = 0

  function handleScroll(e: Event) {
    scrollTop = (e.currentTarget as HTMLDivElement).scrollTop
  }

  $: start = Math.max(0, Math.floor(scrollTop / ROW_H) - BUFFER)
  $: end = Math.min(entries.length, start + Math.ceil(viewportH / ROW_H) + BUFFER * 2)
  $: visible = entries.slice(start, end)
  $: padTop = start * ROW_H
  $: padBottom = Math.max(0, (entries.length - end) * ROW_H)
</script>

{#if loading}
  <div class="skel-list">
    {#each Array(6) as _}
      <div class="skel-row" />
    {/each}
  </div>
{:else if err}
  <div class="empty">
    <p style="color:var(--bad)">Journal unavailable</p>
    <p style="font-size:11px;margin-top:4px">{err}</p>
  </div>
{:else if !entries.length}
  <div class="empty"><p>No logs</p></div>
{:else}
  <div class="logs" on:scroll={handleScroll} bind:clientHeight={viewportH}>
    <div style={`height:${padTop}px`} />
    {#each visible as log (log.timestamp + log.message)}
      <div class="log-line">
        <span class="t">{log.timestamp}</span>
        <span class="lvl {log.level}">{log.level}</span>
        <span>{log.message}</span>
      </div>
    {/each}
    <div style={`height:${padBottom}px`} />
  </div>
{/if}

<style>
  .logs {
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.6;
    color: var(--fg-dim);
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    overflow-y: auto;
  }

  .logs::-webkit-scrollbar { width: 4px; }
  .logs::-webkit-scrollbar-thumb { background: #222; border-radius: 4px; }

  .log-line {
    display: grid;
    grid-template-columns: 62px 42px 1fr;
    gap: 10px;
    padding: 3px 4px;
    border-radius: 3px;
  }

  .log-line:hover { background: rgba(255,255,255,0.02); }

  .t { color: var(--fg-faint); }

  .lvl { font-weight: 600; letter-spacing: 0.04em; }
  .lvl.INFO { color: var(--fg-mute); }
  .lvl.WARN { color: var(--warn); }
  .lvl.ERR  { color: var(--bad); }
  .lvl.OK   { color: var(--good); }

  .empty { padding: 40px 20px; text-align: center; color: var(--fg-mute); font-size: 13px; }

  .skel-list { display: flex; flex-direction: column; gap: 5px; padding: 4px 0; }
  .skel-row {
    height: 20px;
    border-radius: 3px;
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 1; }
  }
</style>
