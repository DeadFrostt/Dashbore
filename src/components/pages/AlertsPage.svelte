<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import { Bell, Plus, Trash2, Play, Check, X, AlertTriangle, ArrowRight } from 'lucide-svelte'
  import Sparkline from '../Sparkline.svelte'
  import { history as metricsHistory } from '../../lib/store'

  type AlertMetric = 'cpu' | 'memory' | 'disk' | 'net_rx' | 'net_tx' | 'agent_down'
  type AlertOperator = 'gt' | 'lt'
  type AlertStatus = 'ok' | 'pending' | 'firing'

  interface AlertState { status: AlertStatus; breachCount: number; firedAt: string | null; lastValue: number; agentName: string }
  interface AlertRule { id: string; name: string; metric: AlertMetric; operator: AlertOperator; threshold: number; forSamples: number; webhookUrl: string; enabled: boolean; createdAt: string; state: AlertState }
  interface AlertEvent { id: string; ruleId: string; ruleName: string; type: 'fired' | 'resolved'; metric: AlertMetric; value: number; threshold: number; agentName: string; timestamp: string }

  const METRIC_LABELS: Record<AlertMetric, string> = {
    cpu: 'CPU %', memory: 'Memory %', disk: 'Disk %',
    net_rx: 'Net RX (Mb/s)', net_tx: 'Net TX (Mb/s)', agent_down: 'Agent Down',
  }
  const UNITS: Record<AlertMetric, string> = {
    cpu: '%', memory: '%', disk: '%', net_rx: ' Mb/s', net_tx: ' Mb/s', agent_down: '',
  }

  let rules: AlertRule[] = []
  let history: AlertEvent[] = []
  let loading = true
  let error: string | null = null
  let showForm = false
  let editingId: string | null = null
  let testingId: string | null = null
  let testResult: { id: string; ok: boolean; msg?: string } | null = null
  let deletingId: string | null = null
  let timer: ReturnType<typeof setInterval>

  // Form state
  const blank = () => ({
    name: '', metric: 'cpu' as AlertMetric, operator: 'gt' as AlertOperator,
    threshold: 85, forSamples: 2, webhookUrl: '', enabled: true,
  })
  let form = blank()
  let saving = false
  let formError: string | null = null

  async function fetch_() {
    try {
      const [r, h] = await Promise.all([
        fetch('/api/alerts/rules').then(r => r.json()),
        fetch('/api/alerts/history').then(r => r.json()),
      ])
      rules = r
      history = h
      error = null
    } catch (e: any) { error = e.message }
    finally { loading = false }
  }

  async function save() {
    if (!form.name.trim()) { formError = 'Name is required'; return }
    if (!form.webhookUrl.trim()) { formError = 'Webhook URL is required'; return }
    saving = true; formError = null
    try {
      const url = editingId ? `/api/alerts/rules/${editingId}` : '/api/alerts/rules'
      const method = editingId ? 'PUT' : 'POST'
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      if (!res.ok) { const d = await res.json(); formError = d.error ?? 'Failed'; return }
      await fetch_()
      closeForm()
    } catch (e: any) { formError = e.message }
    finally { saving = false }
  }

  async function toggle(rule: AlertRule) {
    await fetch(`/api/alerts/rules/${rule.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...rule, enabled: !rule.enabled }),
    })
    await fetch_()
  }

  async function remove(id: string) {
    deletingId = id
    await fetch(`/api/alerts/rules/${id}`, { method: 'DELETE' })
    await fetch_()
    deletingId = null
  }

  async function test(id: string) {
    testingId = id; testResult = null
    try {
      const res = await fetch(`/api/alerts/rules/${id}/test`, { method: 'POST' })
      const d = await res.json()
      testResult = { id, ok: d.ok ?? false, msg: d.error }
    } catch (e: any) { testResult = { id, ok: false, msg: e.message } }
    testingId = null
    setTimeout(() => { testResult = null }, 4000)
  }

  function startEdit(rule: AlertRule) {
    editingId = rule.id
    form = { name: rule.name, metric: rule.metric, operator: rule.operator, threshold: rule.threshold, forSamples: rule.forSamples, webhookUrl: rule.webhookUrl, enabled: rule.enabled }
    showForm = true
  }

  function closeForm() {
    showForm = false; editingId = null; form = blank(); formError = null
  }

  function fmtTime(iso: string) {
    const d = new Date(iso)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toTimeString().slice(0, 8)
  }

  function fmtDuration(iso: string | null) {
    if (!iso) return ''
    const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
    if (secs < 60) return `${secs}s`
    if (secs < 3600) return `${Math.floor(secs / 60)}m`
    if (secs < 86400) return `${Math.floor(secs / 3600)}h`
    return `${Math.floor(secs / 86400)}d`
  }

  function fmtDurationMs(ms: number | null): string {
    if (ms == null || ms < 0) return '—'
    const s = Math.floor(ms / 1000)
    if (s < 60) return `${s}s`
    if (s < 3600) return `${Math.floor(s / 60)}m`
    if (s < 86400) return `${Math.floor(s / 3600)}h`
    return `${Math.floor(s / 86400)}d`
  }

  function openLogsForEvent(ev: AlertEvent) {
    localStorage.setItem('shiganshina_logs_focus', JSON.stringify({
      query: `${ev.ruleName} ${ev.agentName}`,
      timestamp: ev.timestamp,
      metric: ev.metric,
      agentName: ev.agentName,
    }))
    window.dispatchEvent(new CustomEvent('shiganshina-open-logs'))
  }

  function isFlap(ev: AlertEvent): boolean {
    if (ev.type !== 'fired') return false
    const recent = history
      .filter(h => h.ruleId === ev.ruleId && h.type === 'fired')
      .sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp))
    const idx = recent.findIndex(r => r.id === ev.id)
    if (idx < 0 || idx === recent.length - 1) return false
    const prev = recent[idx + 1]
    return (+new Date(ev.timestamp) - +new Date(prev.timestamp)) <= 15 * 60 * 1000
  }

  function ruleStats(ruleId: string) {
    const evs = history
      .filter(h => h.ruleId === ruleId)
      .sort((a, b) => +new Date(a.timestamp) - +new Date(b.timestamp))
    let lastHealthy: string | null = null
    let lastFired: string | null = null
    const mttrSamples: number[] = []

    for (const ev of evs) {
      if (ev.type === 'fired') lastFired = ev.timestamp
      if (ev.type === 'resolved') {
        lastHealthy = ev.timestamp
        if (lastFired) {
          mttrSamples.push(+new Date(ev.timestamp) - +new Date(lastFired))
          lastFired = null
        }
      }
    }

    const mttr = mttrSamples.length
      ? Math.round(mttrSamples.reduce((a, b) => a + b, 0) / mttrSamples.length)
      : null

    const flaps = evs.filter(isFlap).length
    return { lastHealthy, mttr, flaps }
  }

  $: firing = rules.filter(r => r.state?.status === 'firing')
  $: enabled = rules.filter(r => r.enabled).length
  $: mh = $metricsHistory.data
  $: lastIncidentTs = history.find(h => h.type === 'fired')?.timestamp ?? null
  $: incidentMarker = (lastIncidentTs && mh?.timestamps?.length)
    ? Math.max(0, Math.min(1, (new Date(lastIncidentTs).getTime() - mh.timestamps[0]) / Math.max(1, mh.timestamps[mh.timestamps.length - 1] - mh.timestamps[0])))
    : null

  onMount(() => { fetch_(); timer = setInterval(fetch_, 30_000) })
  onDestroy(() => clearInterval(timer))
</script>

<div class="alerts-page">
  <!-- Header -->
  <div class="page-header">
    <div class="page-title">
      <Bell size={16} />
      <span>Alerts</span>
      {#if firing.length > 0}
        <span class="firing-badge">{firing.length} firing</span>
      {/if}
    </div>
    <div class="header-right">
      {#if !loading}
        <span class="stat-chip mono">{enabled}/{rules.length} enabled</span>
      {/if}
      <button class="btn-primary" on:click={() => { closeForm(); showForm = !showForm }}>
        <Plus size={12} />
        Add Rule
      </button>
    </div>
  </div>

  <!-- Firing alert banner -->
  {#if firing.length > 0}
    <div class="firing-banner">
      <AlertTriangle size={14} />
      <div class="firing-list">
        {#each firing as rule}
          <div class="firing-item">
            <span class="firing-name">{rule.name}</span>
            <span class="firing-val">{rule.state.lastValue.toFixed(1)}{UNITS[rule.metric]}</span>
            <span class="firing-age">{fmtDuration(rule.state.firedAt)}</span>
            <span class="firing-agent mono">{rule.state.agentName}</span>
          </div>
        {/each}
      </div>
    </div>
  {/if}

  {#if history.length > 0}
    <div class="incident-panel">
      <div class="incident-head">
        <span class="section-title" style="margin:0">Incident Context</span>
        <span class="mono incident-sub">failures, recoveries, flaps and metric spikes</span>
      </div>

      {#if mh}
        <div class="corr-grid">
          <div class="corr-row">
            <span class="mono">CPU</span>
            <div class="spark-wrap">
              <Sparkline data={mh.cpu} stroke="var(--warn)" height={34} fixedMin={0} fixedMax={100} />
              {#if incidentMarker != null}
                <span class="marker" style={`left:${incidentMarker * 100}%`} />
              {/if}
            </div>
          </div>
          <div class="corr-row">
            <span class="mono">MEM</span>
            <div class="spark-wrap">
              <Sparkline data={mh.memory} stroke="var(--accent)" height={34} fixedMin={0} fixedMax={100} />
              {#if incidentMarker != null}
                <span class="marker" style={`left:${incidentMarker * 100}%`} />
              {/if}
            </div>
          </div>
          <div class="corr-row">
            <span class="mono">NET</span>
            <div class="spark-wrap">
              <Sparkline data={mh.networkRx} stroke="var(--good)" height={34} />
              {#if incidentMarker != null}
                <span class="marker" style={`left:${incidentMarker * 100}%`} />
              {/if}
            </div>
          </div>
        </div>
      {/if}

      <div class="timeline">
        {#each history.slice(0, 12) as ev (ev.id)}
          <div class="tl-row">
            <span class="hist-dot {ev.type}" />
            <span class="mono tl-time">{fmtTime(ev.timestamp)}</span>
            <span class="tl-type {ev.type}">{ev.type === 'fired' ? 'FAILED' : 'RECOVERED'}</span>
            {#if isFlap(ev)}<span class="flap mono">FLAP</span>{/if}
            <span class="tl-name">{ev.ruleName}</span>
            <button class="tl-link" on:click={() => openLogsForEvent(ev)} title="Open logs around this event">
              logs <ArrowRight size={11} />
            </button>
          </div>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Add / Edit form -->
  {#if showForm}
    <div class="form-panel">
      <div class="form-title">{editingId ? 'Edit Rule' : 'New Alert Rule'}</div>
      <div class="form-grid">
        <label class="field">
          <span class="field-label">Name</span>
          <input class="field-input" bind:value={form.name} placeholder="High CPU" />
        </label>
        <label class="field">
          <span class="field-label">Metric</span>
          <select class="field-input" bind:value={form.metric}>
            {#each Object.entries(METRIC_LABELS) as [k, v]}
              <option value={k}>{v}</option>
            {/each}
          </select>
        </label>
        {#if form.metric !== 'agent_down'}
          <label class="field">
            <span class="field-label">Condition</span>
            <div class="row-2">
              <select class="field-input" bind:value={form.operator} style="max-width:80px">
                <option value="gt">&gt; above</option>
                <option value="lt">&lt; below</option>
              </select>
              <input class="field-input" type="number" bind:value={form.threshold} min="0" max="100000" />
            </div>
          </label>
          <label class="field">
            <span class="field-label">For N checks</span>
            <input class="field-input" type="number" bind:value={form.forSamples} min="1" max="10" style="max-width:80px" />
            <span class="field-hint">1 = immediate · each check = 60s</span>
          </label>
        {/if}
        <label class="field full">
          <span class="field-label">Webhook URL</span>
          <input class="field-input" bind:value={form.webhookUrl} placeholder="https://discord.com/api/webhooks/…" />
          <span class="field-hint">Discord webhooks auto-detected · or any HTTP POST endpoint</span>
        </label>
      </div>
      {#if formError}
        <div class="form-error">{formError}</div>
      {/if}
      <div class="form-actions">
        <button class="btn-secondary" on:click={closeForm}>Cancel</button>
        <button class="btn-primary" on:click={save} disabled={saving}>
          {saving ? 'Saving…' : editingId ? 'Update Rule' : 'Create Rule'}
        </button>
      </div>
    </div>
  {/if}

  <!-- Rules table -->
  {#if loading}
    <div class="rules-list">
      {#each [1,2,3] as _}
        <div class="rule-row skel-row">
          <div class="skel" style="width:30%;height:14px;border-radius:3px" />
          <div class="skel" style="width:15%;height:14px;border-radius:3px" />
        </div>
      {/each}
    </div>
  {:else if error}
    <div class="empty" style="color:var(--bad)">{error}</div>
  {:else if rules.length === 0}
    <div class="empty">
      <Bell size={28} style="color:var(--fg-faint)" />
      <span>No alert rules yet — add one above</span>
    </div>
  {:else}
    <div class="rules-list">
      {#each rules as rule (rule.id)}
        {@const st = rule.state ?? { status: 'ok', breachCount: 0, firedAt: null, lastValue: 0, agentName: '' }}
        {@const stats = ruleStats(rule.id)}
        <div class="rule-row" class:disabled={!rule.enabled}>
          <!-- Status dot -->
          <div class="status-col">
            <span class="dot {st.status}" title={st.status} />
          </div>

          <!-- Info -->
          <div class="info-col">
            <div class="rule-name">{rule.name}</div>
            <div class="rule-desc mono">
              {METRIC_LABELS[rule.metric]}
              {#if rule.metric !== 'agent_down'}
                {rule.operator === 'gt' ? '>' : '<'} {rule.threshold}{UNITS[rule.metric]}
                · {rule.forSamples} check{rule.forSamples > 1 ? 's' : ''}
              {/if}
            </div>
            <div class="rule-desc mono">
              last healthy {stats.lastHealthy ? fmtTime(stats.lastHealthy) : '—'} · mttr {fmtDurationMs(stats.mttr)}{#if stats.flaps > 0} · flaps {stats.flaps}{/if}
            </div>
          </div>

          <!-- Current value -->
          <div class="val-col mono">
            {#if rule.metric !== 'agent_down' && st.lastValue > 0}
              <span class="cur-val" class:over={st.status === 'firing'}>{st.lastValue.toFixed(1)}{UNITS[rule.metric]}</span>
            {:else if rule.metric === 'agent_down'}
              <span class="cur-val {st.status === 'firing' ? 'over' : ''}">{st.status === 'firing' ? 'down' : 'up'}</span>
            {:else}
              <span style="color:var(--fg-faint)">—</span>
            {/if}
            {#if st.status === 'firing' && st.firedAt}
              <span class="firing-dur">for {fmtDuration(st.firedAt)}</span>
            {/if}
          </div>

          <!-- Actions -->
          <div class="actions-col">
            <!-- Test webhook -->
            <button
              class="action-btn"
              class:ok={testResult?.id === rule.id && testResult.ok}
              class:fail={testResult?.id === rule.id && !testResult.ok}
              on:click={() => test(rule.id)}
              disabled={testingId === rule.id}
              title="Send test webhook"
            >
              {#if testingId === rule.id}
                <span class="spin-wrap"><Play size={12} /></span>
              {:else if testResult?.id === rule.id}
                {#if testResult.ok}<Check size={12} />{:else}<X size={12} />{/if}
              {:else}
                <Play size={12} />
              {/if}
            </button>

            <!-- Enable toggle -->
            <button class="action-btn toggle" class:active={rule.enabled} on:click={() => toggle(rule)} title={rule.enabled ? 'Disable' : 'Enable'}>
              {rule.enabled ? 'on' : 'off'}
            </button>

            <!-- Edit -->
            <button class="action-btn" on:click={() => startEdit(rule)} title="Edit">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>

            <!-- Delete -->
            <button class="action-btn danger" on:click={() => remove(rule.id)} disabled={deletingId === rule.id} title="Delete">
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}

  <!-- History -->
  {#if history.length > 0}
    <div class="section-title" style="margin-top:28px">Recent Events</div>
    <div class="history-list">
      {#each history.slice(0, 40) as ev (ev.id)}
        <div class="history-row">
          <span class="hist-dot {ev.type}" />
          <span class="hist-time mono">{fmtTime(ev.timestamp)}</span>
          <span class="hist-type {ev.type}">{ev.type === 'fired' ? 'FIRED' : 'OK'}</span>
          <span class="hist-name">{ev.ruleName}</span>
          <span class="hist-detail mono">{ev.value.toFixed(1)}{UNITS[ev.metric]} · {ev.agentName}</span>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .alerts-page { padding-bottom: 40px; }

  .page-header {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 16px; gap: 12px;
  }

  .page-title {
    display: flex; align-items: center; gap: 9px;
    font-size: 15px; font-weight: 600; letter-spacing: -0.01em;
  }

  .firing-badge {
    font-family: var(--font-mono); font-size: 10px;
    background: color-mix(in oklab, var(--bad), transparent 75%);
    color: var(--bad); border: 1px solid color-mix(in oklab, var(--bad), transparent 60%);
    border-radius: 20px; padding: 2px 8px; animation: pulse 2s ease-in-out infinite;
  }

  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.6} }

  .header-right { display: flex; align-items: center; gap: 8px; }

  .stat-chip {
    font-size: 11px; color: var(--fg-mute);
    background: var(--panel); border: 1px solid var(--line);
    border-radius: 20px; padding: 3px 10px;
  }

  .btn-primary {
    display: flex; align-items: center; gap: 6px;
    padding: 6px 12px; font-size: 12px; font-family: var(--font-mono);
    color: var(--fg); background: var(--accent-soft); border: 1px solid var(--accent-edge);
    border-radius: var(--radius-sm); transition: background var(--t), border-color var(--t);
  }
  .btn-primary:hover:not(:disabled) { background: color-mix(in oklab, var(--accent), transparent 75%); }
  .btn-primary:disabled { opacity: 0.5; cursor: default; }

  .btn-secondary {
    padding: 6px 14px; font-size: 12px; font-family: var(--font-mono);
    color: var(--fg-dim); background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius-sm); transition: color var(--t), border-color var(--t);
  }
  .btn-secondary:hover { color: var(--fg); border-color: var(--line-hi); }

  /* Firing banner */
  .firing-banner {
    display: flex; align-items: flex-start; gap: 10px;
    background: color-mix(in oklab, var(--bad), transparent 88%);
    border: 1px solid color-mix(in oklab, var(--bad), transparent 60%);
    border-radius: var(--radius); padding: 12px 16px;
    margin-bottom: 16px; color: var(--bad);
  }

  .firing-list { display: flex; flex-direction: column; gap: 4px; flex: 1; }

  .firing-item {
    display: flex; align-items: center; gap: 12px;
    font-family: var(--font-mono); font-size: 12px;
  }

  .firing-name { color: var(--fg); font-weight: 500; }
  .firing-val  { color: var(--bad); font-weight: 600; }
  .firing-age  { color: var(--fg-mute); }
  .firing-agent { color: var(--fg-faint); }

  /* Form */
  .form-panel {
    background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius); padding: var(--pad);
    margin-bottom: 16px;
  }

  .form-title {
    font-size: 13px; font-weight: 500; margin-bottom: 14px;
    color: var(--fg-dim);
  }

  .form-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 12px; margin-bottom: 12px;
  }

  .field { display: flex; flex-direction: column; gap: 5px; }
  .field.full { grid-column: 1 / -1; }

  .field-label {
    font-family: var(--font-mono); font-size: 10px; color: var(--fg-faint);
    text-transform: uppercase; letter-spacing: 0.1em;
  }

  .field-hint {
    font-family: var(--font-mono); font-size: 10px; color: var(--fg-faint);
    margin-top: 2px;
  }

  .field-input {
    background: var(--panel-lo); border: 1px solid var(--line);
    border-radius: var(--radius-sm); color: var(--fg);
    font-family: var(--font-mono); font-size: 12px;
    padding: 6px 9px; outline: none;
    transition: border-color var(--t);
  }
  .field-input:focus { border-color: var(--line-hi); }
  .field-input option { background: var(--panel); }

  .row-2 { display: flex; gap: 8px; }

  .form-error {
    font-family: var(--font-mono); font-size: 11px;
    color: var(--bad); margin-bottom: 10px;
  }

  .form-actions { display: flex; justify-content: flex-end; gap: 8px; }

  .incident-panel {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    padding: 12px 14px;
    margin-bottom: 16px;
  }

  .incident-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
    gap: 10px;
  }

  .incident-sub {
    font-size: 10px;
    color: var(--fg-faint);
  }

  .corr-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 6px;
    margin-bottom: 10px;
  }

  .corr-row {
    display: grid;
    grid-template-columns: 40px 1fr;
    align-items: center;
    gap: 8px;
    font-size: 10.5px;
    color: var(--fg-faint);
  }

  .spark-wrap {
    position: relative;
    height: 34px;
    border: 1px solid var(--line-soft);
    border-radius: 6px;
    overflow: hidden;
    background: var(--panel-lo);
  }

  .marker {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--bad);
    box-shadow: 0 0 6px color-mix(in oklab, var(--bad), transparent 35%);
  }

  .timeline {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--line-soft);
    border-radius: 6px;
    overflow: hidden;
  }

  .tl-row {
    display: grid;
    grid-template-columns: 10px 118px 80px 52px 1fr auto;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border-bottom: 1px solid var(--line-soft);
    font-size: 11.5px;
  }

  .tl-row:last-child { border-bottom: 0; }

  .tl-time { color: var(--fg-faint); font-size: 10px; }
  .tl-type.fired { color: var(--bad); font-family: var(--font-mono); font-size: 10px; }
  .tl-type.resolved { color: var(--good); font-family: var(--font-mono); font-size: 10px; }
  .tl-name { color: var(--fg-dim); }

  .flap {
    color: var(--warn);
    font-size: 9.5px;
  }

  .tl-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--fg-faint);
    font-family: var(--font-mono);
    font-size: 10px;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 2px 6px;
  }

  .tl-link:hover { color: var(--accent); border-color: var(--accent-edge); }

  /* Rules list */
  .rules-list {
    display: flex; flex-direction: column;
    border: 1px solid var(--line); border-radius: var(--radius);
    overflow: hidden;
  }

  .rule-row {
    display: grid;
    grid-template-columns: 28px 1fr 110px auto;
    align-items: center; gap: 12px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--line-soft);
    transition: background var(--t);
  }
  .rule-row:last-child { border-bottom: none; }
  .rule-row:hover { background: var(--panel-hi); }
  .rule-row.disabled { opacity: 0.5; }

  .skel-row { min-height: 52px; background: var(--panel); }

  .status-col { display: flex; align-items: center; justify-content: center; }

  .dot {
    width: 8px; height: 8px; border-radius: 50%;
    background: var(--fg-faint); flex-shrink: 0;
    transition: background var(--t), box-shadow var(--t);
  }
  .dot.ok      { background: var(--good); box-shadow: 0 0 6px color-mix(in oklab,var(--good),transparent 40%); }
  .dot.pending { background: var(--warn); }
  .dot.firing  { background: var(--bad);  box-shadow: 0 0 8px color-mix(in oklab,var(--bad),transparent 30%); animation: pulse 1.5s ease-in-out infinite; }

  .info-col { min-width: 0; }
  .rule-name { font-size: 13px; font-weight: 500; color: var(--fg); }
  .rule-desc { font-size: 10.5px; color: var(--fg-faint); margin-top: 2px; }

  .val-col { font-size: 12px; color: var(--fg-dim); display: flex; flex-direction: column; gap: 2px; }
  .cur-val { font-weight: 500; }
  .cur-val.over { color: var(--bad); }
  .firing-dur { font-size: 10px; color: var(--fg-faint); }

  .actions-col { display: flex; align-items: center; gap: 4px; }

  .action-btn {
    display: grid; place-items: center;
    width: 26px; height: 26px;
    border-radius: var(--radius-sm);
    color: var(--fg-mute); border: 1px solid transparent;
    transition: color var(--t), background var(--t), border-color var(--t);
    font-family: var(--font-mono); font-size: 10px;
  }
  .action-btn:hover:not(:disabled) { color: var(--fg); background: var(--panel-hi); border-color: var(--line); }
  .action-btn:disabled { opacity: 0.4; cursor: default; }
  .action-btn.ok   { color: var(--good); }
  .action-btn.fail { color: var(--bad); }
  .action-btn.danger:hover:not(:disabled) { color: var(--bad); border-color: color-mix(in oklab,var(--bad),transparent 60%); }
  .action-btn.toggle { width: auto; padding: 0 7px; }
  .action-btn.toggle.active { color: var(--good); border-color: color-mix(in oklab,var(--good),transparent 70%); }

  .spin-wrap { animation: spin 0.8s linear infinite; display: flex; }
  @keyframes spin { to { transform: rotate(360deg); } }

  /* History */
  .section-title {
    font-family: var(--font-mono); font-size: 10px; color: var(--fg-faint);
    text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: 8px;
  }

  .history-list {
    display: flex; flex-direction: column;
    border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden;
  }

  .history-row {
    display: grid;
    grid-template-columns: 10px 130px 50px 1fr auto;
    align-items: center; gap: 12px;
    padding: 7px 14px;
    border-bottom: 1px solid var(--line-soft);
    font-size: 12px;
  }
  .history-row:last-child { border-bottom: none; }
  .history-row:hover { background: var(--panel); }

  .hist-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
  .hist-dot.fired    { background: var(--bad); }
  .hist-dot.resolved { background: var(--good); }

  .hist-time { color: var(--fg-faint); font-size: 11px; }

  .hist-type { font-family: var(--font-mono); font-size: 10px; font-weight: 600; letter-spacing: 0.06em; }
  .hist-type.fired    { color: var(--bad); }
  .hist-type.resolved { color: var(--good); }

  .hist-name { color: var(--fg-dim); }
  .hist-detail { color: var(--fg-faint); font-size: 11px; text-align: right; }

  /* Misc */
  .empty {
    display: flex; flex-direction: column; align-items: center; gap: 12px;
    padding: 60px 20px; color: var(--fg-mute); font-size: 13px;
  }

  .skel { background: var(--panel-hi); animation: shimmer 1.4s ease-in-out infinite; }
  @keyframes shimmer { 0%,100%{opacity:.5} 50%{opacity:1} }
  .mono { font-family: var(--font-mono); }
</style>
