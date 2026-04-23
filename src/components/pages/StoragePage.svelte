<script lang="ts">
  import { HardDrive, ArrowDown, ArrowUp } from 'lucide-svelte'
  import { system, history } from '../../lib/store'
  import Sparkline from '../Sparkline.svelte'

  export let animations = true

  $: m = $system.data
  $: h = $history.data
  $: loading = $system.loading && !m

  function fmtGiB(n: number): string {
    if (n >= 1000) return (n / 1024).toFixed(2) + ' TiB'
    if (n >= 1)    return n.toFixed(2) + ' GiB'
    return (n * 1024).toFixed(0) + ' MiB'
  }

  function pctColor(p: number): string {
    if (p >= 90) return 'var(--bad)'
    if (p >= 75) return 'var(--warn)'
    return 'var(--good)'
  }

  function fmtIO(mbps: number): { val: string; unit: string } {
    if (mbps >= 1000) return { val: (mbps / 1000).toFixed(2), unit: 'Gb/s' }
    if (mbps >= 1)    return { val: mbps.toFixed(2), unit: 'Mb/s' }
    if (mbps >= 0.001) return { val: (mbps * 1000).toFixed(0), unit: 'Kb/s' }
    return { val: '0', unit: 'Kb/s' }
  }

  $: readFmt  = m ? fmtIO(m.diskIO?.readMbps  ?? 0) : { val: '—', unit: '' }
  $: writeFmt = m ? fmtIO(m.diskIO?.writeMbps ?? 0) : { val: '—', unit: '' }
  $: mounts = m?.mounts ?? []
</script>

<div class="storage-page">
  <div class="page-header">
    <div class="page-title">
      <HardDrive size={16} />
      <span>Storage</span>
    </div>
    {#if m}
      <span class="fs-badge mono">{m.disk.fs} · {fmtGiB(m.disk.totalGiB)} total</span>
    {/if}
  </div>

  {#if loading}
    <div class="skel-stack">
      <div class="panel skel-panel"><div class="skel" style="width:50%;height:20px;border-radius:4px" /></div>
      <div class="panel skel-panel"><div class="skel" style="width:40%;height:20px;border-radius:4px" /></div>
    </div>
  {:else if !m}
    <div class="empty">No agent connected</div>
  {:else}
    {@const pct = m.disk.percentage}
    {@const color = pctColor(pct)}

    <div class="panel">
      <div class="panel-label">
        <HardDrive size={12} />
        <span>Root filesystem</span>
        <span class="label-right">{m.disk.fs}</span>
      </div>

      <div class="big-val">
        <span class="val tnum" style="color:{color}">{pct.toFixed(1)}</span>
        <span class="unit">%</span>
        <span class="used-of">used</span>
      </div>

      <div class="stat-row">
        <div class="stat">
          <span class="stat-lbl">Used</span>
          <span class="stat-val mono">{fmtGiB(m.disk.usedGiB)}</span>
        </div>
        <div class="stat">
          <span class="stat-lbl">Free</span>
          <span class="stat-val mono">{fmtGiB(m.disk.totalGiB - m.disk.usedGiB)}</span>
        </div>
        <div class="stat">
          <span class="stat-lbl">Total</span>
          <span class="stat-val mono">{fmtGiB(m.disk.totalGiB)}</span>
        </div>
        <div class="stat">
          <span class="stat-lbl">Filesystem</span>
          <span class="stat-val mono">{m.disk.fs}</span>
        </div>
      </div>

      <div class="usage-track">
        <div class="usage-fill" style="width:{pct}%; background:{color}" />
        <div class="marker" style="left:75%" title="75%"></div>
        <div class="marker" style="left:90%" title="90%"></div>
      </div>
      <div class="usage-labels mono">
        <span>0</span>
        <span style="color:{color}; font-weight:500">{pct.toFixed(1)}% used</span>
        <span>{fmtGiB(m.disk.totalGiB)}</span>
      </div>
    </div>

    {#if m.diskIO}
      <div class="io-grid">
        <div class="panel io-panel">
          <div class="panel-label">
            <ArrowDown size={12} style="color:var(--good)" />
            <span>Disk read</span>
          </div>
          <div class="big-val">
            <span class="val tnum">{readFmt.val}</span>
            <span class="unit">{readFmt.unit}</span>
          </div>
          <div class="chart">
            {#if h?.diskRead}
              <Sparkline data={h.diskRead} stroke="var(--good)" height={80} {animations} />
            {/if}
          </div>
          <div class="time-axis mono">
            <span>5 min ago</span>
            <span>now</span>
          </div>
        </div>

        <div class="panel io-panel">
          <div class="panel-label">
            <ArrowUp size={12} style="color:var(--warn)" />
            <span>Disk write</span>
          </div>
          <div class="big-val">
            <span class="val tnum">{writeFmt.val}</span>
            <span class="unit">{writeFmt.unit}</span>
          </div>
          <div class="chart">
            {#if h?.diskWrite}
              <Sparkline data={h.diskWrite} stroke="var(--warn)" height={80} {animations} />
            {/if}
          </div>
          <div class="time-axis mono">
            <span>5 min ago</span>
            <span>now</span>
          </div>
        </div>
      </div>
    {/if}

    {#if mounts.length > 1}
      <div class="panel">
        <div class="panel-label">
          <HardDrive size={12} />
          <span>Mount points</span>
          <span class="label-right">{mounts.length} volumes</span>
        </div>

        <div class="mounts-hdr mono">
          <span>Device · Mount</span>
          <span>Used</span>
          <span>Free</span>
          <span>Total</span>
          <span>Usage</span>
        </div>

        {#each mounts as mp (mp.device)}
          {@const c = pctColor(mp.percentage)}
          <div class="mount-row">
            <div class="mount-name">
              <span class="dev">{mp.device.replace('/dev/', '')}</span>
              <span class="mpt">{mp.mountpoint}</span>
            </div>
            <span class="mono mval">{fmtGiB(mp.usedGiB)}</span>
            <span class="mono mval free">{fmtGiB(mp.freeGiB)}</span>
            <span class="mono mval">{fmtGiB(mp.totalGiB)}</span>
            <div class="bar-col">
              <div class="mini-track">
                <div class="mini-fill" style="width:{mp.percentage}%; background:{c}" />
                <!-- warn/crit markers on bar -->
                <div class="mini-marker" style="left:75%" />
                <div class="mini-marker" style="left:90%" />
              </div>
              <span class="mono pct" style="color:{c}">{mp.percentage.toFixed(0)}%</span>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .storage-page { padding-bottom: 40px; }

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

  .fs-badge {
    font-size: 11px;
    color: var(--fg-mute);
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 3px 10px;
  }

  .panel {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: var(--pad);
    margin-bottom: var(--gap);
    transition: border-color var(--t);
  }
  .panel:hover { border-color: var(--line-hi); }

  .panel-label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    margin-bottom: 16px;
  }

  .label-right {
    margin-left: auto;
    color: var(--fg-faint);
  }

  /* Big number */
  .big-val {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-bottom: 16px;
  }

  .val {
    font-family: var(--font-mono);
    font-size: 48px;
    font-weight: 400;
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  .unit {
    font-family: var(--font-mono);
    font-size: 16px;
    color: var(--fg-mute);
  }

  .used-of {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    align-self: flex-end;
    padding-bottom: 3px;
  }

  /* Stat strip */
  .stat-row {
    display: flex;
    gap: 28px;
    margin-bottom: 18px;
    flex-wrap: wrap;
  }

  .stat { display: flex; flex-direction: column; gap: 3px; }

  .stat-lbl {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }

  .stat-val { font-size: 13px; color: var(--fg-dim); }

  /* Usage fill bar */
  .usage-track {
    position: relative;
    height: 6px;
    background: var(--panel-hi);
    border-radius: 3px;
    overflow: hidden;
    margin-bottom: 6px;
  }

  .usage-fill {
    height: 100%;
    border-radius: 3px;
    transition: width 600ms cubic-bezier(.2,.7,.2,1);
  }

  .marker {
    position: absolute;
    top: 0;
    width: 1px;
    height: 100%;
    background: rgba(255,255,255,0.15);
  }

  .usage-labels {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: var(--fg-faint);
  }

  /* I/O grid */
  .io-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap);
    margin-bottom: var(--gap);
  }

  .io-panel { margin-bottom: 0; }

  .chart { height: 80px; margin-bottom: 4px; }

  .time-axis {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: var(--fg-faint);
    margin-top: 4px;
  }

  /* Mount table */
  .mounts-hdr {
    display: grid;
    grid-template-columns: minmax(0,1.6fr) 80px 80px 80px 140px;
    gap: 12px;
    font-size: 10px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    padding: 0 4px 8px;
    border-bottom: 1px solid var(--line-soft);
  }

  .mount-row {
    display: grid;
    grid-template-columns: minmax(0,1.6fr) 80px 80px 80px 140px;
    gap: 12px;
    align-items: center;
    padding: 9px 4px;
    border-bottom: 1px solid var(--line-soft);
    transition: background var(--t);
  }
  .mount-row:last-child { border-bottom: none; }
  .mount-row:hover { background: rgba(255,255,255,0.018); border-radius: 4px; }

  .mount-name {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .dev {
    font-family: var(--font-mono);
    font-size: 12.5px;
    color: var(--fg);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .mpt {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-mute);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .mval {
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--fg-dim);
  }
  .free { color: var(--fg-faint); }

  .bar-col {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .mini-track {
    position: relative;
    flex: 1;
    height: 4px;
    background: var(--panel-hi);
    border-radius: 2px;
    overflow: hidden;
  }

  .mini-fill {
    height: 100%;
    border-radius: 2px;
    transition: width 400ms var(--t);
  }

  .mini-marker {
    position: absolute;
    top: 0;
    width: 1px;
    height: 100%;
    background: rgba(255,255,255,0.2);
  }

  .pct {
    font-size: 10.5px;
    width: 32px;
    text-align: right;
  }

  /* Loading */
  .skel-stack { display: flex; flex-direction: column; gap: var(--gap); }

  .skel-panel {
    min-height: 180px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .skel {
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }
  @keyframes shimmer { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }

  .empty {
    padding: 60px 20px;
    text-align: center;
    color: var(--fg-mute);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .mono { font-family: var(--font-mono); }
  .tnum { font-variant-numeric: tabular-nums; }

  @media (max-width: 700px) {
    .io-grid { grid-template-columns: 1fr; }
    .mounts-hdr, .mount-row { grid-template-columns: minmax(0,1fr) 70px 100px; }
    .mounts-hdr :nth-child(2),
    .mount-row :nth-child(2) { display: none; }
    .mounts-hdr :nth-child(4),
    .mount-row :nth-child(4) { display: none; }
  }
</style>
