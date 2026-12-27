import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/channels';
import type {
  AdblockStats,
  BookmarkFolder,
  BookmarkItem,
  BrowserSettings,
  CosmeticRuleRecord,
  DownloadItem,
  ErrorPageInfo,
  ExtensionInfo,
  FindInPageResult,
  HistoryClearRange,
  HistoryItem,
  NewTabShortcut,
  OmniboxSuggestion,
  PermissionDecision,
  PermissionRecord,
  PrivateVpnState,
  ReaderArticle,
  RemoteConfigStatus,
  SpaceId,
  SplitViewState,
  SystemVersions,
  TabInfo,
  UpdateStatus,
  VpnProfile,
  WindowMode
} from '../shared/types';

export interface WindowInitPayload {
  windowId: number;
  mode: WindowMode;
  platform: NodeJS.Platform;
  appVersion: string;
  settings: BrowserSettings;
  bookmarks: { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] };
  adblockStats: AdblockStats;
  remoteConfig: RemoteConfigStatus;
  dismissedBanners: Record<string, number>;
  updateStatus?: UpdateStatus;
  privateVpnState?: PrivateVpnState;
}

const api = {
  // Window
  newWindow: (mode: WindowMode, initialUrl?: string) => ipcRenderer.invoke(IPC.WINDOW_NEW, { mode, initialUrl }),
  minimizeWindow: (windowId: number) => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE, windowId),
  maximizeWindow: (windowId: number) => ipcRenderer.invoke(IPC.WINDOW_MAXIMIZE, windowId),
  closeWindow: (windowId: number) => ipcRenderer.invoke(IPC.WINDOW_CLOSE, windowId),
  toggleFullscreen: (windowId: number) => ipcRenderer.invoke(IPC.WINDOW_FULLSCREEN, windowId),
  setChromeMetrics: (windowId: number, topOffset: number, leftOffset: number, overlayOpen: boolean) =>
    ipcRenderer.invoke(IPC.WINDOW_CHROME_METRICS, { windowId, topOffset, leftOffset, overlayOpen }),
  setDefaultBrowser: () => ipcRenderer.invoke(IPC.WINDOW_SET_DEFAULT_BROWSER) as Promise<boolean>,

  // Tabs
  newTab: (windowId: number, url?: string, spaceId?: SpaceId) =>
    ipcRenderer.invoke(IPC.TAB_NEW, { windowId, url, spaceId }),
  closeTab: (windowId: number, tabId: string) => ipcRenderer.invoke(IPC.TAB_CLOSE, { windowId, tabId }),
  switchTab: (windowId: number, tabId: string) => ipcRenderer.invoke(IPC.TAB_SWITCH, { windowId, tabId }),
  switchTabByIndex: (windowId: number, index: number) =>
    ipcRenderer.invoke(IPC.TAB_SWITCH_INDEX, { windowId, index }),
  switchTabRelative: (windowId: number, delta: 1 | -1) =>
    ipcRenderer.invoke(IPC.TAB_SWITCH_RELATIVE, { windowId, delta }),
  duplicateTab: (windowId: number, tabId: string) => ipcRenderer.invoke(IPC.TAB_DUPLICATE, { windowId, tabId }),
  pinTab: (windowId: number, tabId: string) => ipcRenderer.invoke(IPC.TAB_PIN, { windowId, tabId }),
  muteTab: (windowId: number, tabId: string) => ipcRenderer.invoke(IPC.TAB_MUTE, { windowId, tabId }),
  reorderTab: (windowId: number, fromIndex: number, toIndex: number) =>
    ipcRenderer.invoke(IPC.TAB_REORDER, { windowId, fromIndex, toIndex }),
  restoreClosedTab: (windowId: number) => ipcRenderer.invoke(IPC.TAB_RESTORE_CLOSED, windowId),
  navigate: (windowId: number, input: string, tabId?: string) =>
    ipcRenderer.invoke(IPC.TAB_NAVIGATE, { windowId, tabId, input }),
  goBack: (windowId: number) => ipcRenderer.invoke(IPC.TAB_BACK, windowId),
  goForward: (windowId: number) => ipcRenderer.invoke(IPC.TAB_FORWARD, windowId),
  reload: (windowId: number) => ipcRenderer.invoke(IPC.TAB_RELOAD, windowId),
  stop: (windowId: number) => ipcRenderer.invoke(IPC.TAB_STOP, windowId),
  zoom: (windowId: number, delta: number) => ipcRenderer.invoke(IPC.TAB_ZOOM, { windowId, delta }),
  findInPage: (windowId: number, text: string, forward = true, matchCase = false, findNext = false) =>
    ipcRenderer.invoke(IPC.TAB_FIND, { windowId, text, forward, matchCase, findNext }),
  stopFindInPage: (windowId: number) => ipcRenderer.invoke(IPC.TAB_STOP_FIND, windowId),
  printPage: (windowId: number) => ipcRenderer.invoke(IPC.TAB_PRINT, windowId),
  saveAsPdf: (windowId: number) => ipcRenderer.invoke(IPC.TAB_SAVE_PDF, windowId) as Promise<string | null>,
  toggleDevTools: (windowId: number) => ipcRenderer.invoke(IPC.TAB_DEVTOOLS, windowId),
  toggleReaderMode: (windowId: number) =>
    ipcRenderer.invoke(IPC.TAB_READER_TOGGLE, windowId) as Promise<ReaderArticle | null>,

  // New Tab Shortcuts (SQLite persisted)
  getShortcuts: () => ipcRenderer.invoke(IPC.SHORTCUTS_GET) as Promise<NewTabShortcut[]>,
  addShortcut: (title: string, url: string) =>
    ipcRenderer.invoke(IPC.SHORTCUTS_ADD, { title, url }) as Promise<NewTabShortcut[]>,
  updateShortcut: (id: number, title: string, url: string) =>
    ipcRenderer.invoke(IPC.SHORTCUTS_UPDATE, { id, title, url }) as Promise<NewTabShortcut[]>,
  removeShortcut: (id: number) => ipcRenderer.invoke(IPC.SHORTCUTS_REMOVE, id) as Promise<NewTabShortcut[]>,

  // Omnibox
  suggest: (windowId: number, query: string) =>
    ipcRenderer.invoke(IPC.OMNIBOX_SUGGEST, { windowId, query }) as Promise<OmniboxSuggestion[]>,

  // Spaces, Split View & Remote Config
  setTabSpace: (windowId: number, tabId: string, spaceId: SpaceId) =>
    ipcRenderer.invoke(IPC.TAB_SET_SPACE, { windowId, tabId, spaceId }),
  switchSpace: (windowId: number, spaceId: SpaceId) =>
    ipcRenderer.invoke(IPC.SPACE_SWITCH, { windowId, spaceId }),
  toggleSplitView: (windowId: number, secondaryTabId?: string | null) =>
    ipcRenderer.invoke(IPC.SPLIT_VIEW_TOGGLE, { windowId, secondaryTabId }) as Promise<SplitViewState>,
  setSplitRatio: (windowId: number, ratio: number) =>
    ipcRenderer.invoke(IPC.SPLIT_VIEW_SET_RATIO, { windowId, ratio }) as Promise<SplitViewState>,
  getRemoteConfig: () => ipcRenderer.invoke(IPC.REMOTE_CONFIG_GET) as Promise<RemoteConfigStatus>,
  dismissBanner: (bannerId: string, publishRevision: number) =>
    ipcRenderer.invoke(IPC.REMOTE_BANNER_DISMISS, { bannerId, publishRevision }) as Promise<Record<string, number>>,
  getDismissedBanners: () =>
    ipcRenderer.invoke(IPC.REMOTE_BANNER_DISMISSED_GET) as Promise<Record<string, number>>,
  getUpdateStatus: () => ipcRenderer.invoke(IPC.UPDATER_GET_STATUS) as Promise<UpdateStatus>,
  startUpdateDownload: () => ipcRenderer.invoke(IPC.UPDATER_START_DOWNLOAD) as Promise<UpdateStatus>,
  restartAndInstallUpdate: () => ipcRenderer.invoke(IPC.UPDATER_RESTART_INSTALL) as Promise<boolean>,
  dismissUpdate: () => ipcRenderer.invoke(IPC.UPDATER_DISMISS) as Promise<void>,

  // Private Mode VPN
  getPrivateVpnState: () => ipcRenderer.invoke(IPC.PRIVATE_VPN_GET_STATE) as Promise<PrivateVpnState>,
  togglePrivateVpn: (enabled: boolean, killSwitch?: boolean) =>
    ipcRenderer.invoke(IPC.PRIVATE_VPN_TOGGLE, { enabled, killSwitch }) as Promise<PrivateVpnState>,
  testPrivateVpn: () => ipcRenderer.invoke(IPC.PRIVATE_VPN_TEST) as Promise<PrivateVpnState>,
  addPrivateVpnProfile: (profile: Omit<VpnProfile, 'id'>) =>
    ipcRenderer.invoke(IPC.PRIVATE_VPN_ADD_PROFILE, profile) as Promise<PrivateVpnState>,
  removePrivateVpnProfile: (id: string) =>
    ipcRenderer.invoke(IPC.PRIVATE_VPN_REMOVE_PROFILE, id) as Promise<PrivateVpnState>,
  selectPrivateVpnProfile: (id: string) =>
    ipcRenderer.invoke(IPC.PRIVATE_VPN_SELECT_PROFILE, id) as Promise<PrivateVpnState>,

  // Adblock
  getAdblockStats: (windowId?: number) =>
    ipcRenderer.invoke(IPC.ADBLOCK_GET_STATS, windowId) as Promise<AdblockStats>,
  toggleSiteAllowlist: (hostname: string) =>
    ipcRenderer.invoke(IPC.ADBLOCK_TOGGLE_SITE, hostname) as Promise<BrowserSettings>,
  updateFilterLists: () =>
    ipcRenderer.invoke(IPC.ADBLOCK_UPDATE_LISTS) as Promise<{ ok: boolean; rulesCount: number; message: string }>,
  startElementPicker: (windowId: number) => ipcRenderer.invoke(IPC.ADBLOCK_ELEMENT_PICKER_START, windowId),
  addCosmeticRule: (hostname: string, selector: string) =>
    ipcRenderer.invoke(IPC.ADBLOCK_ADD_COSMETIC_RULE, { hostname, selector }) as Promise<CosmeticRuleRecord[]>,
  getCosmeticRules: (hostname?: string) =>
    ipcRenderer.invoke(IPC.ADBLOCK_GET_COSMETIC_RULES, hostname) as Promise<CosmeticRuleRecord[]>,
  deleteCosmeticRule: (id: number) =>
    ipcRenderer.invoke(IPC.ADBLOCK_DELETE_COSMETIC_RULE, id) as Promise<CosmeticRuleRecord[]>,

  // Settings & Clear Data
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET) as Promise<BrowserSettings>,
  updateSettings: (partial: Record<string, unknown>) =>
    ipcRenderer.invoke(IPC.SETTINGS_UPDATE, partial) as Promise<BrowserSettings>,
  resetSettings: () => ipcRenderer.invoke(IPC.SETTINGS_RESET) as Promise<BrowserSettings>,
  clearBrowsingData: (opts: {
    history: boolean;
    cookies: boolean;
    cache: boolean;
    siteData: boolean;
    downloads: boolean;
    range: HistoryClearRange;
  }) => ipcRenderer.invoke(IPC.PRIVACY_CLEAR_DATA, opts) as Promise<boolean>,
  proceedHttpOnce: (windowId: number, url: string) =>
    ipcRenderer.invoke(IPC.PRIVACY_PROCEED_HTTP_ONCE, { windowId, url }),

  // Permissions & Protocols
  getPermissions: () => ipcRenderer.invoke(IPC.PERMISSION_GET_ALL) as Promise<PermissionRecord[]>,
  updatePermission: (id: number, decision: 'allow' | 'block') =>
    ipcRenderer.invoke(IPC.PERMISSION_UPDATE, { id, decision }) as Promise<PermissionRecord[]>,
  revokePermission: (id: number) => ipcRenderer.invoke(IPC.PERMISSION_REVOKE, id) as Promise<PermissionRecord[]>,
  respondPermission: (requestId: string, decision: PermissionDecision, remember = true) =>
    ipcRenderer.invoke(IPC.PERMISSION_RESPOND, { requestId, decision, remember }),
  respondProtocol: (requestId: string, allow: boolean) =>
    ipcRenderer.invoke(IPC.PROTOCOL_RESPOND, { requestId, allow }),

  // Bookmarks, History, Downloads, Extensions
  getBookmarks: () =>
    ipcRenderer.invoke(IPC.BOOKMARKS_GET) as Promise<{ bookmarks: BookmarkItem[]; folders: BookmarkFolder[] }>,
  addBookmark: (data: { title: string; url: string; folderId?: number | null; favicon?: string }) =>
    ipcRenderer.invoke(IPC.BOOKMARKS_ADD, data) as Promise<{ bookmarks: BookmarkItem[]; folders: BookmarkFolder[] }>,
  updateBookmark: (data: { id: number; title: string; url: string; folderId?: number | null }) =>
    ipcRenderer.invoke(IPC.BOOKMARKS_UPDATE, data) as Promise<{ bookmarks: BookmarkItem[]; folders: BookmarkFolder[] }>,
  reorderBookmark: (id: number, newPosition: number) =>
    ipcRenderer.invoke(IPC.BOOKMARKS_REORDER, { id, newPosition }) as Promise<{
      bookmarks: BookmarkItem[];
      folders: BookmarkFolder[];
    }>,
  removeBookmark: (idOrUrl: number | string) =>
    ipcRenderer.invoke(IPC.BOOKMARKS_REMOVE, idOrUrl) as Promise<{ bookmarks: BookmarkItem[]; folders: BookmarkFolder[] }>,
  addBookmarkFolder: (name: string, parentId?: number | null) =>
    ipcRenderer.invoke(IPC.BOOKMARKS_ADD_FOLDER, { name, parentId }) as Promise<{
      bookmarks: BookmarkItem[];
      folders: BookmarkFolder[];
    }>,
  deleteBookmarkFolder: (id: number) =>
    ipcRenderer.invoke(IPC.BOOKMARKS_DELETE_FOLDER, id) as Promise<{
      bookmarks: BookmarkItem[];
      folders: BookmarkFolder[];
    }>,
  importBookmarksHtml: () =>
    ipcRenderer.invoke(IPC.BOOKMARKS_IMPORT_HTML) as Promise<{
      importedCount: number;
      data: { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] };
    } | null>,
  exportBookmarksHtml: () => ipcRenderer.invoke(IPC.BOOKMARKS_EXPORT_HTML) as Promise<string | null>,

  getHistory: () => ipcRenderer.invoke(IPC.HISTORY_GET) as Promise<HistoryItem[]>,
  getTopSites: () => ipcRenderer.invoke(IPC.HISTORY_TOP_SITES) as Promise<HistoryItem[]>,
  deleteHistoryItem: (id: number) => ipcRenderer.invoke(IPC.HISTORY_DELETE_ITEM, id) as Promise<HistoryItem[]>,
  clearHistory: (range: HistoryClearRange = 'all') => ipcRenderer.invoke(IPC.HISTORY_CLEAR, range),

  getDownloads: (windowId?: number) => ipcRenderer.invoke(IPC.DOWNLOADS_GET, windowId) as Promise<DownloadItem[]>,
  downloadAction: (id: string, action: 'pause' | 'resume' | 'cancel' | 'retry' | 'open' | 'show') =>
    ipcRenderer.invoke(IPC.DOWNLOADS_ACTION, { id, action }),
  selectDownloadDir: () => ipcRenderer.invoke(IPC.DOWNLOADS_SELECT_DIR) as Promise<string | null>,

  getExtensions: () => ipcRenderer.invoke(IPC.EXTENSIONS_GET) as Promise<ExtensionInfo[]>,
  loadUnpackedExtension: (extPath?: string) =>
    ipcRenderer.invoke(IPC.EXTENSIONS_LOAD_UNPACKED, extPath ? { path: extPath } : undefined) as Promise<ExtensionInfo | null>,
  toggleExtension: (id: string, enabled: boolean) =>
    ipcRenderer.invoke(IPC.EXTENSIONS_TOGGLE, { id, enabled }) as Promise<ExtensionInfo[]>,
  reloadExtension: (id: string) => ipcRenderer.invoke(IPC.EXTENSIONS_RELOAD, id) as Promise<ExtensionInfo[]>,
  removeExtension: (id: string) => ipcRenderer.invoke(IPC.EXTENSIONS_REMOVE, id) as Promise<ExtensionInfo[]>,

  getSystemVersions: () => ipcRenderer.invoke(IPC.SYSTEM_GET_VERSIONS) as Promise<SystemVersions>,
  getThirdPartyLicenses: () => ipcRenderer.invoke(IPC.SYSTEM_GET_LICENSES) as Promise<string>,
  relaunchApp: () => ipcRenderer.invoke(IPC.APP_RELAUNCH) as Promise<void>,

  // Subscriptions
  onInit: (cb: (data: WindowInitPayload) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: WindowInitPayload) => cb(data);
    ipcRenderer.on(IPC.WINDOW_INIT, handler);
    return () => ipcRenderer.removeListener(IPC.WINDOW_INIT, handler);
  },
  onTabsUpdated: (cb: (data: { tabs: TabInfo[]; activeTabId: string | null; activeSpace?: SpaceId }) => void) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      data: { tabs: TabInfo[]; activeTabId: string | null; activeSpace?: SpaceId }
    ) => cb(data);
    ipcRenderer.on(IPC.TABS_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.TABS_UPDATED, handler);
  },
  onFoundInPage: (cb: (res: FindInPageResult) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, res: FindInPageResult) => cb(res);
    ipcRenderer.on(IPC.TAB_FOUND_IN_PAGE, handler);
    return () => ipcRenderer.removeListener(IPC.TAB_FOUND_IN_PAGE, handler);
  },
  onTabError: (cb: (info: ErrorPageInfo) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, info: ErrorPageInfo) => cb(info);
    ipcRenderer.on(IPC.TAB_LOAD_ERROR, handler);
    return () => ipcRenderer.removeListener(IPC.TAB_LOAD_ERROR, handler);
  },
  onTabUnresponsive: (cb: (info: { tabId: string; unresponsive: boolean }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, info: { tabId: string; unresponsive: boolean }) => cb(info);
    ipcRenderer.on(IPC.TAB_UNRESPONSIVE, handler);
    return () => ipcRenderer.removeListener(IPC.TAB_UNRESPONSIVE, handler);
  },
  onReaderData: (cb: (article: ReaderArticle) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, article: ReaderArticle) => cb(article);
    ipcRenderer.on(IPC.TAB_READER_DATA, handler);
    return () => ipcRenderer.removeListener(IPC.TAB_READER_DATA, handler);
  },
  onSplitViewUpdated: (cb: (split: SplitViewState) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, split: SplitViewState) => cb(split);
    ipcRenderer.on(IPC.SPLIT_VIEW_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.SPLIT_VIEW_UPDATED, handler);
  },
  onRemoteConfigUpdated: (cb: (status: RemoteConfigStatus) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, status: RemoteConfigStatus) => cb(status);
    ipcRenderer.on(IPC.REMOTE_CONFIG_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.REMOTE_CONFIG_UPDATED, handler);
  },
  onUpdateStatusUpdated: (cb: (status: UpdateStatus) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, status: UpdateStatus) => cb(status);
    ipcRenderer.on(IPC.UPDATER_STATUS_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.UPDATER_STATUS_UPDATED, handler);
  },
  onPrivateVpnStateUpdated: (cb: (state: PrivateVpnState) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, state: PrivateVpnState) => cb(state);
    ipcRenderer.on(IPC.PRIVATE_VPN_STATE_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.PRIVATE_VPN_STATE_UPDATED, handler);
  },
  onSettingsUpdated: (cb: (settings: BrowserSettings) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, settings: BrowserSettings) => cb(settings);
    ipcRenderer.on(IPC.SETTINGS_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.SETTINGS_UPDATED, handler);
  },
  onBookmarksUpdated: (cb: (data: { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] }) =>
      cb(data);
    ipcRenderer.on(IPC.BOOKMARKS_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.BOOKMARKS_UPDATED, handler);
  },
  onDownloadsUpdated: (cb: (list: DownloadItem[]) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, list: DownloadItem[]) => cb(list);
    ipcRenderer.on(IPC.DOWNLOADS_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.DOWNLOADS_UPDATED, handler);
  },
  onAdblockStatsUpdated: (cb: (stats: AdblockStats) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, stats: AdblockStats) => cb(stats);
    ipcRenderer.on(IPC.ADBLOCK_STATS_UPDATED, handler);
    return () => ipcRenderer.removeListener(IPC.ADBLOCK_STATS_UPDATED, handler);
  },
  onElementPicked: (cb: (rule: CosmeticRuleRecord) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, rule: CosmeticRuleRecord) => cb(rule);
    ipcRenderer.on(IPC.ADBLOCK_ELEMENT_PICKED, handler);
    return () => ipcRenderer.removeListener(IPC.ADBLOCK_ELEMENT_PICKED, handler);
  },
  onPermissionPrompt: (cb: (req: { requestId: string; origin: string; permission: string }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, req: { requestId: string; origin: string; permission: string }) =>
      cb(req);
    ipcRenderer.on(IPC.PERMISSION_PROMPT, handler);
    return () => ipcRenderer.removeListener(IPC.PERMISSION_PROMPT, handler);
  },
  onProtocolPrompt: (cb: (req: { requestId: string; url: string }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, req: { requestId: string; url: string }) => cb(req);
    ipcRenderer.on(IPC.PROTOCOL_PROMPT, handler);
    return () => ipcRenderer.removeListener(IPC.PROTOCOL_PROMPT, handler);
  },
  onShortcut: (cb: (name: string) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, name: string) => cb(name);
    ipcRenderer.on(IPC.SHORTCUT_TRIGGERED, handler);
    return () => ipcRenderer.removeListener(IPC.SHORTCUT_TRIGGERED, handler);
  }
};

export type MasoomAPI = typeof api;

contextBridge.exposeInMainWorld('masoomAPI', api);
