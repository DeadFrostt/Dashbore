<script lang="ts">
  import { Wifi, ArrowDown, ArrowUp } from 'lucide-svelte'
  import { system, history } from '../../lib/store'
  import Sparkline from '../Sparkline.svelte'

  export let animations = true

  $: m = $system.data
  $: h = $history.data
  $: loading = $system.loading && !m

  function fmtNet(mbps: number): { val: string; unit: string } {
    if (mbps >= 1000) return { val: (mbps / 1000).toFixed(2), unit: 'Gb/s' }
    if (mbps >= 1)    return { val: mbps.toFixed(2), unit: 'Mb/s' }
    if (mbps >= 0.001) return { val: (mbps * 1000).toFixed(1), unit: 'Kb/s' }
    return { val: '0.0', unit: 'Kb/s' }
  }

  function seriesStats(data: number[]) {
    const nonzero = data.filter(v => v > 0)
    if (!nonzero.length) return { min: 0, max: 0, avg: 0 }
    const sum = nonzero.reduce((a, b) => a + b, 0)
    return {
      min: Math.min(...nonzero),
      max: Math.max(...nonzero),
      avg: sum / nonzero.length,
    }
  }

  $: rx = m ? fmtNet(m.network.rxMbps) : { val: '—', unit: '' }
  $: tx = m ? fmtNet(m.network.txMbps) : { val: '—', unit: '' }
  $: rxStats = h ? seriesStats(h.networkRx) : null
  $: txStats = h ? seriesStats(h.networkTx) : null

  function fmtStat(mbps: number) {
    const f = fmtNet(mbps)
    return `${f.val} ${f.unit}`
  }
</script>

<div class="net-page">
  <div class="page-header">
    <div class="page-title">
      <Wifi size={16} />
      <span>Network</span>
    </div>
    {#if m}
      <span class="iface-badge mono">
        {m.hostname}
      </span>
    {/if}
  </div>

  {#if loading}
    <div class="grid">
      <div class="panel skel-panel"><div class="skel" style="width:40%;height:20px;border-radius:4px" /></div>
      <div class="panel skel-panel"><div class="skel" style="width:40%;height:20px;border-radius:4px" /></div>
    </div>
  {:else if !m}
    <div class="empty">No agent connected</div>
  {:else}
    <div class="grid">
      <!-- RX -->
      <div class="panel">
        <div class="panel-label">
          <ArrowDown size={12} style="color:var(--good)" />
          <span>Inbound (rx)</span>
        </div>
        <div class="big-val">
          <span class="val tnum">{rx.val}</span>
          <span class="unit">{rx.unit}</span>
        </div>
        {#if rxStats}
          <div class="stat-row">
            <div class="stat">
              <span class="stat-lbl">min</span>
              <span class="stat-val mono">{fmtStat(rxStats.min)}</span>
            </div>
            <div class="stat">
              <span class="stat-lbl">avg</span>
              <span class="stat-val mono">{fmtStat(rxStats.avg)}</span>
            </div>
            <div class="stat">
              <span class="stat-lbl">max</span>
              <span class="stat-val mono">{fmtStat(rxStats.max)}</span>
            </div>
          </div>
        {/if}
        <div class="chart">
          {#if h}
            <Sparkline data={h.networkRx} stroke="var(--good)" height={110} {animations} />
          {/if}
        </div>
        <div class="time-axis">
          <span class="mono">5 min ago</span>
          <span class="mono">now</span>
        </div>
      </div>

      <!-- TX -->
      <div class="panel">
        <div class="panel-label">
          <ArrowUp size={12} style="color:var(--warn)" />
          <span>Outbound (tx)</span>
        </div>
        <div class="big-val">
          <span class="val tnum">{tx.val}</span>
          <span class="unit">{tx.unit}</span>
        </div>
        {#if txStats}
          <div class="stat-row">
            <div class="stat">
              <span class="stat-lbl">min</span>
              <span class="stat-val mono">{fmtStat(txStats.min)}</span>
            </div>
            <div class="stat">
              <span class="stat-lbl">avg</span>
              <span class="stat-val mono">{fmtStat(txStats.avg)}</span>
            </div>
            <div class="stat">
              <span class="stat-lbl">max</span>
              <span class="stat-val mono">{fmtStat(txStats.max)}</span>
            </div>
          </div>
        {/if}
        <div class="chart">
          {#if h}
            <Sparkline data={h.networkTx} stroke="var(--warn)" height={110} {animations} />
          {/if}
        </div>
        <div class="time-axis">
          <span class="mono">5 min ago</span>
          <span class="mono">now</span>
        </div>
      </div>
    </div>

    <!-- Combined history -->
    {#if h}
      <div class="panel combined">
        <div class="panel-label" style="margin-bottom:12px">
          <span>Combined — last 60 samples · 5 s interval</span>
        </div>
        <div class="combined-chart">
          <Sparkline data={h.networkRx} stroke="var(--good)" height={140} {animations} />
          <div class="combined-overlay">
            <Sparkline data={h.networkTx} stroke="var(--warn)" height={140} {animations} />
          </div>
        </div>
        <div class="combined-legend">
          <span><i style="background:var(--good)" /> rx</span>
          <span><i style="background:var(--warn)" /> tx</span>
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .net-page { padding-bottom: 40px; }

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
  }

  .iface-badge {
    font-size: 11px;
    color: var(--fg-mute);
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 3px 10px;
  }

  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap);
    margin-bottom: var(--gap);
  }

  .panel {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: var(--pad);
    transition: border-color var(--t);
  }
  .panel:hover { border-color: var(--line-hi); }
  .panel.combined { margin-bottom: var(--gap); }

  .skel-panel {
    min-height: 220px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .panel-label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    margin-bottom: 10px;
  }

  .big-val {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-bottom: 14px;
  }

  .val {
    font-family: var(--font-mono);
    font-size: 38px;
    font-weight: 400;
    letter-spacing: -0.03em;
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }

  .unit {
    font-family: var(--font-mono);
    font-size: 14px;
    color: var(--fg-mute);
  }

  .stat-row {
    display: flex;
    gap: 20px;
    margin-bottom: 14px;
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .stat-lbl {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }

  .stat-val {
    font-size: 12px;
    color: var(--fg-dim);
  }

  .chart { height: 110px; margin-bottom: 4px; }

  .time-axis {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--fg-faint);
    margin-top: 4px;
  }

  .combined-chart {
    position: relative;
    height: 140px;
  }

  .combined-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .combined-legend {
    display: flex;
    gap: 16px;
    margin-top: 8px;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-mute);
  }

  .combined-legend i {
    width: 8px;
    height: 2px;
    display: inline-block;
    margin-right: 5px;
    vertical-align: middle;
    border-radius: 1px;
  }

  .empty {
    padding: 60px 20px;
    text-align: center;
    color: var(--fg-mute);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .skel {
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }

  .mono { font-family: var(--font-mono); }
  .tnum { font-variant-numeric: tabular-nums; }

  @media (max-width: 700px) { .grid { grid-template-columns: 1fr; } }
</style>
