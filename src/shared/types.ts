export type WindowMode = 'normal' | 'private';

export type ThemeMode = 'system' | 'light' | 'dark';

export type ThemePreset = 'matte-graphite' | 'crisp-light' | 'warm-espresso' | 'nordic-slate';

export type LayoutMode = 'sidebar' | 'top';

export type SpaceId = 'personal' | 'work' | 'fun';

export type VibeSoundMode = 'off' | 'rain' | 'lofi' | 'whitenoise';

export type SearchEngineId = 'duckduckgo' | 'startpage' | 'brave' | 'google' | 'custom';

export type PermissionType =
  | 'camera'
  | 'microphone'
  | 'geolocation'
  | 'notifications'
  | 'clipboard-read'
  | 'clipboard-sanitized-write'
  | 'usb'
  | 'hid'
  | 'media'
  | 'unknown';

export type PermissionDecision = 'allow' | 'block' | 'allow-once';

export type WebRtcPolicy = 'disable_non_proxied_udp' | 'default_public_interface_only' | 'default';

export interface CustomSearchEngine {
  id: string;
  name: string;
  queryUrl: string;
}

export interface SearchEngineConfig {
  id: SearchEngineId;
  name: string;
  queryUrl: string;
  suggestUrl?: string;
}

export interface RemoteShortcut {
  title: string;
  url: string;
}

export type TargetPlatform = 'windows' | 'macos' | 'linux';
export type VpnProtocol = 'socks5h' | 'socks5' | 'https' | 'http';

export interface VpnProfile {
  id: string;
  name: string;
  protocol: VpnProtocol;
  host: string;
  port: number;
  username?: string;
  password?: string;
}

export interface PrivateVpnState {
  enabled: boolean;
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  killSwitch: boolean;
  activeProfileId: string | null;
  profiles: VpnProfile[];
  latencyMs?: number;
  exitIp?: string;
  errorMessage?: string;
}

export type FestivalPreset = 'default' | 'diwali' | 'eid' | 'christmas';
export type BannerMode = 'temporary' | 'permanent';
export type BannerStatus = 'active' | 'archived' | 'expired';

export interface TargetingRule {
  targetPlatforms: TargetPlatform[];
  minVersion?: string;
  maxVersion?: string;
}

export interface AppReleaseConfig {
  latestVersion: string;
  minRequiredVersion?: string;
  releaseNotes: string;
  downloadUrl: string;
  sha256?: string;
  targetPlatforms: TargetPlatform[];
  rolloutEnabled: boolean;
  publishedAt: number;
}

export type UpdateLifecycleState = 'idle' | 'available' | 'downloading' | 'verifying' | 'ready' | 'error';

export interface UpdateStatus {
  state: UpdateLifecycleState;
  release: AppReleaseConfig | null;
  mandatory: boolean;
  progressPercent: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  installerPath?: string;
  errorMessage?: string;
  dismissedVersion?: string;
}

export interface BannerRecord {
  id: string;
  mode: BannerMode;
  title: string;
  message: string;
  imageUrl?: string;
  imageKey?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  bgColor?: string;
  startsAt?: number | null;
  expiresAt?: number | null;
  status: BannerStatus;
  createdAt: number;
  publishRevision: number;
  targeting?: TargetingRule;
}

export interface DailyRotationItem {
  id: string;
  title: string;
  quote: string;
  imageUrl?: string;
  bgColor?: string;
}

export interface KillSwitchConfig {
  disableRemoteThemes: boolean;
  pauseTelemetry: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface ConfigSnapshot {
  id: string;
  version: number;
  createdAt: number;
  label: string;
  config: RemoteConfig;
}

export interface RemoteConfig {
  version: number;
  updatedAt: number;
  themePreset: ThemePreset;
  accentColor: string;
  festivalPreset: FestivalPreset;
  greetingText: string;
  newTabMascotEnabled: boolean;
  newTabTagline: string;
  newTabBackground: string;
  newTabOverlayOpacity: number;
  newTabOverlayBlur: number;
  announcement: {
    id: string;
    enabled: boolean;
    message: string;
    linkUrl?: string;
    linkText?: string;
  };
  banners: BannerRecord[];
  dailyRotation: DailyRotationItem[];
  activeDailyRotation?: DailyRotationItem | null;
  appRelease: AppReleaseConfig | null;
  targeting: TargetingRule;
  killSwitch: KillSwitchConfig;
  featuredShortcuts: RemoteShortcut[];
  featureFlags: {
    splitView: boolean;
    vibeMode: boolean;
  };
}

export interface BrowserSettings {
  general: {
    searchEngine: SearchEngineId;
    customSearchUrl: string;
    customSearchEngineId: string;
    customSearchEngines: CustomSearchEngine[];
    homepage: string;
    language: string;
    restoreSessionOnStartup: boolean;
    startupBehavior: 'restore' | 'newtab' | 'homepage';
    showBookmarksBar: boolean;
    showHomeButton: boolean;
  };
  appearance: {
    theme: ThemeMode;
    themePreset: ThemePreset;
    layoutMode: LayoutMode;
    sidebarCollapsed: boolean;
    accentColor: string;
    compactTabs: boolean;
    newTabBackground: string;
    showClock: boolean;
    showShortcuts: boolean;
    showPrivacyStats: boolean;
    showMascot: boolean;
  };
  privacy: {
    httpsFirst: boolean;
    blockThirdPartyCookies: boolean;
    stripTrackingParams: boolean;
    fingerprintingResistance: boolean;
    threatProtection: boolean;
    webrtcPolicy: WebRtcPolicy;
  };
  privateMode: {
    blockThirdPartyCookies: boolean;
    clearOnClose: boolean;
    vpn: {
      enabled: boolean;
      killSwitch: boolean;
      activeProfileId: string | null;
      profiles: VpnProfile[];
    };
  };
  telemetry: {
    enabled: boolean;
    allowLiveAdminThemes: boolean;
    serverUrl: string;
  };
  adblock: {
    enabled: boolean;
    cosmeticEnabled: boolean;
    autoUpdateLists: boolean;
    filterListUrls: string[];
    customRules: string[];
    siteAllowlist: string[];
  };
  performance: {
    tabSuspensionEnabled: boolean;
    tabSuspensionMinutes: number;
    hardwareAcceleration: boolean;
  };
  downloads: {
    defaultPath: string;
    askWhereToSave: boolean;
  };
  extensions: {
    developerMode: boolean;
  };
  shortcuts: Record<string, string>;
}

export interface TabInfo {
  id: string;
  windowId: number;
  wcId: number;
  title: string;
  url: string;
  favicon: string;
  thumbnailDataUrl: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  pinned: boolean;
  muted: boolean;
  audible: boolean;
  suspended: boolean;
  scrollY: number;
  zoomFactor: number;
  readerMode: boolean;
  isDuplicate: boolean;
  blockedCount: number;
  blockedAds: number;
  blockedTrackers: number;
  isHttps: boolean;
  insecureWarning: boolean;
  lastActiveAt: number;
  spaceId: SpaceId;
}

export interface SplitViewState {
  enabled: boolean;
  secondaryTabId: string | null;
  ratio: number;
}

export interface RemoteConfigStatus {
  connected: boolean;
  lastSyncedAt: number;
  config: RemoteConfig;
}

export interface NewTabShortcut {
  id: number;
  title: string;
  url: string;
  position: number;
  createdAt: number;
}

export interface OmniboxSuggestion {
  title: string;
  url: string;
  kind: 'tab' | 'bookmark' | 'history' | 'search';
  tabId?: string;
}

export interface ClosedTabRecord {
  title: string;
  url: string;
  favicon: string;
  pinned: boolean;
  closedAt: number;
}

export interface BookmarkFolder {
  id: number;
  name: string;
  parentId: number | null;
  position: number;
  createdAt: number;
}

export interface BookmarkItem {
  id: number;
  title: string;
  url: string;
  folderId: number | null;
  position: number;
  favicon: string;
  createdAt: number;
}

export interface HistoryItem {
  id: number;
  title: string;
  url: string;
  favicon: string;
  visitCount: number;
  lastVisitedAt: number;
}

export type HistoryClearRange = 'hour' | '24h' | '7d' | 'all';

export interface FindInPageResult {
  activeMatchOrdinal: number;
  matches: number;
  finalUpdate: boolean;
}

export interface DownloadItem {
  id: string;
  fileName: string;
  url: string;
  savePath: string;
  totalBytes: number;
  receivedBytes: number;
  speedBytesPerSec: number;
  state: 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted';
  isPrivate: boolean;
  windowId: number;
  startedAt: number;
}

export interface PermissionRecord {
  id: number;
  origin: string;
  permission: string;
  decision: PermissionDecision;
  updatedAt: number;
}

export interface ExtensionInfo {
  id: string;
  name: string;
  version: string;
  description: string;
  manifestVersion: number;
  iconDataUrl: string;
  path: string;
  enabled: boolean;
  permissions: string[];
}

export interface SystemVersions {
  app: string;
  electron: string;
  chrome: string;
  node: string;
}

export interface AdblockStats {
  totalBlockedAds: number;
  totalBlockedTrackers: number;
  totalBlockedRequests: number;
  estimatedBandwidthSavedBytes: number;
  perSiteCounts: Record<string, number>;
  tabBlockedDomains: string[];
  lastListUpdateAt: number;
  activeRulesCount: number;
}

export interface CosmeticRuleRecord {
  id: number;
  hostname: string;
  selector: string;
  createdAt: number;
}

export interface ErrorPageInfo {
  tabId: string;
  errorCode: number;
  errorType: 'offline' | 'dns' | 'invalid_url' | 'ssl' | 'timeout' | 'proxy' | 'crashed' | 'http_warning' | 'unknown';
  description: string;
  url: string;
}

export interface ReaderArticle {
  title: string;
  byline: string;
  siteName: string;
  content: string;
  textContent: string;
  excerpt: string;
}

export interface ShortcutShortcut {
  id: string;
  title: string;
  url: string;
}
