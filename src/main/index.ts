import path from 'node:path';
import { app, dialog, ipcMain } from 'electron';
import { IPC } from '../shared/channels';
import {
  BannerDismissSchema,
  BookmarkAddSchema,
  BookmarkFolderSchema,
  BookmarkReorderSchema,
  BookmarkUpdateSchema,
  ClearDataSchema,
  CosmeticRuleSchema,
  DownloadActionSchema,
  DownloadsSettingsSchema,
  ExtensionIdSchema,
  ExtensionLoadSchema,
  ExtensionToggleSchema,
  GeneralSettingsSchema,
  HistoryClearRangeSchema,
  HistoryDeleteIdSchema,
  NewWindowSchema,
  OmniboxSuggestSchema,
  PartialSettingsSchema,
  PerformanceSettingsSchema,
  PermissionRespondSchema,
  PermissionUpdateSchema,
  ProceedHttpOnceSchema,
  ProtocolRespondSchema,
  ShortcutAddSchema,
  ShortcutIdSchema,
  ShortcutUpdateSchema,
  SpaceSwitchSchema,
  SplitViewRatioSchema,
  SplitViewToggleSchema,
  TabActionSchema,
  TabFindSchema,
  TabNavigateSchema,
  TabNewSchema,
  TabReorderSchema,
  TabSpaceSchema,
  TabSwitchIndexSchema,
  TabSwitchRelativeSchema,
  TabZoomSchema,
  TelemetrySettingsSchema,
  VpnProfileIdSchema,
  VpnProfileSchema,
  VpnToggleSchema,
  WindowIdSchema,
  WindowMetricsSchema
} from '../shared/schemas';
import { AdBlockEngine } from './adblock/AdBlockEngine';
import { TelemetryClient } from './analytics/TelemetryClient';
import { CosmeticInjector } from './adblock/CosmeticInjector';
import { BookmarksManager } from './bookmarks/bookmarks-manager';
import { PrivateWindowManager } from './browser/PrivateWindowManager';
import { WindowManager } from './browser/window-manager';
import { MasoomDatabase } from './database/db';
import { DownloadsManager } from './downloads/downloads-manager';
import { ExtensionManager } from './extensions/ExtensionManager';
import { HistoryManager } from './history/history-manager';
import { shouldDisableHardwareAcceleration } from './performance/PerformanceManager';
import { PermissionManager } from './privacy/PermissionManager';
import { PrivateVpnManager } from './privacy/PrivateVpnManager';
import { RequestHardener } from './privacy/RequestHardener';
import { RemoteConfigClient } from './remote/RemoteConfigClient';
import { validatePayload } from './security/guards';
import { SessionManager } from './tabs/SessionManager';
import { TabManager } from './tabs/TabManager';
import { AppUpdater } from './updater/AppUpdater';

if (process.env.MASOOM_USER_DATA) {
  app.setPath('userData', process.env.MASOOM_USER_DATA);
}

app.setName('Masoom');

if (shouldDisableHardwareAcceleration(app.getPath('userData'))) {
  app.disableHardwareAcceleration();
}

let database: MasoomDatabase;
let windowManager: WindowManager;
let telemetryClient: TelemetryClient;
let remoteConfigClient: RemoteConfigClient;
let appUpdater: AppUpdater;
let sessionManager: SessionManager;
let adBlockEngine: AdBlockEngine;
let privateVpnManager: PrivateVpnManager;

function bootstrap(): void {
  const dbPath = path.join(app.getPath('userData'), 'masoom.db');
  database = new MasoomDatabase(dbPath);

  const permissionManager = new PermissionManager(database);
  const requestHardener = new RequestHardener();
  remoteConfigClient = new RemoteConfigClient(database, () => database.getSettings());
  telemetryClient = new TelemetryClient(
    database,
    app.getVersion(),
    () => database.getSettings(),
    () => Boolean(remoteConfigClient.getStatus().config.killSwitch?.pauseTelemetry)
  );
  appUpdater = new AppUpdater(app.getVersion());
  appUpdater.checkRelease(remoteConfigClient.getStatus().config.appRelease ?? null);
  const privateWindowManager = new PrivateWindowManager();
  adBlockEngine = new AdBlockEngine(database, () => database.getSettings());
  adBlockEngine.initSync();
  const cosmeticInjector = new CosmeticInjector(database, adBlockEngine);

  const bookmarksManager = new BookmarksManager(database);
  const historyManager = new HistoryManager(database);
  const extensionsManager = new ExtensionManager(database);
  const tabManager = new TabManager(database);
  sessionManager = new SessionManager(database);

  let wmRef: WindowManager | null = null;
  privateVpnManager = new PrivateVpnManager(database);
  privateVpnManager.on('state-updated', () => {
    wmRef?.broadcastPrivateVpnState();
  });
  const downloadsManager = new DownloadsManager(database, () => {
    wmRef?.broadcastDownloads();
  });

  windowManager = new WindowManager({
    database,
    permissionManager,
    requestHardener,
    remoteConfigClient,
    privateWindowManager,
    privateVpnManager,
    adBlockEngine,
    cosmeticInjector,
    bookmarksManager,
    historyManager,
    downloadsManager,
    extensionsManager,
    tabManager,
    sessionManager,
    appUpdater
  });
  wmRef = windowManager;

  registerIpcHandlers({
    database,
    permissionManager,
    privateVpnManager,
    telemetryClient,
    remoteConfigClient,
    adBlockEngine,
    cosmeticInjector,
    bookmarksManager,
    historyManager,
    downloadsManager,
    extensionsManager,
    windowManager
  });

  telemetryClient.start();
  remoteConfigClient.start();
  windowManager.initNormalSession();
  void windowManager.createWindow('normal');
}

function registerIpcHandlers(ctx: {
  database: MasoomDatabase;
  permissionManager: PermissionManager;
  privateVpnManager: PrivateVpnManager;
  telemetryClient: TelemetryClient;
  remoteConfigClient: RemoteConfigClient;
  adBlockEngine: AdBlockEngine;
  cosmeticInjector: CosmeticInjector;
  bookmarksManager: BookmarksManager;
  historyManager: HistoryManager;
  downloadsManager: DownloadsManager;
  extensionsManager: ExtensionManager;
  windowManager: WindowManager;
}): void {
  ipcMain.handle(IPC.WINDOW_NEW, (_e, raw) => {
    const { mode, initialUrl } = validatePayload(NewWindowSchema, raw);
    return ctx.windowManager.createWindow(mode, initialUrl);
  });

  ipcMain.handle(IPC.WINDOW_MINIMIZE, (_e, raw) => {
    const id = validatePayload(WindowIdSchema, raw);
    ctx.windowManager.getWindow(id)?.minimize();
  });

  ipcMain.handle(IPC.WINDOW_MAXIMIZE, (_e, raw) => {
    const id = validatePayload(WindowIdSchema, raw);
    const win = ctx.windowManager.getWindow(id);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });

  ipcMain.handle(IPC.WINDOW_CLOSE, (_e, raw) => {
    const id = validatePayload(WindowIdSchema, raw);
    ctx.windowManager.getWindow(id)?.close();
  });

  ipcMain.handle(IPC.WINDOW_FULLSCREEN, (_e, raw) => {
    const id = validatePayload(WindowIdSchema, raw);
    const win = ctx.windowManager.getWindow(id);
    if (win) win.setFullScreen(!win.isFullScreen());
  });

  ipcMain.handle(IPC.WINDOW_CHROME_METRICS, (_e, raw) => {
    const { windowId, topOffset, leftOffset, overlayOpen } = validatePayload(WindowMetricsSchema, raw);
    ctx.windowManager.setChromeMetrics(windowId, topOffset, leftOffset ?? 0, overlayOpen);
  });

  ipcMain.handle(IPC.WINDOW_SET_DEFAULT_BROWSER, () => {
    return app.setAsDefaultProtocolClient('http') && app.setAsDefaultProtocolClient('https');
  });

  // Tabs
  ipcMain.handle(IPC.TAB_NEW, (_e, raw) => {
    const { windowId, url, spaceId } = validatePayload(TabNewSchema, raw);
    return ctx.windowManager.createTab(windowId, url, { spaceId });
  });
  ipcMain.handle(IPC.TAB_CLOSE, (_e, raw) => {
    const { windowId, tabId } = validatePayload(TabActionSchema, raw);
    ctx.windowManager.closeTab(windowId, tabId);
  });
  ipcMain.handle(IPC.TAB_SWITCH, (_e, raw) => {
    const { windowId, tabId } = validatePayload(TabActionSchema, raw);
    ctx.windowManager.switchTab(windowId, tabId);
  });
  ipcMain.handle(IPC.TAB_SWITCH_INDEX, (_e, raw) => {
    const { windowId, index } = validatePayload(TabSwitchIndexSchema, raw);
    ctx.windowManager.switchTabByIndex(windowId, index);
  });
  ipcMain.handle(IPC.TAB_SWITCH_RELATIVE, (_e, raw) => {
    const { windowId, delta } = validatePayload(TabSwitchRelativeSchema, raw);
    ctx.windowManager.switchTabRelative(windowId, delta);
  });
  ipcMain.handle(IPC.TAB_DUPLICATE, (_e, raw) => {
    const { windowId, tabId } = validatePayload(TabActionSchema, raw);
    ctx.windowManager.duplicateTab(windowId, tabId);
  });
  ipcMain.handle(IPC.TAB_PIN, (_e, raw) => {
    const { windowId, tabId } = validatePayload(TabActionSchema, raw);
    ctx.windowManager.togglePinTab(windowId, tabId);
  });
  ipcMain.handle(IPC.TAB_MUTE, (_e, raw) => {
    const { windowId, tabId } = validatePayload(TabActionSchema, raw);
    ctx.windowManager.toggleMuteTab(windowId, tabId);
  });
  ipcMain.handle(IPC.TAB_REORDER, (_e, raw) => {
    const { windowId, fromIndex, toIndex } = validatePayload(TabReorderSchema, raw);
    ctx.windowManager.reorderTab(windowId, fromIndex, toIndex);
  });
  ipcMain.handle(IPC.TAB_RESTORE_CLOSED, (_e, raw) => {
    const windowId = validatePayload(WindowIdSchema, raw);
    ctx.windowManager.restoreClosedTab(windowId);
  });
  ipcMain.handle(IPC.TAB_NAVIGATE, (_e, raw) => {
    const { windowId, tabId, input } = validatePayload(TabNavigateSchema, raw);
    ctx.windowManager.navigateTab(windowId, tabId, input);
  });
  ipcMain.handle(IPC.TAB_BACK, (_e, raw) => ctx.windowManager.goBack(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_FORWARD, (_e, raw) => ctx.windowManager.goForward(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_RELOAD, (_e, raw) => ctx.windowManager.reloadActiveTab(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_STOP, (_e, raw) => ctx.windowManager.stopActiveTab(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_ZOOM, (_e, raw) => {
    const { windowId, delta } = validatePayload(TabZoomSchema, raw);
    ctx.windowManager.zoomActiveTab(windowId, delta);
  });
  ipcMain.handle(IPC.TAB_FIND, (_e, raw) => {
    const { windowId, text, forward, matchCase, findNext } = validatePayload(TabFindSchema, raw);
    ctx.windowManager.findInPage(windowId, text, forward, matchCase, findNext);
  });
  ipcMain.handle(IPC.TAB_STOP_FIND, (_e, raw) => ctx.windowManager.stopFindInPage(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_PRINT, (_e, raw) => ctx.windowManager.printActiveTab(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_SAVE_PDF, (_e, raw) => ctx.windowManager.saveActiveTabAsPdf(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_DEVTOOLS, (_e, raw) => ctx.windowManager.toggleDevTools(validatePayload(WindowIdSchema, raw)));
  ipcMain.handle(IPC.TAB_READER_TOGGLE, (_e, raw) => ctx.windowManager.toggleReaderMode(validatePayload(WindowIdSchema, raw)));

  // SQLite-persisted New Tab shortcuts
  ipcMain.handle(IPC.SHORTCUTS_GET, () => ctx.database.getShortcuts());
  ipcMain.handle(IPC.SHORTCUTS_ADD, (_e, raw) => {
    const { title, url } = validatePayload(ShortcutAddSchema, raw);
    return ctx.database.addShortcut(title, url);
  });
  ipcMain.handle(IPC.SHORTCUTS_UPDATE, (_e, raw) => {
    const { id, title, url } = validatePayload(ShortcutUpdateSchema, raw);
    return ctx.database.updateShortcut(id, title, url);
  });
  ipcMain.handle(IPC.SHORTCUTS_REMOVE, (_e, raw) => {
    const id = validatePayload(ShortcutIdSchema, raw);
    return ctx.database.removeShortcut(id);
  });

  // Omnibox suggestions (open tabs + bookmarks + history)
  ipcMain.handle(IPC.OMNIBOX_SUGGEST, (_e, raw) => {
    const { windowId, query } = validatePayload(OmniboxSuggestSchema, raw);
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const openTabs = ctx.windowManager
      .getOpenTabsForWindow(windowId)
      .filter((t) => !t.url.startsWith('masoom://') && (t.url.toLowerCase().includes(q) || t.title.toLowerCase().includes(q)))
      .slice(0, 3)
      .map((t) => ({ title: t.title, url: t.url, kind: 'tab' as const, tabId: t.id }));

    const mode = ctx.windowManager.getWindowMode(windowId);
    if (mode !== 'normal') return openTabs;

    const hist = ctx.historyManager
      .search(q, 5)
      .map((h) => ({ title: h.title, url: h.url, kind: 'history' as const }));
    const bms = ctx.bookmarksManager
      .getAll()
      .bookmarks.filter((b) => b.url.toLowerCase().includes(q) || b.title.toLowerCase().includes(q))
      .slice(0, 3)
      .map((b) => ({ title: b.title, url: b.url, kind: 'bookmark' as const }));

    return [...openTabs, ...bms, ...hist];
  });

  // Spaces & Split View
  ipcMain.handle(IPC.TAB_SET_SPACE, (_e, raw) => {
    const { windowId, tabId, spaceId } = validatePayload(TabSpaceSchema, raw);
    ctx.windowManager.setTabSpace(windowId, tabId, spaceId);
  });
  ipcMain.handle(IPC.SPACE_SWITCH, (_e, raw) => {
    const { windowId, spaceId } = validatePayload(SpaceSwitchSchema, raw);
    ctx.windowManager.switchSpace(windowId, spaceId);
  });
  ipcMain.handle(IPC.SPLIT_VIEW_TOGGLE, (_e, raw) => {
    const { windowId, secondaryTabId } = validatePayload(SplitViewToggleSchema, raw);
    return ctx.windowManager.toggleSplitView(windowId, secondaryTabId);
  });
  ipcMain.handle(IPC.SPLIT_VIEW_SET_RATIO, (_e, raw) => {
    const { windowId, ratio } = validatePayload(SplitViewRatioSchema, raw);
    return ctx.windowManager.setSplitRatio(windowId, ratio);
  });

  // Remote Config, Banners & App Updater
  ipcMain.handle(IPC.REMOTE_CONFIG_GET, () => ctx.remoteConfigClient.getStatus());
  ipcMain.handle(IPC.REMOTE_BANNER_DISMISSED_GET, () => ctx.database.getDismissedBanners());
  ipcMain.handle(IPC.REMOTE_BANNER_DISMISS, (_e, raw) => {
    const { bannerId, publishRevision } = validatePayload(BannerDismissSchema, raw);
    return ctx.database.dismissBanner(bannerId, publishRevision);
  });
  ipcMain.handle(IPC.UPDATER_GET_STATUS, () => appUpdater.getStatus());
  ipcMain.handle(IPC.UPDATER_START_DOWNLOAD, () => appUpdater.startDownload());
  ipcMain.handle(IPC.UPDATER_RESTART_INSTALL, () => appUpdater.restartAndInstall());
  ipcMain.handle(IPC.UPDATER_DISMISS, () => appUpdater.dismiss());

  // Private Mode VPN
  ipcMain.handle(IPC.PRIVATE_VPN_GET_STATE, () => ctx.privateVpnManager.getState());
  ipcMain.handle(IPC.PRIVATE_VPN_TOGGLE, (_e, raw) => {
    const { enabled, killSwitch } = validatePayload(VpnToggleSchema, raw);
    return ctx.privateVpnManager.setEnabled(enabled, killSwitch);
  });
  ipcMain.handle(IPC.PRIVATE_VPN_TEST, () => ctx.privateVpnManager.connectAndVerify());
  ipcMain.handle(IPC.PRIVATE_VPN_ADD_PROFILE, (_e, raw) => {
    const profile = validatePayload(VpnProfileSchema, raw);
    return ctx.privateVpnManager.addProfile(profile);
  });
  ipcMain.handle(IPC.PRIVATE_VPN_REMOVE_PROFILE, (_e, raw) => {
    const id = validatePayload(VpnProfileIdSchema, raw);
    return ctx.privateVpnManager.removeProfile(id);
  });
  ipcMain.handle(IPC.PRIVATE_VPN_SELECT_PROFILE, (_e, raw) => {
    const id = validatePayload(VpnProfileIdSchema, raw);
    return ctx.privateVpnManager.selectProfile(id);
  });

  // Adblock & Cosmetic Rules
  ipcMain.handle(IPC.ADBLOCK_GET_STATS, (_e, raw) => {
    const windowId = raw ? validatePayload(WindowIdSchema, raw) : undefined;
    const view = windowId ? ctx.windowManager.getActiveView(windowId) : undefined;
    return ctx.adBlockEngine.getStats(view?.webContents.id);
  });
  ipcMain.handle(IPC.ADBLOCK_TOGGLE_SITE, (_e, rawHost: string) => {
    const host = String(rawHost || '').trim().toLowerCase();
    if (!host) return ctx.database.getSettings();
    const allowlist = ctx.database.toggleSiteAllowlist(host);
    const updated = ctx.database.updateSettings({ adblock: { siteAllowlist: allowlist } });
    ctx.windowManager.broadcastSettings();
    return updated;
  });
  ipcMain.handle(IPC.ADBLOCK_UPDATE_LISTS, () => ctx.adBlockEngine.updateLists());
  ipcMain.handle(IPC.ADBLOCK_ELEMENT_PICKER_START, (_e, raw) =>
    ctx.windowManager.startElementPicker(validatePayload(WindowIdSchema, raw))
  );
  ipcMain.handle(IPC.ADBLOCK_ADD_COSMETIC_RULE, (_e, raw) => {
    const { hostname, selector } = validatePayload(CosmeticRuleSchema, raw);
    const rules = ctx.cosmeticInjector.addRule(hostname, selector);
    ctx.windowManager.broadcastSettings();
    return rules;
  });
  ipcMain.handle(IPC.ADBLOCK_GET_COSMETIC_RULES, (_e, hostname?: string) =>
    ctx.cosmeticInjector.getRules(hostname)
  );
  ipcMain.handle(IPC.ADBLOCK_DELETE_COSMETIC_RULE, (_e, id: number) =>
    ctx.cosmeticInjector.deleteRule(validatePayload(HistoryDeleteIdSchema, id))
  );

  // Settings & Clear Data
  ipcMain.handle(IPC.SETTINGS_GET, () => ctx.database.getSettings());
  ipcMain.handle(IPC.SETTINGS_UPDATE, (_e, raw) => {
    const partial = validatePayload(PartialSettingsSchema, raw);
    const prevServerUrl = ctx.database.getSettings().telemetry.serverUrl;
    if (partial.telemetry !== undefined) {
      validatePayload(TelemetrySettingsSchema, partial.telemetry);
    }
    if (partial.general !== undefined) {
      validatePayload(GeneralSettingsSchema, partial.general);
    }
    if (partial.performance !== undefined) {
      validatePayload(PerformanceSettingsSchema, partial.performance);
    }
    if (partial.downloads !== undefined) {
      validatePayload(DownloadsSettingsSchema, partial.downloads);
    }
    const updated = ctx.database.updateSettings(partial);
    if (updated.telemetry.serverUrl !== prevServerUrl) {
      ctx.remoteConfigClient.restart();
      void ctx.telemetryClient.sendPing();
    }
    ctx.adBlockEngine.rebuildEngine();
    ctx.windowManager.broadcastSettings();
    return updated;
  });
  ipcMain.handle(IPC.SETTINGS_RESET, () => {
    const reset = ctx.database.resetSettings();
    ctx.adBlockEngine.rebuildEngine();
    ctx.windowManager.broadcastSettings();
    return reset;
  });
  ipcMain.handle(IPC.PRIVACY_CLEAR_DATA, async (_e, raw) => {
    const opts = validatePayload(ClearDataSchema, raw);
    const ses = ctx.windowManager.initNormalSession();
    if (opts.history) ctx.historyManager.clear(opts.range);
    if (opts.downloads) ctx.downloadsManager.clearHistory();
    if (opts.cookies || opts.siteData) {
      await ses.clearStorageData({
        storages: [
          ...(opts.cookies ? (['cookies'] as const) : []),
          ...(opts.siteData ? (['localstorage', 'indexdb', 'serviceworkers'] as const) : [])
        ]
      });
    }
    if (opts.cache) await ses.clearCache();
    return true;
  });
  ipcMain.handle(IPC.PRIVACY_PROCEED_HTTP_ONCE, (_e, raw) => {
    const { windowId, url } = validatePayload(ProceedHttpOnceSchema, raw);
    ctx.windowManager.proceedHttpOnce(windowId, url);
  });

  // Permissions & Protocols
  ipcMain.handle(IPC.PERMISSION_GET_ALL, () => ctx.permissionManager.getAllPermissions());
  ipcMain.handle(IPC.PERMISSION_UPDATE, (_e, raw) => {
    const { id, decision } = validatePayload(PermissionUpdateSchema, raw);
    return ctx.permissionManager.updatePermission(id, decision);
  });
  ipcMain.handle(IPC.PERMISSION_REVOKE, (_e, id: number) =>
    ctx.permissionManager.revokePermission(validatePayload(HistoryDeleteIdSchema, id))
  );
  ipcMain.handle(IPC.PERMISSION_RESPOND, (_e, raw) => {
    const { requestId, decision, remember } = validatePayload(PermissionRespondSchema, raw);
    ctx.permissionManager.respondToPrompt(requestId, decision, remember ?? true);
  });
  ipcMain.handle(IPC.PROTOCOL_RESPOND, (_e, raw) => {
    const { requestId, allow } = validatePayload(ProtocolRespondSchema, raw);
    ctx.windowManager.respondExternalProtocol(requestId, allow);
  });

  // Bookmarks, History, Downloads, Extensions
  ipcMain.handle(IPC.BOOKMARKS_GET, () => ctx.bookmarksManager.getAll());
  ipcMain.handle(IPC.BOOKMARKS_ADD, (_e, raw) => {
    const data = validatePayload(BookmarkAddSchema, raw);
    const all = ctx.bookmarksManager.addBookmark(data);
    ctx.windowManager.broadcastBookmarks();
    return all;
  });
  ipcMain.handle(IPC.BOOKMARKS_UPDATE, (_e, raw) => {
    const data = validatePayload(BookmarkUpdateSchema, raw);
    const all = ctx.bookmarksManager.updateBookmark(data);
    ctx.windowManager.broadcastBookmarks();
    return all;
  });
  ipcMain.handle(IPC.BOOKMARKS_REORDER, (_e, raw) => {
    const { id, newPosition } = validatePayload(BookmarkReorderSchema, raw);
    const all = ctx.bookmarksManager.reorderBookmark(id, newPosition);
    ctx.windowManager.broadcastBookmarks();
    return all;
  });
  ipcMain.handle(IPC.BOOKMARKS_REMOVE, (_e, idOrUrl: number | string) => {
    const all = ctx.bookmarksManager.removeBookmark(idOrUrl);
    ctx.windowManager.broadcastBookmarks();
    return all;
  });
  ipcMain.handle(IPC.BOOKMARKS_ADD_FOLDER, (_e, raw) => {
    const { name, parentId } = validatePayload(BookmarkFolderSchema, raw);
    const all = ctx.bookmarksManager.addFolder(name, parentId ?? null);
    ctx.windowManager.broadcastBookmarks();
    return all;
  });
  ipcMain.handle(IPC.BOOKMARKS_DELETE_FOLDER, (_e, id: number) => {
    const all = ctx.bookmarksManager.deleteFolder(validatePayload(HistoryDeleteIdSchema, id));
    ctx.windowManager.broadcastBookmarks();
    return all;
  });
  ipcMain.handle(IPC.BOOKMARKS_IMPORT_HTML, async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import Netscape HTML Bookmarks',
      filters: [{ name: 'HTML Bookmarks', extensions: ['html', 'htm'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const fs = await import('node:fs');
    const html = fs.readFileSync(res.filePaths[0], 'utf8');
    const result = ctx.bookmarksManager.importNetscapeHtml(html);
    ctx.windowManager.broadcastBookmarks();
    return result;
  });
  ipcMain.handle(IPC.BOOKMARKS_EXPORT_HTML, async () => {
    const res = await dialog.showSaveDialog({
      title: 'Export Masoom Bookmarks',
      defaultPath: 'masoom-bookmarks.html',
      filters: [{ name: 'HTML Bookmarks', extensions: ['html'] }]
    });
    if (res.canceled || !res.filePath) return null;
    const fs = await import('node:fs');
    fs.writeFileSync(res.filePath, ctx.bookmarksManager.exportNetscapeHtml(), 'utf8');
    return res.filePath;
  });

  ipcMain.handle(IPC.HISTORY_GET, () => ctx.historyManager.getRecent());
  ipcMain.handle(IPC.HISTORY_TOP_SITES, () => ctx.historyManager.getTopSites());
  ipcMain.handle(IPC.HISTORY_DELETE_ITEM, (_e, raw) => {
    const id = validatePayload(HistoryDeleteIdSchema, raw);
    return ctx.historyManager.deleteItem(id);
  });
  ipcMain.handle(IPC.HISTORY_CLEAR, (_e, raw) => {
    const range = validatePayload(HistoryClearRangeSchema, raw) ?? 'all';
    ctx.historyManager.clear(range);
  });

  ipcMain.handle(IPC.DOWNLOADS_GET, (_e, windowId?: number) => {
    const mode = windowId ? ctx.windowManager.getWindowMode(windowId) : 'normal';
    return ctx.downloadsManager.getDownloads(windowId, mode !== 'normal');
  });
  ipcMain.handle(IPC.DOWNLOADS_ACTION, (_e, raw) => {
    const { id, action } = validatePayload(DownloadActionSchema, raw);
    ctx.downloadsManager.performAction(id, action, (url) => {
      void ctx.windowManager.createWindow('normal', url);
    });
  });

  ipcMain.handle(IPC.DOWNLOADS_SELECT_DIR, async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Default Download Folder',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const chosen = res.filePaths[0];
    ctx.database.updateSettings({ downloads: { defaultPath: chosen } });
    ctx.windowManager.broadcastSettings();
    return chosen;
  });

  ipcMain.handle(IPC.EXTENSIONS_GET, () => ctx.extensionsManager.listExtensions());
  ipcMain.handle(IPC.EXTENSIONS_LOAD_UNPACKED, async (_e, raw) => {
    const parsed = validatePayload(ExtensionLoadSchema, raw);
    let targetDir = parsed?.path;
    if (!targetDir) {
      const res = await dialog.showOpenDialog({
        title: 'Select Unpacked Chromium Extension Directory',
        properties: ['openDirectory']
      });
      if (res.canceled || res.filePaths.length === 0) return null;
      targetDir = res.filePaths[0];
    }
    const ses = ctx.windowManager.initNormalSession();
    return ctx.extensionsManager.loadUnpacked(ses, targetDir);
  });
  ipcMain.handle(IPC.EXTENSIONS_TOGGLE, (_e, raw) => {
    const { id, enabled } = validatePayload(ExtensionToggleSchema, raw);
    const ses = ctx.windowManager.initNormalSession();
    return ctx.extensionsManager.toggleExtension(ses, id, enabled);
  });
  ipcMain.handle(IPC.EXTENSIONS_RELOAD, (_e, raw) => {
    const id = validatePayload(ExtensionIdSchema, raw);
    const ses = ctx.windowManager.initNormalSession();
    return ctx.extensionsManager.reloadExtension(ses, id);
  });
  ipcMain.handle(IPC.EXTENSIONS_REMOVE, (_e, raw) => {
    const id = validatePayload(ExtensionIdSchema, raw);
    const ses = ctx.windowManager.initNormalSession();
    return ctx.extensionsManager.removeExtension(ses, id);
  });

  ipcMain.handle(IPC.SYSTEM_GET_VERSIONS, () => ({
    app: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }));

  ipcMain.handle(IPC.SYSTEM_GET_LICENSES, async () => {
    const fs = await import('node:fs');
    const candidates = [
      process.resourcesPath ? path.join(process.resourcesPath, 'THIRD_PARTY_LICENSES.md') : '',
      path.join(process.cwd(), 'THIRD_PARTY_LICENSES.md')
    ].filter(Boolean);
    for (const p of candidates) {
      if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
    }
    return 'Third-party license notices are located in THIRD_PARTY_LICENSES.md.';
  });

  ipcMain.handle(IPC.APP_RELAUNCH, () => {
    app.relaunch();
    app.exit(0);
  });
}

// Never auto-bypass SSL/TLS certificate errors
app.on('certificate-error', (event, wc, url, error, _cert, callback) => {
  event.preventDefault();
  callback(false);
  windowManager?.handleCertificateError(wc.id, url, error);
});

// Supply Private Mode VPN proxy credentials only for non-persistent private sessions
app.on('login', (event, webContents, _details, authInfo, callback) => {
  if (authInfo.isProxy && !webContents.session.isPersistent()) {
    const prof = privateVpnManager?.getActiveProfile();
    if (prof?.username) {
      event.preventDefault();
      callback(prof.username, prof.password || '');
    }
  }
});

app.whenReady().then(bootstrap);

app.on('before-quit', () => {
  sessionManager?.flush();
  windowManager?.dispose();
  adBlockEngine?.dispose();
  telemetryClient?.stop();
  remoteConfigClient?.stop();
  database?.close();
});

app.on('will-quit', () => {
  telemetryClient?.stop();
  remoteConfigClient?.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (windowManager && !windowManager.getWindow(1)) {
    void windowManager.createWindow('normal');
  }
});
