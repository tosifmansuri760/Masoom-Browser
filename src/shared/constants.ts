import type { BrowserSettings, SearchEngineConfig, SearchEngineId } from './types';

export const SEARCH_ENGINES: Record<SearchEngineId, SearchEngineConfig> = {
  duckduckgo: {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    queryUrl: 'https://duckduckgo.com/?q=',
    suggestUrl: 'https://duckduckgo.com/ac/?q='
  },
  startpage: {
    id: 'startpage',
    name: 'Startpage',
    queryUrl: 'https://www.startpage.com/sp/search?query='
  },
  brave: {
    id: 'brave',
    name: 'Brave Search',
    queryUrl: 'https://search.brave.com/search?q='
  },
  google: {
    id: 'google',
    name: 'Google',
    queryUrl: 'https://www.google.com/search?q='
  },
  custom: {
    id: 'custom',
    name: 'Custom Search Engine',
    queryUrl: 'https://duckduckgo.com/?q='
  }
};

export const DEFAULT_SETTINGS: BrowserSettings = {
  general: {
    searchEngine: 'duckduckgo',
    customSearchUrl: '',
    customSearchEngineId: '',
    customSearchEngines: [],
    homepage: 'masoom://newtab',
    language: 'en-US',
    restoreSessionOnStartup: true,
    startupBehavior: 'restore',
    showBookmarksBar: true,
    showHomeButton: true
  },
  appearance: {
    theme: 'system',
    accentColor: '#6366f1',
    compactTabs: false,
    newTabBackground: 'default',
    showClock: true,
    showShortcuts: true,
    showPrivacyStats: true
  },
  privacy: {
    httpsFirst: true,
    blockThirdPartyCookies: true,
    stripTrackingParams: true,
    fingerprintingResistance: true,
    threatProtection: true,
    webrtcPolicy: 'disable_non_proxied_udp'
  },
  privateMode: {
    blockThirdPartyCookies: true,
    clearOnClose: true
  },
  tor: {
    mode: 'auto',
    autoConnect: true,
    socksHost: '127.0.0.1',
    socksPort: 9050,
    controlPort: 9051,
    controlPassword: '',
    binaryPath: '',
    useBridges: false,
    bridges: []
  },
  adblock: {
    enabled: true,
    cosmeticEnabled: true,
    autoUpdateLists: true,
    filterListUrls: [
      'https://easylist.to/easylist/easylist.txt',
      'https://easylist.to/easylist/easyprivacy.txt'
    ],
    customRules: [
      '! Add EasyList / uBlock rules below, one per line',
      '! Example: ||ads.example.com^ or @@||trusted.example.com^'
    ],
    siteAllowlist: []
  },
  performance: {
    tabSuspensionEnabled: true,
    tabSuspensionMinutes: 15,
    hardwareAcceleration: true
  },
  downloads: {
    defaultPath: '',
    askWhereToSave: false
  },
  extensions: {
    developerMode: false
  },
  shortcuts: {
    newTab: 'CmdOrCtrl+T',
    closeTab: 'CmdOrCtrl+W',
    restoreTab: 'CmdOrCtrl+Shift+T',
    newWindow: 'CmdOrCtrl+N',
    newPrivateWindow: 'CmdOrCtrl+Shift+N',
    newTorWindow: 'CmdOrCtrl+Alt+N',
    focusOmnibox: 'CmdOrCtrl+L',
    reloadTab: 'CmdOrCtrl+R',
    bookmarkPage: 'CmdOrCtrl+D',
    openHistory: 'CmdOrCtrl+H',
    openDownloads: 'CmdOrCtrl+J',
    findInPage: 'CmdOrCtrl+F',
    printPage: 'CmdOrCtrl+P',
    toggleFullscreen: 'F11',
    toggleDevTools: 'F12'
  }
};

export const TRACKING_PARAMS_TO_STRIP = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'ref_src',
  'yclid',
  '_hsenc',
  '_hsmi'
]);
