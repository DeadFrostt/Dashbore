<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import Sortable from 'sortablejs'
  import { prefs } from '../lib/clientSettings'
  import Card from './Card.svelte'
  import SystemChart from './cards/SystemChart.svelte'
  import Network from './cards/Network.svelte'
  import Docker from './cards/Docker.svelte'
  import Uptime from './cards/Uptime.svelte'
  import Logs from './cards/Logs.svelte'
  import Tailscale from './cards/Tailscale.svelte'

  export let animations = true
  export let view = 'grid'

  const cards = [
    { id: 'system',  title: 'System load',       count: '60m',  span: 7, component: SystemChart },
    { id: 'network', title: 'Network',            count: 'live', span: 5, component: Network },
    { id: 'docker',  title: 'Docker containers',  count: null,   span: 7, component: Docker },
    { id: 'uptime',  title: 'Service uptime',     count: '60m',  span: 5, component: Uptime },
    { id: 'tailscale', title: 'Tailscale',        count: 'live', span: 5, component: Tailscale },
    { id: 'logs',    title: 'Journal logs',       count: 'live', span: 12, component: Logs },
  ]

  let gridEl: HTMLElement
  let sortable: Sortable | null = null

  $: sortedCards = [...cards].sort((a, b) => {
    const idxA = $prefs.cardOrder.indexOf(a.id)
    const idxB = $prefs.cardOrder.indexOf(b.id)
    if (idxA === -1 && idxB === -1) return 0
    if (idxA === -1) return 1
    if (idxB === -1) return -1
    return idxA - idxB
  })

  $: visibleCards = sortedCards.filter(c => !($prefs.hiddenCards ?? []).includes(c.id))

  onMount(() => {
    if (gridEl) {
      sortable = Sortable.create(gridEl, {
        animation: 150,
        handle: '.grip',
        ghostClass: 'sortable-ghost',
        onEnd: () => {
          const newOrder = Array.from(gridEl.children)
            .map((el) => (el as HTMLElement).dataset.id)
            .filter(Boolean) as string[]
          prefs.patch({ cardOrder: newOrder })
        }
      })
    }
  })

  onDestroy(() => {
    sortable?.destroy()
  })
</script>

<div class="grid" class:list={view === 'list'} bind:this={gridEl}>
  {#if visibleCards.length === 0}
    <div class="empty-grid">
      <p>No cards are visible.</p>
      <p>Use the cards drawer in the top bar to re-enable widgets.</p>
    </div>
  {:else}
    {#each visibleCards as card (card.id)}
      <Card {card} {animations} />
    {/each}
  {/if}
</div>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    gap: var(--gap);
    grid-auto-flow: dense;
  }

  .grid.list { grid-template-columns: 1fr; }

  .empty-grid {
    grid-column: span 12;
    border: 1px dashed var(--line-hi);
    border-radius: var(--radius);
    padding: 22px;
    text-align: center;
    color: var(--fg-mute);
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.6;
  }

  @media (max-width: 1180px) { .grid { grid-template-columns: repeat(6, 1fr); } }
  @media (max-width: 820px)  { .grid { grid-template-columns: 1fr; } }

  :global(.sortable-ghost) { opacity: 0.3; }
</style>
