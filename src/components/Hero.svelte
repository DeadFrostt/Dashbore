<script lang="ts">
  import { system, docker, agents, activeAgentId } from '../lib/store'

  $: m = $system.data
  $: d = $docker.data
  $: noAgents = $agents.length === 0
  $: activeAgent = $agents.find(a => a.id === $activeAgentId)
  $: machineLabel = activeAgent?.name ?? m?.hostname ?? '—'
</script>

<section class="hero">
  <div>
    <h1>
      <span>Dashboard</span><span class="sep" aria-hidden="true">•</span><span class="fg-mute">{machineLabel}</span>
    </h1>
    <div class="sub">
      {#if noAgents}
        add an agent in the sidebar to start monitoring
      {:else if m}
        {m.cpu.current.toFixed(1)}% cpu · {m.memory.percentage.toFixed(1)}% mem · {m.disk.percentage.toFixed(1)}% disk
      {:else}
        connecting to {activeAgent?.name ?? '—'}…
      {/if}
    </div>
  </div>
  <div class="hero-stats">
    <div class="hero-stat">
      <span class="v tnum">{m?.uptime ?? '—'}</span>
      <span class="k">Uptime</span>
    </div>
    <div class="hero-stat">
      <span class="v tnum">{d ? `${d.running}/${d.total}` : '—'}</span>
      <span class="k">Containers</span>
    </div>
    <div class="hero-stat">
      <span class="v tnum" style="color: {m ? 'var(--good)' : noAgents ? 'var(--fg-faint)' : 'var(--warn)'}">
        ● {m ? 'online' : noAgents ? 'no agent' : 'connecting'}
      </span>
      <span class="k">Status</span>
    </div>
  </div>
</section>

<style>
  .hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 24px;
    padding: 6px 2px 18px;
  }

  .hero h1 {
    display: flex;
    align-items: baseline;
    gap: 7px;
    font-size: 22px;
    font-weight: 500;
    letter-spacing: -0.015em;
    margin: 0;
  }

  .sep {
    color: var(--fg-faint);
    font-size: 15px;
    line-height: 1;
    transform: translateY(-1px);
  }

  .fg-mute { color: var(--fg-mute); font-weight: 400; }

  .sub {
    color: var(--fg-mute);
    font-family: var(--font-mono);
    font-size: 11.5px;
    margin-top: 4px;
    letter-spacing: 0.01em;
  }

  .hero-stats { display: flex; gap: 22px; align-items: center; }

  .hero-stat { display: flex; flex-direction: column; align-items: flex-end; }

  .v {
    font-family: var(--font-mono);
    font-size: 15px;
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }

  .k {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--fg-faint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    margin-top: 2px;
  }

  .tnum { font-variant-numeric: tabular-nums; }
</style>
