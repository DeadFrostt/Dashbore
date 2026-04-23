<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import { activeAgentId } from '../../lib/store'
  import { Folder, RefreshCw, Search, X, Pause, Play, Bookmark, ArrowDown } from 'lucide-svelte'

  type Level = 'OK' | 'INFO' | 'WARN' | 'ERR'
  interface LogEntry { ts?: string; timestamp: string; level: Level; message: string }
  interface SavedQuery { q: string; regex: boolean }

  const MAX_ENTRIES = 1500
  const LIVE_INTERVAL = 4000
  const SAVED_QUERIES_KEY = 'shiganshina_saved_log_queries'
  const LOGS_FOCUS_KEY = 'shiganshina_logs_focus'

  let entries: LogEntry[] = []
  let loading = true
  let error: string | null = null
  let n = 200
  let search = ''
  let regexMode = false
  let regexError: string | null = null
  let levelFilter: Level | null = null
  let savedQueries: SavedQuery[] = []

  let liveMode = true
  let paused = false
  let autoFollow = true
  let liveTimer: ReturnType<typeof setInterval> | null = null
  let unsubAgent: (() => void) | null = null

  let focusTs: string | null = null
  const focusWindowMs = 5 * 60 * 1000

  let listEl: HTMLDivElement | null = null

  // Virtualization
  const ROW_H = 26
  const BUFFER = 16
  let scrollTop = 0
  let viewportH = 0

  function loadSavedQueries() {
    try {
      const raw = localStorage.getItem(SAVED_QUERIES_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      savedQueries = Array.isArray(parsed) ? parsed.slice(0, 12) : []
    } catch {
      savedQueries = []
    }
  }

  function persistSavedQueries() {
    localStorage.setItem(SAVED_QUERIES_KEY, JSON.stringify(savedQueries.slice(0, 12)))
  }

  function saveCurrentQuery() {
    const q = search.trim()
    if (!q) return
    const exists = savedQueries.findIndex(s => s.q === q && s.regex === regexMode)
    if (exists >= 0) return
    savedQueries = [{ q, regex: regexMode }, ...savedQueries].slice(0, 12)
    persistSavedQueries()
  }

  function applySavedQuery(item: SavedQuery) {
    search = item.q
    regexMode = item.regex
  }

  function removeSavedQuery(idx: number) {
    savedQueries = savedQueries.filter((_, i) => i !== idx)
    persistSavedQueries()
  }

  function clearFocus() {
    focusTs = null
  }

  function parseFocusContext() {
    try {
      const raw = localStorage.getItem(LOGS_FOCUS_KEY)
      if (!raw) return
      localStorage.removeItem(LOGS_FOCUS_KEY)
      const ctx = JSON.parse(raw)
      if (typeof ctx?.query === 'string' && ctx.query.trim()) search = ctx.query.trim()
      if (typeof ctx?.timestamp === 'string' && !Number.isNaN(new Date(ctx.timestamp).getTime())) {
        focusTs = ctx.timestamp
      }
    } catch {}
  }

  function rowKey(e: LogEntry) {
    return `${e.ts ?? e.timestamp}|${e.level}|${e.message}`
  }

  function mergeLogs(next: LogEntry[]) {
    const seen = new Set(entries.map(rowKey))
    const incoming = next.filter(e => {
      const k = rowKey(e)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })

    if (incoming.length === 0) return

    // Agent logs are newest-first; prepend unseen rows and cap memory.
    entries = [...incoming, ...entries].slice(0, MAX_ENTRIES)
  }

  async function fetchLogs(opts?: { merge?: boolean }) {
    const id = $activeAgentId
    if (!id) {
      entries = []
      loading = false
      return
    }

    if (!opts?.merge) loading = true
    error = null

    try {
      const res = await fetch(`/api/agents/${id}/logs?n=${n}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      const next = (data.logs ?? []) as LogEntry[]
      if (opts?.merge) {
        mergeLogs(next)
      } else {
        entries = next.slice(0, MAX_ENTRIES)
      }
    } catch (e: any) {
      error = e.message
    } finally {
      loading = false
    }
  }

  function startLive() {
    stopLive()
    if (!liveMode || paused) return
    liveTimer = setInterval(() => {
      void fetchLogs({ merge: true })
    }, LIVE_INTERVAL)
  }

  function stopLive() {
    if (liveTimer) {
      clearInterval(liveTimer)
      liveTimer = null
    }
  }

  function jumpToLatest() {
    if (!listEl) return
    listEl.scrollTop = 0
  }

  function handleListScroll(e: Event) {
    scrollTop = (e.currentTarget as HTMLDivElement).scrollTop
  }

  function toggleLevel(lvl: Level) {
    levelFilter = levelFilter === lvl ? null : lvl
  }

  function countFor(lvl: Level) {
    return entries.filter(e => e.level === lvl).length
  }

  $: if (search.trim() && regexMode) {
    try {
      new RegExp(search, 'i')
      regexError = null
    } catch (e: any) {
      regexError = e.message
    }
  } else {
    regexError = null
  }

  function matchesSearch(message: string): boolean {
    if (!search.trim()) return true
    if (!regexMode) return message.toLowerCase().includes(search.toLowerCase())
    if (regexError) return false
    try {
      return new RegExp(search, 'i').test(message)
    } catch {
      return false
    }
  }

  function withinFocusWindow(ts?: string): boolean {
    if (!focusTs) return true
    if (!ts) return false
    const base = new Date(focusTs).getTime()
    const t = new Date(ts).getTime()
    if (Number.isNaN(base) || Number.isNaN(t)) return true
    return Math.abs(t - base) <= focusWindowMs
  }

  $: filtered = entries.filter(e => {
    if (levelFilter && e.level !== levelFilter) return false
    if (!matchesSearch(e.message)) return false
    if (!withinFocusWindow(e.ts)) return false
    return true
  })

  $: start = Math.max(0, Math.floor(scrollTop / ROW_H) - BUFFER)
  $: end = Math.min(filtered.length, start + Math.ceil(viewportH / ROW_H) + BUFFER * 2)
  $: visible = filtered.slice(start, end)
  $: padTop = start * ROW_H
  $: padBottom = Math.max(0, (filtered.length - end) * ROW_H)

  const LEVELS: Level[] = ['OK', 'INFO', 'WARN', 'ERR']

  onMount(() => {
    loadSavedQueries()
    parseFocusContext()
    void fetchLogs()

    unsubAgent = activeAgentId.subscribe(() => {
      entries = []
      void fetchLogs()
    })

    startLive()
  })

  onDestroy(() => {
    stopLive()
    if (unsubAgent) unsubAgent()
  })

  $: if (liveMode && !paused) startLive()
  $: if (!liveMode || paused) stopLive()
</script>

<div class="logs-page">
  <div class="page-header">
    <div class="page-title">
      <Folder size={16} />
      <span>Logs</span>
    </div>
    <div class="controls">
      <div class="search-wrap">
        <span class="search-icon"><Search size={12} /></span>
        <input class="search-input" placeholder={regexMode ? 'regex filter…' : 'text filter…'} bind:value={search} />
        {#if search}
          <button class="clear-btn" on:click={() => search = ''}><X size={11} /></button>
        {/if}
      </div>

      <button class="mini-btn" class:active={regexMode} on:click={() => regexMode = !regexMode}>Regex</button>
      <button class="mini-btn" on:click={saveCurrentQuery}><Bookmark size={11} /> Save</button>

      <div class="level-filters">
        {#each LEVELS as lvl}
          <button class="lvl-chip {lvl}" class:active={levelFilter === lvl} on:click={() => toggleLevel(lvl)}>
            {lvl}
            <span class="lvl-count">{countFor(lvl)}</span>
          </button>
        {/each}
      </div>

      <select class="n-select" bind:value={n} on:change={() => fetchLogs()}>
        <option value={120}>120 lines</option>
        <option value={200}>200 lines</option>
        <option value={300}>300 lines</option>
      </select>

      <button class="mini-btn" class:active={liveMode} on:click={() => liveMode = !liveMode} title="Live mode">
        {#if liveMode}<Play size={11} /> Live{:else}<Pause size={11} /> Static{/if}
      </button>

      <button class="mini-btn" class:active={paused} on:click={() => paused = !paused} title="Pause live stream">
        {#if paused}<Play size={11} /> Resume{:else}<Pause size={11} /> Pause{/if}
      </button>

      <button class="mini-btn" on:click={jumpToLatest} title="Jump to latest">
        <ArrowDown size={11} /> Latest
      </button>

      <button class="icon-btn" on:click={() => fetchLogs()} title="Refresh">
        <span class:spin={loading} style="display:contents"><RefreshCw size={13} /></span>
      </button>
    </div>
  </div>

  {#if savedQueries.length > 0}
    <div class="saved-row">
      {#each savedQueries as sq, idx}
        <div class="saved-chip">
          <button type="button" class="saved-apply" on:click={() => applySavedQuery(sq)}>
            {sq.regex ? '/' + sq.q + '/' : sq.q}
          </button>
          <button type="button" class="saved-remove" on:click={() => removeSavedQuery(idx)} aria-label="Remove saved query">
            <X size={10} />
          </button>
        </div>
      {/each}
    </div>
  {/if}

  <div class="status-bar">
    <span class="mono">{filtered.length} / {entries.length} entries</span>
    {#if regexError}
      <span class="warn mono">invalid regex: {regexError}</span>
    {/if}
    {#if focusTs}
      <span class="focus mono">focused around {new Date(focusTs).toLocaleTimeString()} ±5m</span>
      <button class="focus-clear" on:click={clearFocus}>clear</button>
    {/if}
    {#if liveMode}
      <span class="live mono">{paused ? 'stream paused' : 'streaming every 4s'} · cap {MAX_ENTRIES}</span>
    {/if}
  </div>

  {#if !$activeAgentId}
    <div class="empty">No agent connected</div>
  {:else if loading && !entries.length}
    <div class="log-list">
      {#each Array(12) as _}
        <div class="skel-row" />
      {/each}
    </div>
  {:else if error}
    <div class="empty" style="color:var(--bad)">{error}</div>
  {:else if !filtered.length}
    <div class="empty">No matching entries</div>
  {:else}
    <div class="log-list" bind:this={listEl} on:scroll={handleListScroll} bind:clientHeight={viewportH}>
      <div style={`height:${padTop}px`} />
      {#each visible as log (log.ts ?? log.timestamp + log.message)}
        <div class="log-line">
          <span class="ts">{log.timestamp}</span>
          <span class="lvl {log.level}">{log.level}</span>
          <span class="msg">{log.message}</span>
        </div>
      {/each}
      <div style={`height:${padBottom}px`} />
    </div>
  {/if}
</div>

<style>
  .logs-page { display: flex; flex-direction: column; height: calc(100vh - 56px - 2 * var(--pad) - 40px); }

  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .page-title { display: flex; align-items: center; gap: 9px; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }

  .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

  .search-wrap { position: relative; display: flex; align-items: center; }

  .search-icon {
    position: absolute;
    left: 8px;
    color: var(--fg-faint);
    pointer-events: none;
    display: flex;
    align-items: center;
  }

  .search-input {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--fg);
    font-family: var(--font-mono);
    font-size: 11.5px;
    padding: 5px 28px 5px 26px;
    width: 200px;
    outline: none;
    transition: border-color var(--t);
  }

  .search-input::placeholder { color: var(--fg-faint); }
  .search-input:focus { border-color: var(--line-hi); }

  .clear-btn {
    position: absolute;
    right: 6px;
    color: var(--fg-mute);
    display: grid;
    place-items: center;
  }
  .clear-btn:hover { color: var(--fg); }

  .mini-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-dim);
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--panel);
  }
  .mini-btn:hover { color: var(--fg); border-color: var(--line-hi); }
  .mini-btn.active { color: var(--accent); border-color: var(--accent-edge); background: var(--accent-soft); }

  .saved-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 8px;
  }

  .saved-chip {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--fg-mute);
    font-family: var(--font-mono);
    font-size: 10.5px;
    border-radius: 999px;
    overflow: hidden;
  }

  .saved-apply {
    padding: 3px 8px;
    font-family: inherit;
    font-size: inherit;
    color: inherit;
  }

  .saved-apply:hover { color: var(--fg); }
  .saved-chip:hover { border-color: var(--line-hi); }

  .saved-remove {
    display: inline-flex;
    align-items: center;
    padding: 3px 6px 3px 4px;
    color: var(--fg-faint);
    border-left: 1px solid var(--line-soft);
  }
  .saved-remove:hover { color: var(--bad); }

  .level-filters { display: flex; gap: 4px; }

  .lvl-chip {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    font-family: var(--font-mono);
    font-size: 10.5px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--fg-mute);
    transition: color var(--t), border-color var(--t), background var(--t);
  }

  .lvl-chip.OK.active   { color: var(--good); border-color: color-mix(in oklab, var(--good), transparent 60%); background: color-mix(in oklab, var(--good), transparent 88%); }
  .lvl-chip.INFO.active { color: var(--fg-dim); border-color: var(--line-hi); background: var(--panel-hi); }
  .lvl-chip.WARN.active { color: var(--warn); border-color: color-mix(in oklab, var(--warn), transparent 60%); background: color-mix(in oklab, var(--warn), transparent 88%); }
  .lvl-chip.ERR.active  { color: var(--bad);  border-color: color-mix(in oklab, var(--bad),  transparent 60%); background: color-mix(in oklab, var(--bad),  transparent 88%); }

  .lvl-chip:hover { border-color: var(--line-hi); color: var(--fg-dim); }
  .lvl-count { color: var(--fg-faint); font-size: 10px; }

  .n-select {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--fg-dim);
    font-family: var(--font-mono);
    font-size: 11.5px;
    padding: 4px 8px;
    outline: none;
    cursor: pointer;
  }

  .icon-btn {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-sm);
    color: var(--fg-mute);
    border: 1px solid var(--line);
    background: var(--panel);
  }
  .icon-btn:hover { color: var(--fg); border-color: var(--line-hi); }

  .spin { animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  .status-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--fg-faint);
    padding: 0 2px 6px;
    flex-shrink: 0;
  }

  .warn { color: var(--warn); }
  .focus { color: var(--accent); }
  .focus-clear { color: var(--fg-faint); font-family: var(--font-mono); font-size: 10px; }
  .focus-clear:hover { color: var(--fg-dim); }
  .live { color: var(--fg-mute); }

  .log-list {
    flex: 1;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 6px 4px;
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.6;
  }

  .log-list::-webkit-scrollbar { width: 6px; }
  .log-list::-webkit-scrollbar-thumb { background: var(--panel-hi); border-radius: 4px; }
  .log-list::-webkit-scrollbar-thumb:hover { background: var(--line-hi); }

  .log-line {
    display: grid;
    grid-template-columns: 62px 44px 1fr;
    gap: 10px;
    padding: 2px 8px;
    border-radius: 3px;
    align-items: baseline;
    height: 26px;
  }

  .log-line:hover { background: rgba(255,255,255,0.025); }

  .ts  { color: var(--fg-faint); white-space: nowrap; }
  .msg { color: var(--fg-dim); word-break: break-word; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .lvl { font-weight: 600; letter-spacing: 0.04em; }
  .lvl.OK   { color: var(--good); }
  .lvl.INFO { color: var(--fg-mute); }
  .lvl.WARN { color: var(--warn); }
  .lvl.ERR  { color: var(--bad); }

  .empty {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--fg-mute);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .skel-row {
    height: 20px;
    margin: 3px 8px;
    border-radius: 3px;
    background: var(--panel-hi);
    animation: shimmer 1.4s ease-in-out infinite;
  }

  @keyframes shimmer { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
  .mono { font-family: var(--font-mono); }
</style>
