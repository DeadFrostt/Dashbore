import { writable } from 'svelte/store'

interface ClientPrefs {
  theme: string
  density: number
  animations: boolean
  view: 'grid' | 'list'
  pollingInterval: number   // ms
  defaultLogLines: number
  siteLabel: string
  pinnedMonitors: string[]
  cardOrder: string[]
  cardSizes: Record<string, { span: number; height: number }>
  hiddenCards: string[]
}

const KEY = 'shiganshina_prefs'

export const DEFAULTS: ClientPrefs = {
  theme: 'signal-red',
  density: 7,
  animations: true,
  view: 'grid',
  pollingInterval: 15_000,
  defaultLogLines: 150,
  siteLabel: 'Shiganshina',
  pinnedMonitors: [],
  cardOrder: [],
  cardSizes: {},
  hiddenCards: [],
}

function load(): ClientPrefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { ...DEFAULTS }
  }
}

const _store = writable<ClientPrefs>(load())

export const prefs = {
  subscribe: _store.subscribe,
  patch(partial: Partial<ClientPrefs>) {
    _store.update(v => {
      const next = { ...v, ...partial }
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  },
  reset() {
    localStorage.setItem(KEY, JSON.stringify(DEFAULTS))
    _store.set({ ...DEFAULTS })
  },
}
