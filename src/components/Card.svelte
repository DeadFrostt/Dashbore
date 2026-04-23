<script lang="ts">
  import { onDestroy } from 'svelte'
  import { GripHorizontal } from 'lucide-svelte'
  import { prefs } from '../lib/clientSettings'

  export let card: { id: string; title: string; count?: string; span: number; component: any }
  export let animations = true

  let cardEl: HTMLElement
  let resizing = false
  let startX = 0
  let startY = 0
  let startSpan = card.span
  let startHeight = 0

  const MAX_SPAN = 12
  const MAX_HEIGHT = 900

  const CARD_MIN_HEIGHT: Record<string, number> = {
    system: 300,
    network: 230,
    docker: 320,
    uptime: 260,
    tailscale: 260,
    logs: 240,
  }

  const CARD_MIN_SPAN: Record<string, number> = {
    system: 6,
    network: 4,
    docker: 6,
    uptime: 4,
    tailscale: 4,
    logs: 6,
  }

  function minHeightFor(id: string) {
    return CARD_MIN_HEIGHT[id] ?? 180
  }

  function minSpanFor(id: string) {
    return CARD_MIN_SPAN[id] ?? 3
  }

  function clamp(n: number, min: number, max: number) {
    return Math.max(min, Math.min(max, n))
  }

  function getColumnMetrics() {
    const grid = cardEl?.parentElement as HTMLElement | null
    if (!grid) return { colUnit: 100 }

    const styles = getComputedStyle(grid)
    const cols = styles.gridTemplateColumns.split(' ').filter(Boolean).length || 12
    const gap = parseFloat(styles.columnGap || styles.gap || '0') || 0
    const colWidth = (grid.clientWidth - gap * (cols - 1)) / cols
    return { colUnit: colWidth + gap }
  }

  $: savedSize = $prefs.cardSizes[card.id]
  $: minSpan = minSpanFor(card.id)
  $: minHeight = minHeightFor(card.id)
  $: effectiveSpan = clamp(savedSize?.span ?? card.span, minSpan, MAX_SPAN)
  $: effectiveHeight = clamp(savedSize?.height ?? 0, minHeight, MAX_HEIGHT)

  function onResizePointerDown(e: PointerEvent) {
    e.preventDefault()
    e.stopPropagation()

    resizing = true
    startX = e.clientX
    startY = e.clientY
    startSpan = effectiveSpan
    startHeight = effectiveHeight > 0 ? effectiveHeight : cardEl.offsetHeight

    window.addEventListener('pointermove', onResizePointerMove)
    window.addEventListener('pointerup', onResizePointerUp)
  }

  function onResizePointerMove(e: PointerEvent) {
    if (!resizing) return

    const dx = e.clientX - startX
    const dy = e.clientY - startY
    const { colUnit } = getColumnMetrics()
    const deltaCols = Math.round(dx / Math.max(colUnit, 1))

    const nextSpan = clamp(startSpan + deltaCols, minSpan, MAX_SPAN)
    const nextHeight = clamp(startHeight + dy, minHeight, MAX_HEIGHT)

    prefs.patch({
      cardSizes: {
        ...$prefs.cardSizes,
        [card.id]: { span: nextSpan, height: nextHeight },
      },
    })
  }

  function onResizePointerUp() {
    resizing = false
    window.removeEventListener('pointermove', onResizePointerMove)
    window.removeEventListener('pointerup', onResizePointerUp)
  }

  onDestroy(() => {
    window.removeEventListener('pointermove', onResizePointerMove)
    window.removeEventListener('pointerup', onResizePointerUp)
  })
</script>

<div
  class="card col-{card.span}"
  class:resizing
  data-id={card.id}
  bind:this={cardEl}
  style={`grid-column: span ${effectiveSpan}; ${effectiveHeight > 0 ? `height:${effectiveHeight}px;` : ''}`}
>
  <div class="card-head">
    <span class="title">{card.title}</span>
    {#if card.count}
      <span class="count mono tnum">{card.count}</span>
    {/if}
    <div class="grip">
      <GripHorizontal size={14} />
    </div>
  </div>
  <div class="card-body">
    <svelte:component this={card.component} {animations} />
  </div>
  <button
    class="resize-handle"
    aria-label="Resize card"
    on:pointerdown={onResizePointerDown}
    title="Drag to resize"
  >
    <span />
    <span />
    <span />
  </button>
</div>

<style>
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    transition: border-color var(--t), transform var(--t), box-shadow var(--t);
    min-width: 0;
    position: relative;
  }

  .card:hover {
    border-color: var(--line-hi);
  }

  .card.resizing {
    border-color: var(--accent-edge);
    box-shadow: 0 0 0 1px var(--accent-soft);
  }

  .card-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px var(--pad) 10px;
    border-bottom: 1px solid var(--line);
    user-select: none;
  }

  .title {
    font-size: 13px;
    font-weight: 500;
    letter-spacing: -0.005em;
  }

  .count {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--fg-mute);
    padding: 1px 7px;
    border: 1px solid var(--line);
    border-radius: 999px;
  }

  .grip {
    margin-left: auto;
    color: var(--fg-faint);
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .grip:hover {
    color: var(--fg-mute);
  }

  .card-body {
    padding: 10px var(--pad) 12px;
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .resize-handle {
    position: absolute;
    right: 8px;
    bottom: 8px;
    width: 20px;
    height: 20px;
    display: grid;
    place-items: end;
    gap: 1px;
    cursor: nwse-resize;
    color: var(--fg-faint);
    opacity: 0.7;
    z-index: 2;
    touch-action: none;
  }

  .resize-handle:hover {
    opacity: 1;
    color: var(--accent);
  }

  .resize-handle span {
    display: block;
    width: 10px;
    height: 1px;
    background: currentColor;
    transform-origin: right;
  }

  .resize-handle span:nth-child(1) { transform: translateY(2px) rotate(-45deg) scaleX(0.45); }
  .resize-handle span:nth-child(2) { transform: rotate(-45deg) scaleX(0.7); }
  .resize-handle span:nth-child(3) { transform: translateY(-2px) rotate(-45deg); }

  .mono {
    font-family: var(--font-mono);
    font-feature-settings: 'tnum' 1, 'ss01' 1;
  }

  .tnum {
    font-variant-numeric: tabular-nums;
  }

  :global(.col-3) {
    grid-column: span 3;
  }

  :global(.col-4) {
    grid-column: span 4;
  }

  :global(.col-5) {
    grid-column: span 5;
  }

  :global(.col-6) {
    grid-column: span 6;
  }

  :global(.col-7) {
    grid-column: span 7;
  }

  :global(.col-8) {
    grid-column: span 8;
  }

  :global(.col-12) {
    grid-column: span 12;
  }

  @media (max-width: 1180px) {
    :global(.col-4),
    :global(.col-3) {
      grid-column: span 6;
    }

    :global(.col-8),
    :global(.col-7) {
      grid-column: span 12;
    }
  }

  @media (max-width: 820px) {
    :global(.col-6),
    :global(.col-5),
    :global(.col-4),
    :global(.col-3) {
      grid-column: span 12;
    }
  }
</style>
