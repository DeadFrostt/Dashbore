<script lang="ts">
  import { createEventDispatcher } from 'svelte'

  const dispatch = createEventDispatcher()

  export let theme = 'signal-red'
  export let density = 7
  export let animations = true
  export let view = 'grid'

  const accents = [
    { id: 'signal-red', color: 'oklch(0.64 0.22 22)' },
    { id: 'mono', color: '#ffffff' },
    { id: 'green', color: 'oklch(0.78 0.18 155)' },
    { id: 'blue', color: 'oklch(0.72 0.17 245)' },
    { id: 'amber', color: 'oklch(0.78 0.17 60)' },
    { id: 'violet', color: 'oklch(0.72 0.18 300)' },
  ]

  function handleThemeChange(id: string) {
    theme = id
    dispatch('change', { key: 'theme', value: id })
  }

  function handleDensityChange(e: Event) {
    const target = e.target as HTMLInputElement
    density = parseInt(target.value, 10)
    dispatch('change', { key: 'density', value: density })
  }

  function handleAnimationsChange() {
    animations = !animations
    dispatch('change', { key: 'animations', value: animations })
  }

  function handleViewChange(newView: string) {
    view = newView
    dispatch('change', { key: 'view', value: view })
  }
</script>

<div class="tweaks-panel">
  <h4>Tweaks</h4>

  <div class="group">
    <div class="row-label">
      Accent <span class="v mono">{theme}</span>
    </div>
    <div class="swatch-row">
      {#each accents as accent (accent.id)}
        <div
          class="swatch"
          class:active={theme === accent.id}
          data-ac={accent.id}
          style="background: {accent.color}"
          on:click={() => handleThemeChange(accent.id)}
          title={accent.id}
          role="button"
          tabindex="0"
          on:keydown={(e) => e.key === 'Enter' && handleThemeChange(accent.id)}
        />
      {/each}
    </div>
  </div>

  <div class="group">
    <div class="row-label">
      Density <span class="v mono">{density}</span>
    </div>
    <input type="range" min="3" max="10" step="1" value={density} on:input={handleDensityChange} />
  </div>

  <div class="group">
    <div class="row-label">View</div>
    <div class="seg">
      <button class={view === 'grid' ? 'on' : ''} on:click={() => handleViewChange('grid')}>
        Grid
      </button>
      <button class={view === 'list' ? 'on' : ''} on:click={() => handleViewChange('list')}>
        List
      </button>
    </div>
  </div>

  <div class="group">
    <div class="row-label">
      <span>Animations</span>
      <div class="switch" class:on={animations} on:click={handleAnimationsChange} role="checkbox" tabindex="0" aria-checked={animations} on:keydown={(e) => e.key === 'Enter' && handleAnimationsChange()} />
    </div>
  </div>
</div>

<style>
  .tweaks-panel {
    position: fixed;
    right: 18px;
    bottom: 18px;
    width: 280px;
    background: rgba(10, 10, 10, 0.92);
    backdrop-filter: blur(16px) saturate(1.2);
    -webkit-backdrop-filter: blur(16px) saturate(1.2);
    border: 1px solid var(--line-hi);
    border-radius: 12px;
    padding: 14px;
    z-index: 80;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(0, 0, 0, 0.4);
    animation: rise var(--t) both;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  h4 {
    margin: 0 0 10px;
    font-size: 12px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--fg-mute);
    font-weight: 500;
  }

  .group {
    padding: 8px 0;
    border-top: 1px solid var(--line);
  }

  .group:first-of-type {
    border-top: 0;
    padding-top: 2px;
  }

  .row-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--fg-dim);
    margin-bottom: 6px;
  }

  .v {
    font-family: var(--font-mono);
    color: var(--fg);
    font-size: 11px;
  }

  .mono {
    font-family: var(--font-mono);
    font-feature-settings: 'tnum' 1, 'ss01' 1;
  }

  .swatch-row {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .swatch {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1px solid var(--line-hi);
    cursor: pointer;
    position: relative;
    transition: transform var(--t);
  }

  .swatch:hover {
    transform: scale(1.08);
  }

  .swatch.active::after {
    content: '';
    position: absolute;
    inset: -4px;
    border-radius: 50%;
    border: 1px solid var(--accent);
  }

  .swatch.active[data-ac='mono']::after {
    border-color: #fff;
  }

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

  input[type='range'] {
    width: 100%;
    accent-color: var(--accent);
  }

  .switch {
    position: relative;
    width: 32px;
    height: 18px;
    background: #1a1a1a;
    border-radius: 999px;
    border: 1px solid var(--line-hi);
    cursor: pointer;
    transition: background var(--t);
  }

  .switch::after {
    content: '';
    position: absolute;
    top: 1px;
    left: 1px;
    width: 14px;
    height: 14px;
    background: #555;
    border-radius: 50%;
    transition: transform var(--t), background var(--t);
  }

  .switch.on {
    background: var(--accent-soft);
    border-color: var(--accent-edge);
  }

  .switch.on::after {
    transform: translateX(14px);
    background: var(--accent);
  }
</style>
