<script lang="ts">
  import { system, history } from '../../lib/store'
  import Sparkline from '../Sparkline.svelte'

  export let animations = true

  $: m = $system.data
  $: h = $history.data
  $: loading = $system.loading && !m

  function fmtNet(mbps: number): { val: string; unit: string } {
    if (mbps >= 1000) return { val: (mbps / 1000).toFixed(2), unit: 'Gb/s' }
    if (mbps >= 1)    return { val: mbps.toFixed(2), unit: 'Mb/s' }
    if (mbps >= 0.001) return { val: (mbps * 1000).toFixed(0), unit: 'Kb/s' }
    return { val: '0', unit: 'Kb/s' }
  }

  $: rx = m ? fmtNet(m.network.rxMbps) : { val: '0', unit: 'Kb/s' }
  $: tx = m ? fmtNet(m.network.txMbps) : { val: '0', unit: 'Kb/s' }
</script>

<div class="net-content">
  {#if loading}
    <div class="skel" style="width:100%;height:140px;border-radius:6px" />
  {:else if !m}
    <div class="empty">No network data</div>
  {:else}
    <div class="stats-row">
      <div class="stat">
        <div class="stat-val tnum">↓ {rx.val}</div>
        <div class="stat-lbl">{rx.unit} rx</div>
        <div class="spark">
          {#if h}<Sparkline data={h.networkRx} stroke="var(--good)" height={36} {animations} />{/if}
        </div>
      </div>
      <div class="divider" />
      <div class="stat">
        <div class="stat-val tnum">↑ {tx.val}</div>
        <div class="stat-lbl">{tx.unit} tx</div>
        <div class="spark">
          {#if h}<Sparkline data={h.networkTx} stroke="var(--warn)" height={36} {animations} />{/if}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .net-content { min-height: 120px; }

  .stats-row {
    display: grid;
    grid-template-columns: 1fr 1px 1fr;
    gap: 16px;
    align-items: start;
  }

  .divider { background: var(--line); align-self: stretch; }

  .stat { display: flex; flex-direction: column; gap: 2px; }

  .stat-val {
    font-family: var(--font-mono);
    font-size: 22px;
    color: var(--fg);
    letter-spacing: -0.02em;
  }

  .stat-lbl {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.10em;
  }

  .spark { margin-top: 8px; height: 36px; }

  .tnum { font-variant-numeric: tabular-nums; }

  .empty { padding: 40px 20px; text-align: center; color: var(--fg-mute); font-size: 12px; font-family: var(--font-mono); }

  .skel { background: var(--panel-hi); animation: shimmer 1.4s ease-in-out infinite; }

  @keyframes shimmer { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
</style>
