<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import './styles/global.css'
  import Sidebar from './components/Sidebar.svelte'
  import Topbar from './components/Topbar.svelte'
  import Hero from './components/Hero.svelte'
  import MetricBand from './components/MetricBand.svelte'
  import Grid from './components/Grid.svelte'
  import TweaksPanel from './components/TweaksPanel.svelte'
  import HermesPage from './components/pages/HermesPage.svelte'
  import BackupsPage from './components/pages/BackupsPage.svelte'
  import NetworkPage from './components/pages/NetworkPage.svelte'
  import LogsPage from './components/pages/LogsPage.svelte'
  import AlertsPage from './components/pages/AlertsPage.svelte'
  import MonitorsPage from './components/pages/MonitorsPage.svelte'
  import SettingsPage from './components/pages/SettingsPage.svelte'
  import StoragePage from './components/pages/StoragePage.svelte'
  import ProcessPage from './components/pages/ProcessPage.svelte'
  import LoginPage from './components/pages/LoginPage.svelte'
  import { startPolling, stopPolling, loadAgents } from './lib/store'
  import { prefs } from './lib/clientSettings'
  import { authClient } from './lib/auth-client'

  let tweaksOpen = false
  let page = 'overview'
  let mounted = false
  let currentInterval = $prefs.pollingInterval

  let sessionUser: { name: string; email: string } | null = null
  let authLoading = true

  $: document.body.setAttribute('data-accent', $prefs.theme)
  $: document.body.style.setProperty('--d', String($prefs.density))
  $: document.body.setAttribute('data-anim', $prefs.animations ? 'on' : 'off')
  $: document.body.classList.toggle('list-view', $prefs.view === 'list')

  $: if (mounted && $prefs.pollingInterval !== currentInterval) {
    currentInterval = $prefs.pollingInterval
    stopPolling()
    startPolling(currentInterval)
  }

  onMount(() => {
    const openLogs = () => {
      page = 'logs'
    }
    window.addEventListener('shiganshina-open-logs', openLogs)

    void (async () => {
      const { data } = await authClient.getSession()
      sessionUser = data?.user ?? null
      authLoading = false

      if (sessionUser) {
        await loadAgents()
        startPolling($prefs.pollingInterval)
      }

      mounted = true
    })()

    return () => {
      window.removeEventListener('shiganshina-open-logs', openLogs)
    }
  })

  onDestroy(stopPolling)

  async function signOut() {
    await authClient.signOut()
    sessionUser = null
    stopPolling()
  }

  const handleTweakChange = (e: CustomEvent<{ key: string; value: any }>) => {
    prefs.patch({ [e.detail.key]: e.detail.value })
  }
</script>

{#if authLoading}
  <div class="auth-loading">
    <div class="auth-spinner" />
  </div>
{:else if !sessionUser}
  <LoginPage />
{:else}
  <div class="app">
    <Sidebar {page} on:navigate={e => (page = e.detail)} />
    <Topbar {page} onTweaks={() => (tweaksOpen = !tweaksOpen)} {tweaksOpen} onNavigate={(p) => (page = p)} {sessionUser} {signOut} />

    <main class="main">
      {#if page === 'backups'}
        <BackupsPage />
      {:else if page === 'hermes'}
        <HermesPage />
      {:else if page === 'network'}
        <NetworkPage animations={$prefs.animations} />
      {:else if page === 'storage'}
        <StoragePage />
      {:else if page === 'processes'}
        <ProcessPage />
      {:else if page === 'logs'}
        <LogsPage />
      {:else if page === 'alerts'}
        <AlertsPage />
      {:else if page === 'monitors'}
        <MonitorsPage animations={$prefs.animations} pollingInterval={$prefs.pollingInterval} />
      {:else if page === 'settings'}
        <SettingsPage />
      {:else}
        <Hero />
        <MetricBand animations={$prefs.animations} />
        <Grid animations={$prefs.animations} view={$prefs.view} />
        <footer class="footer">
          <span>{$prefs.siteLabel} · homelab control · v1.0.0</span>
          <span>drag any widget header to rearrange · layout saved to this device</span>
        </footer>
      {/if}
    </main>

    {#if tweaksOpen}
      <TweaksPanel
        theme={$prefs.theme}
        density={$prefs.density}
        animations={$prefs.animations}
        view={$prefs.view}
        on:change={handleTweakChange}
      />
    {/if}
  </div>
{/if}

<style>
  .auth-loading {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg);
  }

  .auth-spinner {
    width: 20px;
    height: 20px;
    border: 2px solid var(--line);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }

  @keyframes spin { to { transform: rotate(360deg); } }

  .app {
    display: grid;
    grid-template-columns: 232px 1fr;
    grid-template-rows: 56px 1fr;
    height: 100vh;
    width: 100vw;
  }

  .main {
    grid-row: 2;
    grid-column: 2;
    overflow: auto;
    padding: var(--pad) calc(var(--pad) + 6px) calc(var(--pad) + 40px);
  }

  .main::-webkit-scrollbar { width: 10px; height: 10px; }
  .main::-webkit-scrollbar-thumb { background: #161616; border-radius: 10px; border: 2px solid #000; }
  .main::-webkit-scrollbar-thumb:hover { background: #222; }

  .footer {
    margin-top: 24px;
    display: flex;
    justify-content: space-between;
    color: var(--fg-faint);
    font-family: var(--font-mono);
    font-size: 10.5px;
    letter-spacing: 0.05em;
  }
</style>
