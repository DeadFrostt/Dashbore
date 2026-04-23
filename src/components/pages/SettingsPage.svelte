<script lang="ts">
  import { onMount } from 'svelte'
  import { Settings, Palette, LayoutGrid, Bell, Shield, Info, RefreshCw, RotateCcw, Check, Send, Lock } from 'lucide-svelte'
  import { prefs, DEFAULTS } from '../../lib/clientSettings'

  let defaultWebhookUrl = ''
  let webhookSaving = false
  let webhookSaved = false

  let gatusUrl = ''
  let gatusSaving = false
  let gatusSaved = false

  let smtpHost = ''
  let smtpPort = 587
  let smtpSecure = false
  let smtpUser = ''
  let smtpPass = ''
  let smtpFrom = ''
  let smtpTo = ''
  let smtpSaving = false
  let smtpSaved = false
  let smtpTesting = false
  let smtpTestResult: { ok: boolean; error?: string } | null = null

  const accents = [
    { id: 'signal-red', color: 'oklch(0.64 0.22 22)',  label: 'Signal Red' },
    { id: 'mono',       color: '#ffffff',               label: 'Mono'       },
    { id: 'green',      color: 'oklch(0.78 0.18 155)',  label: 'Green'      },
    { id: 'blue',       color: 'oklch(0.72 0.17 245)',  label: 'Blue'       },
    { id: 'amber',      color: 'oklch(0.78 0.17 60)',   label: 'Amber'      },
    { id: 'violet',     color: 'oklch(0.72 0.18 300)',  label: 'Violet'     },
  ]

  const pollingOptions = [
    { value: 5_000,  label: '5 seconds'  },
    { value: 10_000, label: '10 seconds' },
    { value: 15_000, label: '15 seconds' },
    { value: 30_000, label: '30 seconds' },
    { value: 60_000, label: '60 seconds' },
  ]

  const logLineOptions = [
    { value: 50,  label: '50 lines'  },
    { value: 80,  label: '80 lines'  },
    { value: 150, label: '150 lines' },
    { value: 200, label: '200 lines' },
  ]

  function onDensityInput(e: Event) {
    prefs.patch({ density: parseInt((e.target as HTMLInputElement).value) })
  }
  function onSiteLabelInput(e: Event) {
    const v = (e.target as HTMLInputElement).value
    prefs.patch({ siteLabel: v || DEFAULTS.siteLabel })
  }
  function onPollingChange(e: Event) {
    prefs.patch({ pollingInterval: parseInt((e.target as HTMLSelectElement).value) })
  }
  function onLogLinesChange(e: Event) {
    prefs.patch({ defaultLogLines: parseInt((e.target as HTMLSelectElement).value) })
  }

  async function loadServerSettings() {
    try {
      const res = await fetch('/api/settings')
      const data = await res.json()
      defaultWebhookUrl = data.defaultWebhookUrl ?? ''
      gatusUrl = data.gatusUrl ?? ''
      const s = data.smtp ?? {}
      smtpHost   = s.host   ?? ''
      smtpPort   = s.port   ?? 587
      smtpSecure = s.secure ?? false
      smtpUser   = s.user   ?? ''
      smtpPass   = s.pass   ?? ''
      smtpFrom   = s.from   ?? ''
      smtpTo     = s.to     ?? ''
    } catch {}
  }

  async function saveWebhook() {
    webhookSaving = true
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultWebhookUrl }),
      })
      webhookSaved = true
      setTimeout(() => { webhookSaved = false }, 2500)
    } catch {}
    webhookSaving = false
  }

  async function saveGatus() {
    gatusSaving = true
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gatusUrl }),
      })
      gatusSaved = true
      setTimeout(() => { gatusSaved = false }, 2500)
    } catch {}
    gatusSaving = false
  }

  async function saveSmtp() {
    smtpSaving = true
    smtpTestResult = null
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          smtp: {
            host: smtpHost, port: smtpPort, secure: smtpSecure,
            user: smtpUser, pass: smtpPass, from: smtpFrom, to: smtpTo,
          },
        }),
      })
      smtpSaved = true
      setTimeout(() => { smtpSaved = false }, 2500)
    } catch {}
    smtpSaving = false
  }

  async function testSmtp() {
    // Save first so the server uses latest values
    await saveSmtp()
    smtpTesting = true
    smtpTestResult = null
    try {
      const res = await fetch('/api/settings/smtp/test', { method: 'POST' })
      smtpTestResult = await res.json()
    } catch (e: any) {
      smtpTestResult = { ok: false, error: e.message }
    }
    smtpTesting = false
    setTimeout(() => { smtpTestResult = null }, 6000)
  }

  function resetAppearance() {
    prefs.patch({ theme: DEFAULTS.theme, density: DEFAULTS.density, animations: DEFAULTS.animations, view: DEFAULTS.view })
  }
  function resetAll() {
    if (confirm('Reset all settings to defaults?')) prefs.reset()
  }

  onMount(loadServerSettings)
</script>

<div class="settings-page">

  <div class="page-header">
    <div class="page-title"><Settings size={16} /><span>Settings</span></div>
  </div>

  <!-- Appearance -->
  <section class="section">
    <div class="section-header"><Palette size={13} /><span>Appearance</span></div>

    <div class="row">
      <div class="row-label">
        <span>Accent colour</span>
        <small>Theme colour used across the dashboard</small>
      </div>
      <div class="swatch-row">
        {#each accents as a (a.id)}
          <button
            class="swatch"
            class:active={$prefs.theme === a.id}
            style="background:{a.color}"
            title={a.label}
            on:click={() => prefs.patch({ theme: a.id })}
          ></button>
        {/each}
      </div>
    </div>

    <div class="row">
      <div class="row-label">
        <span>Density <span class="mono dim">{$prefs.density}/10</span></span>
        <small>Controls padding and spacing throughout the UI</small>
      </div>
      <div class="slider-wrap">
        <span class="mono mute">compact</span>
        <input type="range" min="3" max="10" step="1" value={$prefs.density} on:input={onDensityInput} />
        <span class="mono mute">spacious</span>
      </div>
    </div>

    <div class="row">
      <div class="row-label">
        <span>Animations</span>
        <small>Transitions, sparklines, and skeleton loaders</small>
      </div>
      <button
        class="toggle" class:on={$prefs.animations}
        on:click={() => prefs.patch({ animations: !$prefs.animations })}
        role="switch" aria-checked={$prefs.animations}
      ><span class="toggle-knob" /></button>
    </div>

    <div class="row">
      <div class="row-label">
        <span>Default view</span>
        <small>How cards are arranged on the overview page</small>
      </div>
      <div class="seg">
        <button class:on={$prefs.view === 'grid'} on:click={() => prefs.patch({ view: 'grid' })}>Grid</button>
        <button class:on={$prefs.view === 'list'} on:click={() => prefs.patch({ view: 'list' })}>List</button>
      </div>
    </div>

    <div class="row last">
      <div class="row-label">
        <span>Reset appearance</span>
        <small>Restore theme, density, animations and view to defaults</small>
      </div>
      <button class="btn-ghost" on:click={resetAppearance}><RotateCcw size={12} /> Reset</button>
    </div>
  </section>

  <!-- Dashboard -->
  <section class="section">
    <div class="section-header"><LayoutGrid size={13} /><span>Dashboard</span></div>

    <div class="row">
      <div class="row-label">
        <span>Site label</span>
        <small>Displayed in the sidebar brand and footer</small>
      </div>
      <input class="text-input" value={$prefs.siteLabel} placeholder="Shiganshina" on:input={onSiteLabelInput} />
    </div>

    <div class="row">
      <div class="row-label">
        <span>Polling interval</span>
        <small>How often live metrics are refreshed from agents</small>
      </div>
      <select class="select-input" value={$prefs.pollingInterval} on:change={onPollingChange}>
        {#each pollingOptions as opt (opt.value)}
          <option value={opt.value}>{opt.label}</option>
        {/each}
      </select>
    </div>

    <div class="row">
      <div class="row-label">
        <span>Gatus URL</span>
        <small>Provide your external Gatus API (e.g. `http://100.x:8386`) to activate the Service Uptime card</small>
      </div>
      <div class="input-btn-row">
        <input
          class="text-input"
          bind:value={gatusUrl}
          placeholder="http://10.0.0.x:8386"
          on:keydown={e => e.key === 'Enter' && saveGatus()}
        />
        <button class="btn-ghost" class:saved={gatusSaved} on:click={saveGatus} disabled={gatusSaving}>
          {#if gatusSaved}<Check size={12} /> Saved{:else}<RefreshCw size={12} /> Save{/if}
        </button>
      </div>
    </div>

    <div class="row last">
      <div class="row-label">
        <span>Default log lines</span>
        <small>Initial number of lines the Logs page fetches</small>
      </div>
      <select class="select-input" value={$prefs.defaultLogLines} on:change={onLogLinesChange}>
        {#each logLineOptions as opt (opt.value)}
          <option value={opt.value}>{opt.label}</option>
        {/each}
      </select>
    </div>
  </section>

  <!-- Notifications -->
  <section class="section">
    <div class="section-header"><Bell size={13} /><span>Notifications</span></div>

    <!-- Webhook -->
    <div class="row">
      <div class="row-label">
        <span>Default webhook URL</span>
        <small>Pre-fills webhook field when creating new alert rules. Discord format auto-detected.</small>
      </div>
      <div class="input-btn-row">
        <input
          class="text-input"
          bind:value={defaultWebhookUrl}
          placeholder="https://discord.com/api/webhooks/..."
          on:keydown={e => e.key === 'Enter' && saveWebhook()}
        />
        <button class="btn-ghost" class:saved={webhookSaved} on:click={saveWebhook} disabled={webhookSaving}>
          {#if webhookSaved}<Check size={12} /> Saved{:else}<RefreshCw size={12} /> Save{/if}
        </button>
      </div>
    </div>

    <!-- SMTP sub-header -->
    <div class="sub-header">
      <span>SMTP email alerts</span>
    </div>

    <div class="row">
      <div class="row-label">
        <span>SMTP server</span>
        <small>Hostname and port of your outgoing mail server</small>
      </div>
      <div class="placeholder-row">
        <input class="text-input sm" bind:value={smtpHost} placeholder="smtp.example.com" />
        <input class="text-input xs" bind:value={smtpPort} type="number" min="1" max="65535" placeholder="587" />
      </div>
    </div>

    <div class="row">
      <div class="row-label">
        <span>Encryption</span>
        <small>Use TLS on connect (port 465) instead of STARTTLS (port 587)</small>
      </div>
      <button
        class="toggle" class:on={smtpSecure}
        on:click={() => { smtpSecure = !smtpSecure; if (smtpSecure) smtpPort = 465; else smtpPort = 587 }}
        role="switch" aria-checked={smtpSecure}
      >
        <span class="toggle-knob" />
      </button>
    </div>

    <div class="row">
      <div class="row-label">
        <span>SMTP credentials</span>
        <small>Username and app password for authentication</small>
      </div>
      <div class="placeholder-row">
        <input class="text-input sm" bind:value={smtpUser} placeholder="user@example.com" />
        <input class="text-input sm" type="password" bind:value={smtpPass} placeholder="app password" />
      </div>
    </div>

    <div class="row">
      <div class="row-label">
        <span>From address</span>
        <small>The From header on outgoing alert emails (defaults to username)</small>
      </div>
      <input class="text-input" bind:value={smtpFrom} placeholder="alerts@example.com" />
    </div>

    <div class="row">
      <div class="row-label">
        <span>Alert recipients</span>
        <small>Comma-separated list of addresses that receive alert emails</small>
      </div>
      <input class="text-input" bind:value={smtpTo} placeholder="you@example.com, oncall@example.com" />
    </div>

    <div class="row last smtp-actions">
      <div class="row-label">
        <span>Save &amp; test</span>
        <small>Saves the SMTP config and sends a test email to the recipients above</small>
      </div>
      <div class="smtp-btn-row">
        {#if smtpTestResult}
          <span class="test-result" class:ok={smtpTestResult.ok} class:fail={!smtpTestResult.ok}>
            {smtpTestResult.ok ? '✓ Email sent' : `✗ ${smtpTestResult.error ?? 'Failed'}`}
          </span>
        {/if}
        <button class="btn-ghost" class:saved={smtpSaved} on:click={saveSmtp} disabled={smtpSaving}>
          {#if smtpSaved}<Check size={12} /> Saved{:else}<RefreshCw size={12} /> Save{/if}
        </button>
        <button class="btn-ghost send-test" on:click={testSmtp} disabled={smtpTesting || !smtpHost || !smtpTo}>
          <Send size={12} />
          {smtpTesting ? 'Sending…' : 'Send test'}
        </button>
      </div>
    </div>

    <!-- Telegram — still coming soon -->
    <div class="sub-header">
      <span>Telegram <span class="soon-badge">Soon</span></span>
    </div>

    <div class="row coming-soon">
      <div class="row-label">
        <span>Telegram bot token</span>
        <small>Push alerts to a Telegram chat or group</small>
      </div>
      <input class="text-input" placeholder="1234567890:ABCdef..." disabled />
    </div>

    <div class="row coming-soon last">
      <div class="row-label">
        <span>Telegram chat ID</span>
        <small>The chat or group that receives alert messages</small>
      </div>
      <input class="text-input" placeholder="-1001234567890" disabled />
    </div>
  </section>

  <!-- Security -->
  <section class="section">
    <div class="section-header"><Shield size={13} /><span>Security</span></div>

    <div class="row coming-soon">
      <div class="row-label">
        <span>Dashboard password <span class="soon-badge">Soon</span></span>
        <small>Protect access with a single shared password</small>
      </div>
      <button class="btn-ghost" disabled>Configure</button>
    </div>

    <div class="row coming-soon">
      <div class="row-label">
        <span>Session timeout <span class="soon-badge">Soon</span></span>
        <small>Auto-logout after a period of inactivity</small>
      </div>
      <select class="select-input" disabled>
        <option>Never</option><option>1 hour</option><option>8 hours</option><option>24 hours</option>
      </select>
    </div>

    <div class="row coming-soon last">
      <div class="row-label">
        <span>Read-only API keys <span class="soon-badge">Soon</span></span>
        <small>Generate tokens for external integrations and automations</small>
      </div>
      <button class="btn-ghost" disabled>Manage keys</button>
    </div>
  </section>

  <!-- About -->
  <section class="section">
    <div class="section-header"><Info size={13} /><span>About</span></div>

    <div class="row">
      <div class="row-label"><span>Version</span></div>
      <span class="mono mute">v1.0.0</span>
    </div>

    <div class="row">
      <div class="row-label"><span>Stack</span></div>
      <span class="mono mute">Svelte 4 · Elysia · Bun</span>
    </div>

    <div class="row last">
      <div class="row-label">
        <span>Reset all settings</span>
        <small>Clear every preference and return to factory defaults</small>
      </div>
      <button class="btn-danger" on:click={resetAll}>Reset everything</button>
    </div>
  </section>

</div>

<style>
  .settings-page { padding-bottom: 60px; max-width: 800px; }

  .page-header { display: flex; align-items: center; margin-bottom: 24px; }

  .page-title {
    display: flex; align-items: center; gap: 9px;
    font-size: 15px; font-weight: 600; letter-spacing: -0.01em;
  }

  /* Section card */
  .section {
    background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius); margin-bottom: var(--gap); overflow: hidden;
  }

  .section-header {
    display: flex; align-items: center; gap: 8px;
    padding: 11px 16px 10px; border-bottom: 1px solid var(--line);
    font-family: var(--font-mono); font-size: 10.5px; color: var(--fg-faint);
    text-transform: uppercase; letter-spacing: 0.12em;
    background: var(--panel-lo);
  }

  /* Sub-header inside a section */
  .sub-header {
    padding: 8px 16px 7px;
    font-family: var(--font-mono); font-size: 10px; color: var(--fg-faint);
    text-transform: uppercase; letter-spacing: 0.1em;
    background: var(--panel-lo);
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line-soft);
  }

  /* Row */
  .row {
    display: flex; align-items: center; justify-content: space-between;
    gap: 24px; padding: 13px 16px;
    border-bottom: 1px solid var(--line-soft);
    min-height: 58px; transition: background var(--t);
  }
  .row:hover { background: rgba(255,255,255,0.012); }
  .row.last { border-bottom: none; }
  .row.coming-soon { opacity: 0.42; pointer-events: none; }

  .row-label {
    display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1;
  }
  .row-label > span { font-size: 13px; color: var(--fg); }
  .row-label > small {
    font-size: 11px; color: var(--fg-mute); font-family: var(--font-mono); line-height: 1.4;
  }

  /* Appearance controls */
  .swatch-row { display: flex; gap: 7px; flex-shrink: 0; }

  .swatch {
    width: 22px; height: 22px; border-radius: 50%;
    border: 1.5px solid rgba(255,255,255,0.12);
    cursor: pointer; position: relative;
    transition: transform var(--t);
  }
  .swatch:hover { transform: scale(1.1); }
  .swatch.active::after {
    content: ''; position: absolute; inset: -4px;
    border-radius: 50%; border: 1.5px solid var(--accent);
  }

  .slider-wrap { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
  .slider-wrap input[type='range'] { width: 120px; accent-color: var(--accent); cursor: pointer; }

  .toggle {
    position: relative; width: 36px; height: 20px;
    background: var(--panel-hi); border-radius: 999px;
    border: 1px solid var(--line-hi); cursor: pointer; flex-shrink: 0;
    transition: background var(--t), border-color var(--t);
  }
  .toggle.on { background: var(--accent-soft); border-color: var(--accent-edge); }

  .toggle-knob {
    position: absolute; top: 2px; left: 2px;
    width: 14px; height: 14px; border-radius: 50%;
    background: var(--fg-faint);
    transition: transform var(--t), background var(--t);
  }
  .toggle.on .toggle-knob { transform: translateX(16px); background: var(--accent); }

  .seg {
    display: flex; background: var(--panel-lo);
    border: 1px solid var(--line); border-radius: 7px; padding: 2px; flex-shrink: 0;
  }
  .seg button {
    padding: 4px 14px; font-size: 11.5px; color: var(--fg-mute);
    border-radius: 5px; font-family: var(--font-mono);
    background: none; border: none; cursor: pointer;
    transition: background var(--t), color var(--t);
  }
  .seg button.on { background: var(--panel-hi); color: var(--fg); }

  /* Inputs */
  .text-input {
    background: var(--panel-lo); border: 1px solid var(--line);
    border-radius: var(--radius-sm); color: var(--fg);
    font-family: var(--font-mono); font-size: 11.5px;
    padding: 6px 10px; outline: none; width: 280px; min-width: 0;
    transition: border-color var(--t);
  }
  .text-input:focus { border-color: var(--line-hi); }
  .text-input.sm { width: 170px; }
  .text-input.xs { width: 70px; }
  .text-input:disabled { opacity: 0.35; cursor: not-allowed; }

  .select-input {
    background: var(--panel-lo); border: 1px solid var(--line);
    border-radius: var(--radius-sm); color: var(--fg-dim);
    font-family: var(--font-mono); font-size: 11.5px;
    padding: 6px 10px; outline: none; cursor: pointer; flex-shrink: 0;
    transition: border-color var(--t);
  }
  .select-input:focus { border-color: var(--line-hi); }
  .select-input option { background: var(--panel); }
  .select-input:disabled { opacity: 0.35; cursor: not-allowed; }

  .input-btn-row { display: flex; align-items: center; gap: 8px; }
  .placeholder-row { display: flex; gap: 8px; }

  /* SMTP actions row */
  .smtp-actions { flex-wrap: wrap; }
  .smtp-btn-row { display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: wrap; }

  .test-result {
    font-family: var(--font-mono); font-size: 11px;
    padding: 4px 10px; border-radius: var(--radius-sm);
    border: 1px solid var(--line);
  }
  .test-result.ok   { color: var(--good); border-color: color-mix(in oklab, var(--good), transparent 55%); background: color-mix(in oklab, var(--good), transparent 88%); }
  .test-result.fail { color: var(--bad);  border-color: color-mix(in oklab, var(--bad),  transparent 55%); background: color-mix(in oklab, var(--bad),  transparent 88%); max-width: 300px; word-break: break-all; }

  /* Buttons */
  .btn-ghost {
    display: flex; align-items: center; gap: 6px;
    padding: 6px 12px; font-size: 11.5px; font-family: var(--font-mono);
    color: var(--fg-dim); background: var(--panel-hi); border: 1px solid var(--line);
    border-radius: var(--radius-sm); flex-shrink: 0; white-space: nowrap;
    transition: color var(--t), border-color var(--t);
  }
  .btn-ghost:hover:not(:disabled) { color: var(--fg); border-color: var(--line-hi); }
  .btn-ghost:disabled { opacity: 0.35; cursor: not-allowed; }
  .btn-ghost.saved { color: var(--good); border-color: color-mix(in oklab,var(--good),transparent 55%); }

  .send-test:not(:disabled) { color: var(--accent); border-color: var(--accent-edge); }
  .send-test:hover:not(:disabled) { background: var(--accent-soft); }

  .btn-danger {
    padding: 6px 12px; font-size: 11.5px; font-family: var(--font-mono);
    color: var(--bad); border-radius: var(--radius-sm); flex-shrink: 0;
    background: color-mix(in oklab,var(--bad),transparent 88%);
    border: 1px solid color-mix(in oklab,var(--bad),transparent 65%);
    transition: background var(--t);
  }
  .btn-danger:hover { background: color-mix(in oklab,var(--bad),transparent 78%); }

  .soon-badge {
    font-family: var(--font-mono); font-size: 9px; text-transform: uppercase;
    letter-spacing: 0.06em; vertical-align: middle; margin-left: 6px;
    background: var(--panel-hi); border: 1px solid var(--line);
    color: var(--fg-faint); border-radius: 3px; padding: 1px 5px;
  }

  .mono { font-family: var(--font-mono); font-size: 11.5px; }
  .dim  { color: var(--fg-dim); }
  .mute { color: var(--fg-mute); }
</style>
