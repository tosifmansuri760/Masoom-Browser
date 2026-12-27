import type { BrowserSettings, RemoteConfig, SearchEngineConfig, SearchEngineId } from './types';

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

export const DEFAULT_REMOTE_CONFIG: RemoteConfig = {
  version: 1,
  updatedAt: 0,
  themePreset: 'matte-graphite',
  accentColor: '#9ca3af',
  festivalPreset: 'default',
  greetingText: '',
  newTabMascotEnabled: true,
  newTabTagline: 'Your friendly private browser',
  newTabBackground: 'default',
  newTabOverlayOpacity: 0.35,
  newTabOverlayBlur: 0,
  announcement: {
    id: '',
    enabled: false,
    message: '',
    linkUrl: '',
    linkText: ''
  },
  banners: [],
  dailyRotation: [],
  activeDailyRotation: null,
  appRelease: null,
  targeting: {
    targetPlatforms: ['windows', 'macos', 'linux']
  },
  killSwitch: {
    disableRemoteThemes: false,
    pauseTelemetry: false,
    maintenanceMode: false,
    maintenanceMessage: 'Masoom services are undergoing brief maintenance. Local browsing remains available.'
  },
  featuredShortcuts: [
    { title: 'YouTube', url: 'https://www.youtube.com' },
    { title: 'GitHub', url: 'https://github.com' },
    { title: 'Discord', url: 'https://discord.com' },
    { title: 'ChatGPT', url: 'https://chatgpt.com' }
  ],
  featureFlags: {
    splitView: true,
    vibeMode: true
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
    showBookmarksBar: false,
    showHomeButton: true
  },
  appearance: {
    theme: 'dark',
    themePreset: 'matte-graphite',
    layoutMode: 'sidebar',
    sidebarCollapsed: false,
    accentColor: '#9ca3af',
    compactTabs: false,
    newTabBackground: 'default',
    showClock: true,
    showShortcuts: true,
    showPrivacyStats: true,
    showMascot: true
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
    clearOnClose: true,
    vpn: {
      enabled: false,
      killSwitch: true,
      activeProfileId: null,
      profiles: []
    }
  },
  telemetry: {
    enabled: true,
    allowLiveAdminThemes: true,
    serverUrl:
      (typeof process !== 'undefined' && process.env?.VITE_MASOOM_SERVER_URL) ||
      'http://127.0.0.1:4782'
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
    commandPalette: 'CmdOrCtrl+K',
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
