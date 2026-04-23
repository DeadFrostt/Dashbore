<script lang="ts">
  import { createEventDispatcher } from 'svelte'
  import { Plus, X, CheckCircle, AlertCircle, Loader } from 'lucide-svelte'
  import { api } from '../lib/api'
  import { addAgent } from '../lib/store'

  const dispatch = createEventDispatcher()

  let name = ''
  let url = ''
  let secret = ''

  let state: 'idle' | 'pinging' | 'pinged' | 'saving' | 'error' = 'idle'
  let pingError = ''

  async function ping() {
    if (!url.trim() || !secret.trim()) return
    state = 'pinging'
    pingError = ''
    const result = await api.agents.ping(url.trim(), secret.trim())
    if (result.ok) {
      state = 'pinged'
    } else {
      state = 'error'
      pingError = result.error ?? 'Unreachable'
    }
  }

  async function save() {
    if (!name.trim() || !url.trim() || !secret.trim()) return
    state = 'saving'
    try {
      await addAgent(name.trim(), url.trim(), secret.trim())
      name = ''; url = ''; secret = ''
      state = 'idle'
      dispatch('done')
    } catch (e: any) {
      state = 'error'
      pingError = e.message
    }
  }

  $: canPing = url.trim().length > 0 && secret.trim().length > 0
  $: canSave = state === 'pinged' && name.trim().length > 0
</script>

<div class="panel">
  <div class="panel-head">
    <span>Add Agent</span>
    <button on:click={() => dispatch('cancel')}><X size={14} /></button>
  </div>

  <div class="fields">
    <label>
      <span>Name</span>
      <input type="text" placeholder="e.g. home-nas" bind:value={name} />
    </label>
    <label>
      <span>Agent URL</span>
      <input type="text" placeholder="http://192.168.1.10:3001" bind:value={url} on:input={() => state = 'idle'} />
    </label>
    <label>
      <span>Secret</span>
      <input type="password" placeholder="AGENT_SECRET value" bind:value={secret} on:input={() => state = 'idle'} />
    </label>
  </div>

  {#if state === 'error'}
    <div class="msg err"><AlertCircle size={13} /> {pingError}</div>
  {:else if state === 'pinged'}
    <div class="msg ok"><CheckCircle size={13} /> Agent reachable</div>
  {/if}

  <div class="actions">
    <button class="btn-ghost" disabled={!canPing || state === 'pinging'} on:click={ping}>
      {#if state === 'pinging'}<Loader size={13} />{/if}
      {state === 'pinging' ? 'Testing…' : 'Test connection'}
    </button>
    <button class="btn-primary" disabled={!canSave || state === 'saving'} on:click={save}>
      <Plus size={13} />
      {state === 'saving' ? 'Adding…' : 'Add agent'}
    </button>
  </div>
</div>

<style>
  .panel {
    background: var(--panel);
    border: 1px solid var(--line-hi);
    border-radius: var(--radius);
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fg-dim);
  }

  .panel-head button {
    color: var(--fg-faint);
    padding: 2px;
    border-radius: 4px;
    transition: color var(--t);
  }

  .panel-head button:hover { color: var(--fg); }

  .fields { display: flex; flex-direction: column; gap: 8px; }

  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  label span {
    font-size: 10.5px;
    font-family: var(--font-mono);
    color: var(--fg-mute);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  input {
    padding: 7px 10px;
    background: var(--panel-lo);
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--fg);
    font-family: var(--font-sans);
    font-size: 12.5px;
    transition: border-color var(--t);
    width: 100%;
  }

  input:focus { outline: none; border-color: var(--accent); }

  .msg {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11.5px;
    padding: 6px 8px;
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
  }

  .msg.ok  { color: var(--good); background: color-mix(in oklab, var(--good), transparent 88%); }
  .msg.err { color: var(--bad);  background: color-mix(in oklab, var(--bad),  transparent 88%); }

  .actions {
    display: flex;
    gap: 8px;
  }

  .btn-ghost {
    flex: 1;
    padding: 7px 12px;
    font-size: 12px;
    color: var(--fg-dim);
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: transparent;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    transition: border-color var(--t), color var(--t);
  }

  .btn-ghost:hover:not(:disabled) { border-color: var(--line-hi); color: var(--fg); }
  .btn-ghost:disabled { opacity: 0.4; cursor: not-allowed; }

  .btn-primary {
    flex: 1;
    padding: 7px 12px;
    font-size: 12px;
    color: var(--accent);
    border: 1px solid var(--accent-edge);
    border-radius: var(--radius-sm);
    background: var(--accent-soft);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    transition: background var(--t);
  }

  .btn-primary:hover:not(:disabled) { background: var(--accent-edge); }
  .btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
</style>
