<script lang="ts">
  import { history, system } from '../../lib/store'
  import Sparkline from '../Sparkline.svelte'

  export let animations = true

  type Tab = 'cpu' | 'memory' | 'rx' | 'tx'
  let tab: Tab = 'cpu'

  $: h = $history.data
  $: m = $system.data
  $: loading = $history.loading && !h

  $: series = h ? (
    tab === 'cpu'    ? h.cpu :
    tab === 'memory' ? h.memory :
    tab === 'rx'     ? h.networkRx :
                       h.networkTx
  ) : []

  $: currentVal = m ? (
    tab === 'cpu'    ? m.cpu.current :
    tab === 'memory' ? m.memory.percentage :
    tab === 'rx'     ? m.network.rxMbps :
                       m.network.txMbps
  ) : null

  $: unit = (tab === 'rx' || tab === 'tx') ? 'Mb/s' : '%'
  $: isPercent = tab === 'cpu' || tab === 'memory'
</script>

<div>
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
    <div class="seg">
      {#each ['cpu','memory','rx','tx'] as t}
        <button class:on={tab === t} on:click={() => tab = t}>{t}</button>
      {/each}
    </div>
    {#if currentVal != null}
      <span class="mono" style="font-size:13px;color:var(--fg-dim)">
        {currentVal.toFixed(1)}<span style="color:var(--fg-mute);font-size:11px;margin-left:2px">{unit}</span>
      </span>
    {/if}
  </div>

  <div class="chart-wrap">
    {#if loading}
      <div class="skel" style="width:100%;height:100%;border-radius:6px" />
    {:else if series.length}
      <Sparkline data={series} stroke="var(--accent)" height={180} fixedMin={isPercent ? 0 : null} fixedMax={isPercent ? 100 : null} {animations} />
    {:else}
      <div style="display:grid;place-items:center;height:100%;color:var(--fg-mute);font-size:12px">no data</div>
    {/if}
  </div>

  <div class="legend">
    <span><i style="background:var(--accent)" />{tab}</span>
    {#if h && series.length}
      <span style="margin-left:auto;color:var(--fg-faint)">
        min {Math.min(...series).toFixed(1)} · max {Math.max(...series).toFixed(1)} · avg {(series.reduce((a,b)=>a+b,0)/series.length).toFixed(1)}
      </span>
    {/if}
  </div>
</div>

<style>
  .seg {
    display: flex;
    background: var(--panel-lo);
    border: 1px solid var(--line);
    border-radius: 7px;
    padding: 2px;
  }

  .seg button {
    flex: 1;
    padding: 5px 10px;
    font-size: 11.5px;
    color: var(--fg-mute);
    border-radius: 5px;
    font-family: var(--font-mono);
    background: none;
    border: none;
    cursor: pointer;
    transition: background var(--t), color var(--t);
  }

  .seg button.on {
    background: var(--panel-hi);
    color: var(--fg);
  }

  .chart-wrap {
    position: relative;
    width: 100%;
    height: 180px;
  }

  .legend {
    display: flex;
    gap: 14px;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-mute);
    margin-top: 6px;
  }

  .legend i {
    width: 8px;
    height: 2px;
    display: inline-block;
    margin-right: 6px;
    vertical-align: middle;
    border-radius: 1px;
  }

  .mono { font-family: var(--font-mono); }

  .skel {
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 1; }
  }
</style>
