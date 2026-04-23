<script lang="ts">
  import { tailscale } from '../../lib/store'

  export const animations = true

  $: d = $tailscale.data
  $: loading = $tailscale.loading && !d
  $: err = $tailscale.error

  const ROW_H = 42
  const BUFFER = 8
  let scrollTop = 0
  let viewportH = 0

  function handleScroll(e: Event) {
    scrollTop = (e.currentTarget as HTMLDivElement).scrollTop
  }

  $: rows = d?.devices ?? []
  $: start = Math.max(0, Math.floor(scrollTop / ROW_H) - BUFFER)
  $: end = Math.min(rows.length, start + Math.ceil(viewportH / ROW_H) + BUFFER * 2)
  $: visible = rows.slice(start, end)
  $: padTop = start * ROW_H
  $: padBottom = Math.max(0, (rows.length - end) * ROW_H)

  function fmtSeen(value: string | null): string {
    if (!value) return 'never'
    const dt = new Date(value)
    if (Number.isNaN(dt.getTime())) return 'unknown'

    const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000))
    if (diffSec < 60) return `${diffSec}s ago`
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
    return `${Math.floor(diffSec / 86400)}d ago`
  }
</script>

{#if loading}
  <div class="skel-list">
    <div class="skel-row" />
    <div class="skel-row" />
    <div class="skel-row" />
  </div>
{:else if err}
  <div class="empty">
    <p style="color:var(--bad)">Tailscale unavailable</p>
    <p style="font-size:11px;margin-top:4px">{err}</p>
  </div>
{:else if !d?.configured}
  <div class="empty">
    <p>Tailscale is not configured</p>
    <p class="sub">Set TAILSCALE_API_KEY in your environment</p>
  </div>
{:else if d.devices.length === 0}
  <div class="empty">
    <p>No Tailscale devices found</p>
    {#if d.message}
      <p class="sub">{d.message}</p>
    {/if}
  </div>
{:else}
  <div class="tailscale-list" on:scroll={handleScroll} bind:clientHeight={viewportH}>
    <div class="row hdr">
      <span />
      <span>Device</span>
      <span style="text-align:right">IP</span>
      <span style="text-align:right">Update</span>
      <span style="text-align:right">Seen</span>
    </div>
    <div style={`height:${padTop}px`} />
    {#each visible as device (device.id)}
      <div class="row">
        <span class="dot" class:on={device.online} class:off={!device.online} />
        <div class="device-col">
          <span class="name">{device.name}</span>
          <span class="meta mono">{device.os ?? 'unknown'}{device.clientVersion ? ` · ${device.clientVersion}` : ''}</span>
        </div>
        <span class="mono tnum val">{device.ip ?? 'N/A'}</span>
        <span class="val" class:warn={device.updateAvailable} class:good={!device.updateAvailable}>
          {device.updateAvailable ? 'Available' : 'Current'}
        </span>
        <span class="mono val">{fmtSeen(device.lastSeen)}</span>
      </div>
    {/each}
    <div style={`height:${padBottom}px`} />
  </div>
{/if}

<style>
  .tailscale-list {
    height: 100%;
    min-height: 0;
    overflow-y: auto;
  }

  .tailscale-list::-webkit-scrollbar { width: 8px; }
  .tailscale-list::-webkit-scrollbar-thumb {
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

  .row {
    display: grid;
    grid-template-columns: 14px minmax(0, 1.5fr) 100px 80px 72px;
    gap: 10px;
    align-items: center;
    font-size: 12.5px;
    padding: 7px 4px;
    border-bottom: 1px solid var(--line-soft);
  }

  .row:last-of-type {
    border-bottom: 0;
  }

  .device-col {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .name {
    color: var(--fg);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .val {
    text-align: right;
    color: var(--fg-dim);
    font-size: 11.5px;
  }

  .mono {
    font-family: var(--font-mono);
  }

  .tnum { font-variant-numeric: tabular-nums; }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--fg-faint);
    flex: none;
  }

  .dot.on {
    background: var(--good);
    box-shadow: 0 0 6px color-mix(in oklab, var(--good), transparent 40%);
  }

  .dot.off {
    background: var(--bad);
    box-shadow: 0 0 6px color-mix(in oklab, var(--bad), transparent 40%);
  }

  .warn { color: var(--warn); }
  .good { color: var(--good); }

  .meta {
    color: var(--fg-mute);
    font-size: 10.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .empty {
    padding: 28px 10px;
    text-align: center;
    color: var(--fg-mute);
    font-size: 13px;
  }

  .sub {
    margin-top: 6px;
    font-size: 11px;
    font-family: var(--font-mono);
    color: var(--fg-faint);
  }

  .skel-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .skel-row {
    height: 24px;
    border-radius: 4px;
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 1; }
  }
</style>