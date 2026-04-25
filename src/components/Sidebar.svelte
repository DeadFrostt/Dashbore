<script lang="ts">
  import { createEventDispatcher } from 'svelte'
  import { Grid, Wifi, HardDrive, Folder, Bell, Archive, Settings, Plus, Trash2, Activity, Globe, Pencil, Check, X, Bot } from 'lucide-svelte'
  import { agents, activeAgentId, removeAgent, renameAgent, system, docker } from '../lib/store'
  import AddAgent from './AddAgent.svelte'

  export let page = 'overview'
  let showAddAgent = false
  let editingAgentId: string | null = null
  let editingName = ''
  const dispatch = createEventDispatcher<{ navigate: string }>()

  $: activeAgent = $agents.find(a => a.id === $activeAgentId)
  $: hostname = $system.data?.hostname ?? activeAgent?.name ?? '—'
  $: containerCount = $docker.data ? `${$docker.data.running}/${$docker.data.total}` : '…'
  $: connected = !!$system.data

  const navItems = [
    { id: 'overview',   name: 'Overview',   icon: Grid },
    { id: 'hermes',     name: 'Hermes',     icon: Bot },
    { id: 'network',    name: 'Network',    icon: Wifi },
    { id: 'storage',    name: 'Storage',    icon: HardDrive },
    { id: 'processes',  name: 'Processes',  icon: Activity },
    { id: 'logs',       name: 'Logs',       icon: Folder },
    { id: 'alerts',     name: 'Alerts',     icon: Bell },
    { id: 'monitors',   name: 'Monitors',   icon: Globe },
    { id: 'backups',    name: 'Backups',    icon: Archive },
    { id: 'settings',   name: 'Settings',   icon: Settings },
  ]

  function confirmRemove(id: string, name: string) {
    if (confirm(`Remove agent "${name}"?`)) removeAgent(id)
  }

  function startRename(id: string, current: string) {
    editingAgentId = id
    editingName = current
  }

  function cancelRename() {
    editingAgentId = null
    editingName = ''
  }

  async function saveRename(id: string) {
    const next = editingName.trim()
    if (!next) return
    try {
      await renameAgent(id, next)
      cancelRename()
    } catch (e: any) {
      alert(e?.message ?? 'Failed to rename agent')
    }
  }
</script>

<aside class="sidebar">
  <div class="brand">
    <div class="brand-mark" />
    <div>
      <div class="brand-name">Shiganshina</div>
      <div class="brand-sub">{hostname}</div>
    </div>
  </div>

  <!-- Agent list -->
  <div class="nav-section">
    <div class="nav-title" style="display:flex;align-items:center;justify-content:space-between">
      <span>Agents</span>
      <button class="add-btn" title="Add agent" on:click={() => showAddAgent = !showAddAgent}>
        <Plus size={11} />
      </button>
    </div>

    {#if showAddAgent}
      <div style="padding: 4px 0 8px">
        <AddAgent on:done={() => showAddAgent = false} on:cancel={() => showAddAgent = false} />
      </div>
    {/if}

    {#if $agents.length === 0 && !showAddAgent}
      <div class="empty-agents">
        No agents yet — add one above
      </div>
    {/if}

    {#each $agents as agent (agent.id)}
      <div class="agent-row" class:active={agent.id === $activeAgentId}>
        {#if editingAgentId === agent.id}
          <div class="agent-edit">
            <span class="status-dot" class:on={agent.id === $activeAgentId && connected} />
            <input
              class="agent-input"
              type="text"
              bind:value={editingName}
              on:keydown={(e) => e.key === 'Enter' ? saveRename(agent.id) : e.key === 'Escape' ? cancelRename() : null}
            />
            <button class="row-btn" title="Save" on:click={() => saveRename(agent.id)}>
              <Check size={11} />
            </button>
            <button class="row-btn" title="Cancel" on:click={cancelRename}>
              <X size={11} />
            </button>
          </div>
        {:else}
          <button class="agent-btn" on:click={() => activeAgentId.set(agent.id)}>
            <span class="status-dot" class:on={agent.id === $activeAgentId && connected} />
            <span class="agent-name">{agent.name}</span>
          </button>
          <button class="row-btn" title="Rename" on:click={() => startRename(agent.id, agent.name)}>
            <Pencil size={11} />
          </button>
          <button class="row-btn remove" title="Remove" on:click={() => confirmRemove(agent.id, agent.name)}>
            <Trash2 size={11} />
          </button>
        {/if}
      </div>
    {/each}
  </div>

  <!-- Nav -->
  <div class="nav-section">
    <div class="nav-title">Views</div>
    {#each navItems as item (item.id)}
      <button
        class="nav-item"
        class:active={page === item.id}
        on:click={() => dispatch('navigate', item.id)}
      >
        <svelte:component this={item.icon} size={14} />
        <span>{item.name}</span>
      </button>
    {/each}
  </div>

  <div class="sidebar-foot">
    <div class="avatar">
      <span class="status-dot" class:on={connected} />
    </div>
    <div class="foot-meta">
      <span>{hostname}</span>
      <small>{$activeAgentId ? containerCount + ' containers' : 'no agent selected'}</small>
    </div>
  </div>
</aside>

<style>
  .sidebar {
    grid-row: 1 / span 2;
    grid-column: 1;
    border-right: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    padding: 14px 10px;
    background: var(--bg);
    overflow-y: auto;
  }

  .sidebar::-webkit-scrollbar { width: 0; }

  .brand {
    display: flex; align-items: center; gap: 10px;
    padding: 6px 8px 16px;
    border-bottom: 1px solid var(--line);
    flex-shrink: 0;
  }

  .brand-mark {
    width: 28px; height: 28px; border-radius: 7px;
    background: radial-gradient(120% 120% at 30% 20%, #1a1a1a 0%, #000 70%);
    border: 1px solid var(--line-hi);
    display: grid; place-items: center; position: relative; flex-shrink: 0;
  }

  .brand-mark::before {
    content: ''; width: 8px; height: 8px; border-radius: 50%;
    background: var(--accent); box-shadow: 0 0 12px var(--accent-edge);
  }

  .brand-name { font-weight: 600; letter-spacing: -0.01em; }
  .brand-sub  { font-family: var(--font-mono); font-size: 10.5px; color: var(--fg-mute); margin-top: 1px; }

  .nav-section { margin-top: 14px; }

  .nav-title {
    font-family: var(--font-mono);
    font-size: 10px; letter-spacing: 0.12em;
    color: var(--fg-faint); text-transform: uppercase;
    padding: 8px 10px 6px;
  }

  .add-btn {
    color: var(--fg-faint); padding: 2px 4px;
    border-radius: 4px; transition: color var(--t), background var(--t);
  }
  .add-btn:hover { color: var(--accent); }

  .empty-agents {
    font-size: 11px; color: var(--fg-faint);
    font-family: var(--font-mono); padding: 4px 10px 8px;
    line-height: 1.5;
  }

  .agent-row {
    display: flex; align-items: center;
    border-radius: var(--radius-sm);
    margin-bottom: 1px;
    transition: background var(--t);
    min-height: 34px;
  }

  .agent-row:hover { background: var(--panel); }
  .agent-row.active { background: var(--panel-hi); }

  .agent-btn {
    flex: 1; display: flex; align-items: center; gap: 8px;
    padding: 7px 10px; font-size: 12.5px; color: var(--fg-dim);
    text-align: left; background: none; border: none; cursor: pointer;
    font-family: inherit;
  }

  .agent-row.active .agent-btn { color: var(--fg); }

  .agent-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .agent-edit {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
  }

  .agent-input {
    flex: 1;
    min-width: 0;
    padding: 5px 8px;
    background: var(--panel-lo);
    border: 1px solid var(--line);
    border-radius: 5px;
    color: var(--fg);
    font-size: 12px;
    font-family: var(--font-sans);
  }

  .agent-input:focus {
    outline: none;
    border-color: var(--accent-edge);
  }

  .row-btn {
    padding: 6px 7px;
    color: var(--fg-faint);
    opacity: 0;
    transition: opacity var(--t), color var(--t), background var(--t);
    border-radius: 4px;
    flex-shrink: 0;
  }

  .agent-row:hover .row-btn,
  .agent-row:focus-within .row-btn,
  .agent-edit .row-btn {
    opacity: 1;
  }

  .row-btn:hover {
    color: var(--fg);
    background: var(--panel-hi);
  }

  .row-btn.remove:hover {
    color: var(--bad);
  }

  .nav-item {
    display: flex; align-items: center; gap: 10px;
    padding: 7px 10px; border-radius: var(--radius-sm);
    color: var(--fg-dim); font-size: 13px; width: 100%;
    transition: background var(--t), color var(--t);
    cursor: pointer; border: none; background: none; font-family: inherit;
  }

  .nav-item:hover  { background: var(--panel);    color: var(--fg); }
  .nav-item.active { background: var(--panel-hi); color: var(--fg); }

  .sidebar-foot {
    margin-top: auto; padding: 10px;
    border-top: 1px solid var(--line);
    display: flex; align-items: center; gap: 10px;
    flex-shrink: 0;
  }

  .avatar {
    width: 26px; height: 26px; border-radius: 50%;
    background: linear-gradient(135deg, #222, #0a0a0a);
    border: 1px solid var(--line-hi);
    display: grid; place-items: center; flex-shrink: 0;
  }

  .status-dot {
    width: 7px; height: 7px; border-radius: 50%;
    background: var(--fg-faint); transition: background var(--t);
  }

  .status-dot.on {
    background: var(--good);
    box-shadow: 0 0 6px color-mix(in oklab, var(--good), transparent 40%);
  }

  .foot-meta { display: flex; flex-direction: column; line-height: 1.2; font-size: 12.5px; min-width: 0; }
  .foot-meta span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .foot-meta small { color: var(--fg-mute); font-size: 11px; font-family: var(--font-mono); }
</style>
