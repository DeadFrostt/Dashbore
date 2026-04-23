<script lang="ts">
  import { Cpu, HardDrive, Database, Wifi } from 'lucide-svelte'
  import { system, history } from '../lib/store'
  import Sparkline from './Sparkline.svelte'

  export let animations = true

  $: m = $system.data
  $: h = $history.data
  $: loading = $system.loading && !m

  function fmtNet(mbps: number): { val: string; unit: string } {
    if (mbps >= 1000) return { val: (mbps / 1000).toFixed(1), unit: 'Gb/s' }
    if (mbps >= 1)    return { val: mbps.toFixed(1), unit: 'Mb/s' }
    if (mbps >= 0.001) return { val: (mbps * 1000).toFixed(0), unit: 'Kb/s' }
    return { val: '0', unit: 'Kb/s' }
  }

  $: rxFmt = m ? fmtNet(m.network.rxMbps) : { val: '0', unit: 'Kb/s' }
  $: txFmt = m ? fmtNet(m.network.txMbps) : { val: '0', unit: 'Kb/s' }
</script>

<div class="metric-band">
  <!-- CPU -->
  <div class="metric">
    <div class="k" style="display:flex;align-items:center;gap:8px">
      <Cpu size={12} /><span>CPU</span>
    </div>
    {#if loading}
      <div class="v skel" style="width:80px;height:32px;margin-top:6px" />
    {:else if m}
      <div class="v tnum">{m.cpu.current.toFixed(1)}<span class="unit">%</span></div>
      <div class="sub">{m.hostname}</div>
    {:else}
      <div class="v tnum" style="color:var(--fg-mute)">—<span class="unit">%</span></div>
      <div class="sub">no data</div>
    {/if}
    <div class="spark">
      {#if h}<Sparkline data={h.cpu} stroke="var(--accent)" height={42} fixedMin={0} fixedMax={100} {animations} />{/if}
    </div>
  </div>

  <!-- Memory -->
  <div class="metric">
    <div class="k" style="display:flex;align-items:center;gap:8px">
      <Database size={12} /><span>Memory</span>
    </div>
    {#if loading}
      <div class="v skel" style="width:80px;height:32px;margin-top:6px" />
    {:else if m}
      <div class="v tnum">{m.memory.percentage.toFixed(1)}<span class="unit">%</span></div>
      <div class="sub">{m.memory.usedGiB.toFixed(1)} / {m.memory.totalGiB.toFixed(0)} GiB</div>
    {:else}
      <div class="v tnum" style="color:var(--fg-mute)">—<span class="unit">%</span></div>
      <div class="sub">no data</div>
    {/if}
    <div class="spark">
      {#if h}<Sparkline data={h.memory} stroke="var(--good)" height={42} fixedMin={0} fixedMax={100} {animations} />{/if}
    </div>
  </div>

  <!-- Disk -->
  <div class="metric">
    <div class="k" style="display:flex;align-items:center;gap:8px">
      <HardDrive size={12} /><span>Storage</span>
    </div>
    {#if loading}
      <div class="v skel" style="width:80px;height:32px;margin-top:6px" />
    {:else if m}
      <div class="v tnum">{m.disk.percentage.toFixed(1)}<span class="unit">%</span></div>
      <div class="sub">{m.disk.usedGiB.toFixed(1)} / {m.disk.totalGiB.toFixed(0)} GiB · {m.disk.fs}</div>
    {:else}
      <div class="v tnum" style="color:var(--fg-mute)">—<span class="unit">%</span></div>
      <div class="sub">no data</div>
    {/if}
  </div>

  <!-- Network -->
  <div class="metric">
    <div class="k" style="display:flex;align-items:center;gap:8px">
      <Wifi size={12} /><span>Network</span>
    </div>
    {#if loading}
      <div class="v skel" style="width:80px;height:32px;margin-top:6px" />
    {:else if m}
      <div class="v tnum">{rxFmt.val}<span class="unit">{rxFmt.unit}</span></div>
      <div class="sub">↑ {txFmt.val} {txFmt.unit} tx</div>
    {:else}
      <div class="v tnum" style="color:var(--fg-mute)">—<span class="unit">Mb/s</span></div>
      <div class="sub">no data</div>
    {/if}
    <div class="spark">
      {#if h}<Sparkline data={h.networkRx} stroke="var(--warn)" height={42} {animations} />{/if}
    </div>
  </div>
</div>

<style>
  .metric-band {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--gap);
    margin-bottom: var(--gap);
  }

  .metric {
    position: relative;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: calc(var(--pad) - 2px) var(--pad);
    min-height: 110px;
    overflow: hidden;
    transition: border-color var(--t), background var(--t);
  }

  .metric:hover { border-color: var(--line-hi); }

  .k {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-faint);
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .v {
    font-family: var(--font-mono);
    font-size: 28px;
    font-weight: 400;
    letter-spacing: -0.02em;
    color: var(--fg);
    margin-top: 6px;
    font-variant-numeric: tabular-nums;
  }

  .unit { color: var(--fg-mute); font-size: 13px; margin-left: 2px; }

  .sub {
    color: var(--fg-mute);
    font-family: var(--font-mono);
    font-size: 11px;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .spark {
    position: absolute;
    left: 0; right: 0; bottom: 0;
    height: 42px;
    pointer-events: none;
  }

  .skel {
    background: var(--panel-hi);
    border-radius: 4px;
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 1; }
  }

  .tnum { font-variant-numeric: tabular-nums; }

  @media (max-width: 1180px) { .metric-band { grid-template-columns: repeat(2, 1fr); } }
  @media (max-width: 820px)  { .metric-band { grid-template-columns: 1fr 1fr; } }
</style>
