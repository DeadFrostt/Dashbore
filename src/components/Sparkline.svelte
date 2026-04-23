<script lang="ts">
  import { onMount } from 'svelte'

  export let data: number[] = []
  export let stroke = 'currentColor'
  export let height = 42
  export let pad = 2
  export let fixedMin: number | null = null
  export let fixedMax: number | null = null
  export const animations = true

  let container: HTMLDivElement
  let svgWidth = 200
  let path = ''
  let area = ''

  onMount(() => {
    const update = () => {
      svgWidth = Math.max(60, container.getBoundingClientRect().width)
      buildPaths()
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(container)
    return () => ro.disconnect()
  })

  function buildPaths() {
    if (!data.length) { path = ''; area = ''; return }
    const max = fixedMax ?? Math.max(...data, 1)
    const min = fixedMin ?? Math.min(...data, 0)
    const span = Math.max(1, max - min)
    const stepX = (svgWidth - pad * 2) / (data.length - 1)
    const pts: [number, number][] = data.map((v, i) => [
      pad + i * stepX,
      pad + (height - pad * 2) * (1 - (v - min) / span),
    ])
    path = pts.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(' ')
    area = `${path} L${pts.at(-1)![0]},${height} L${pts[0][0]},${height} Z`
  }

  $: if (data && svgWidth) buildPaths()
</script>

<div class="wrap" bind:this={container}>
  <svg {height} width={svgWidth} style="display:block">
    <defs>
      <linearGradient id="sg-{stroke.replace(/[^a-z]/gi,'')}" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%"   stop-color={stroke} stop-opacity="0.3" />
        <stop offset="100%" stop-color={stroke} stop-opacity="0" />
      </linearGradient>
    </defs>
    {#if area}
      <path d={area} fill="url(#sg-{stroke.replace(/[^a-z]/gi,'')})" />
    {/if}
    {#if path}
      <path
        d={path}
        fill="none"
        stroke={stroke}
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    {/if}
  </svg>
</div>

<style>
  .wrap { width: 100%; height: 100%; }
</style>
