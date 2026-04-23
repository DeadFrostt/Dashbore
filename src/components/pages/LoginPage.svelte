<script lang="ts">
  import { LogIn } from 'lucide-svelte'
  import { authClient } from '../../lib/auth-client'

  let loading = false
  let error: string | null = null

  async function signIn() {
    loading = true
    error = null
    try {
      await authClient.signIn.oauth2({
        providerId: 'oidc',
        callbackURL: '/',
      })
    } catch (e: any) {
      error = e.message ?? 'Sign-in failed'
      loading = false
    }
  }
</script>

<div class="login-wrap">
  <div class="login-card">
    <div class="brand">
      <div class="brand-dot" />
      <span class="brand-name">Shiganshina</span>
    </div>

    <p class="subtitle">homelab control</p>

    {#if error}
      <div class="error">{error}</div>
    {/if}

    <button class="sign-in-btn" on:click={signIn} disabled={loading}>
      {#if loading}
        <span class="spinner" />
        <span>Redirecting…</span>
      {:else}
        <LogIn size={14} />
        <span>Sign in with OIDC</span>
      {/if}
    </button>
  </div>
</div>

<style>
  .login-wrap {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg);
  }

  .login-card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 40px 48px;
    width: 320px;
    display: flex;
    flex-direction: column;
    gap: 0;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 6px;
  }

  .brand-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
    flex-shrink: 0;
  }

  .brand-name {
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--fg);
  }

  .subtitle {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--fg-faint);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    margin: 0 0 32px 18px;
  }

  .error {
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--bad);
    background: oklch(from var(--bad) l c h / 0.08);
    border: 1px solid oklch(from var(--bad) l c h / 0.2);
    border-radius: var(--radius-sm);
    padding: 8px 12px;
    margin-bottom: 14px;
  }

  .sign-in-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    padding: 10px 16px;
    background: var(--accent);
    color: #000;
    font-size: 13px;
    font-weight: 500;
    border-radius: var(--radius-sm);
    border: none;
    cursor: pointer;
    transition: opacity var(--t);
  }

  .sign-in-btn:hover:not(:disabled) { opacity: 0.85; }
  .sign-in-btn:disabled { opacity: 0.5; cursor: not-allowed; }

  .spinner {
    width: 13px;
    height: 13px;
    border: 2px solid rgba(0, 0, 0, 0.3);
    border-top-color: #000;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin { to { transform: rotate(360deg); } }
</style>
