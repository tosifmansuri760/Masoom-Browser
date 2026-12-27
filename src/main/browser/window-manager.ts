import path from 'node:path';
import fs from 'node:fs';
import {
  BrowserWindow,
  Menu,
  WebContentsView,
  app,
  dialog,
  session,
  shell,
  type Session
} from 'electron';
import { IPC } from '../../shared/channels';
import type { ReaderArticle, SpaceId, SplitViewState, TabInfo, WindowMode } from '../../shared/types';
import { resolveUserInput } from '../../shared/utils/urlResolver';
import type { MasoomDatabase } from '../database/db';
import type { AdBlockEngine } from '../adblock/AdBlockEngine';
import type { CosmeticInjector } from '../adblock/CosmeticInjector';
import type { BookmarksManager } from '../bookmarks/bookmarks-manager';
import type { DownloadsManager } from '../downloads/downloads-manager';
import type { ExtensionsManager } from '../extensions/extensions-manager';
import type { HistoryManager } from '../history/history-manager';
import { PermissionManager } from '../privacy/PermissionManager';
import { PrivateVpnManager, shouldBlockPrivateRequest } from '../privacy/PrivateVpnManager';
import { RequestHardener } from '../privacy/RequestHardener';
import { extractAndSanitizeArticle } from '../reader/ReaderExtractor';
import type { RemoteConfigClient } from '../remote/RemoteConfigClient';
import { classifyNetworkError, isExternalProtocol, isSafeNavigationUrl } from '../security/guards';
import { SessionManager } from '../tabs/SessionManager';
import { PerformanceManager } from '../performance/PerformanceManager';
import { TabManager } from '../tabs/TabManager';
import type { AppUpdater } from '../updater/AppUpdater';
import { PrivateWindowManager, buildPrivatePartitionName } from './PrivateWindowManager';

interface ManagedWindow {
  windowId: number;
  win: BrowserWindow;
  mode: WindowMode;
  session: Session;
  views: Map<string, WebContentsView>;
  activeTabId: string | null;
  topOffset: number;
  leftOffset: number;
  overlayOpen: boolean;
  split: SplitViewState;
  activeSpace: SpaceId;
  lastActiveBySpace: Map<SpaceId, string>;
}

export class WindowManager {
  private windows = new Map<number, ManagedWindow>();
  private wcToTab = new Map<number, { windowId: number; tabId: string }>();
  private pendingProtocols = new Map<string, string>();
  private normalSession: Session | null = null;
  private nextTabId = 1;
  private performanceManager: PerformanceManager;

  constructor(
    private readonly deps: {
      database: MasoomDatabase;
      permissionManager: PermissionManager;
      requestHardener: RequestHardener;
      remoteConfigClient: RemoteConfigClient;
      privateWindowManager: PrivateWindowManager;
      adBlockEngine: AdBlockEngine;
      cosmeticInjector: CosmeticInjector;
      bookmarksManager: BookmarksManager;
      historyManager: HistoryManager;
      downloadsManager: DownloadsManager;
      extensionsManager: ExtensionsManager;
      tabManager: TabManager;
      sessionManager: SessionManager;
      appUpdater?: AppUpdater;
      privateVpnManager?: PrivateVpnManager;
    }
  ) {
    this.deps.remoteConfigClient.on('updated', () => {
      const cfg = this.deps.remoteConfigClient.getStatus().config;
      this.deps.appUpdater?.checkRelease(cfg.appRelease ?? null);
      this.broadcastRemoteConfig();
    });
    this.deps.appUpdater?.on('status-updated', () => {
      this.broadcastUpdateStatus();
    });
    this.deps.privateVpnManager?.on('state-updated', () => {
      this.broadcastPrivateVpnState();
    });

    this.performanceManager = new PerformanceManager(
      () => this.deps.database.getSettings(),
      this.deps.tabManager,
      (windowId, tab) => void this.suspendTab(windowId, tab)
    );
    this.performanceManager.start(() =>
      Array.from(this.windows.values()).map((m) => ({
        windowId: m.windowId,
        activeTabId: m.activeTabId
      }))
    );
  }

  getPageUrlForWebContentsId(wcId: number): string {
    const ref = this.wcToTab.get(wcId);
    if (!ref) return '';
    return this.deps.tabManager.getTab(ref.windowId, ref.tabId)?.url || '';
  }

  getOpenTabsForWindow(windowId: number): TabInfo[] {
    return this.deps.tabManager.getTabs(windowId);
  }

  initNormalSession(): Session {
    if (this.normalSession) return this.normalSession;
    const ses = session.fromPartition('persist:masoom-normal');
    this.configureSession(ses, 'normal', 0);
    this.normalSession = ses;
    void this.deps.extensionsManager.restoreEnabledExtensions(ses);
    return ses;
  }

  private configureSession(ses: Session, mode: WindowMode, windowId: number): void {
    this.deps.adBlockEngine.attachToSession(ses, {
      getPageUrl: (wcId) => this.getPageUrlForWebContentsId(wcId),
      onBeforeAnyRequest: (details) =>
        mode !== 'normal' &&
        Boolean(this.deps.privateVpnManager && shouldBlockPrivateRequest(details.url, this.deps.privateVpnManager.getState())),
      onBeforeTopLevel: (details) =>
        this.deps.requestHardener.hardenTopLevelRequest(details.url, this.deps.database.getSettings()),
      onBlocked: () => this.broadcastAdblockStats()
    });

    if (mode !== 'normal') {
      void this.deps.privateVpnManager?.attachToPrivateSession(ses);
    }

    this.deps.requestHardener.applyPrivacyHeaders(ses, () => this.deps.database.getSettings());

    this.deps.permissionManager.configureSession(ses, mode, (wc, payload) => {
      const ref = this.wcToTab.get(wc.id);
      const winEntry = ref ? this.windows.get(ref.windowId) : null;
      if (winEntry && !winEntry.win.isDestroyed()) {
        winEntry.win.webContents.send(IPC.PERMISSION_PROMPT, payload);
      }
    });

    this.deps.downloadsManager.attachToSession(ses, mode, windowId);
  }

  async createWindow(mode: WindowMode = 'normal', initialUrl?: string): Promise<number> {
    const isMac = process.platform === 'darwin';
    const win = new BrowserWindow({
      width: 1340,
      height: 860,
      minWidth: 800,
      minHeight: 540,
      frame: isMac,
      titleBarStyle: isMac ? 'hiddenInset' : 'default',
      title: mode === 'private' ? 'Masoom — Private' : 'Masoom',
      icon: path.join(process.cwd(), 'resources', 'icons', 'icon.png'),
      backgroundColor: '#141517',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    const windowId = win.id;
    const ses =
      mode === 'normal'
        ? this.initNormalSession()
        : session.fromPartition(buildPrivatePartitionName(mode, windowId), { cache: false });

    if (mode !== 'normal') {
      this.configureSession(ses, mode, windowId);
      this.deps.privateWindowManager.registerSession(windowId, mode, ses);
    }

    const managed: ManagedWindow = {
      windowId,
      win,
      mode,
      session: ses,
      views: new Map(),
      activeTabId: null,
      topOffset: 0,
      leftOffset: 248,
      overlayOpen: false,
      split: { enabled: false, secondaryTabId: null, ratio: 0.5 },
      activeSpace: 'personal',
      lastActiveBySpace: new Map()
    };
    this.windows.set(windowId, managed);
    this.deps.tabManager.initWindow(windowId);
    this.installMenu(win, mode);

    const syncBounds = () => this.layoutActiveTab(windowId);
    win.on('resize', syncBounds);
    win.on('maximize', syncBounds);
    win.on('unmaximize', syncBounds);
    win.on('enter-full-screen', syncBounds);
    win.on('leave-full-screen', syncBounds);
    win.on('focus', () => {
      void this.deps.remoteConfigClient.syncNow();
    });

    win.webContents.once('did-finish-load', async () => {
      win.webContents.send(IPC.WINDOW_INIT, {
        windowId,
        mode,
        platform: process.platform,
        appVersion: app.getVersion(),
        settings: this.deps.database.getSettings(),
        bookmarks: this.deps.bookmarksManager.getAll(),
        adblockStats: this.deps.adBlockEngine.getStats(),
        remoteConfig: this.deps.remoteConfigClient.getStatus(),
        dismissedBanners: this.deps.database.getDismissedBanners(),
        updateStatus: this.deps.appUpdater?.getStatus(),
        privateVpnState: this.deps.privateVpnManager?.getState()
      });

      const settings = this.deps.database.getSettings();

      if (initialUrl) {
        this.createTab(windowId, initialUrl);
      } else if (mode === 'normal') {
        const startup = this.deps.sessionManager.resolveStartupTabs(settings);
        const firstWin = startup[0];
        if (firstWin && firstWin.tabs.length > 0) {
          const activeIdx = Math.min(Math.max(0, firstWin.activeIndex), firstWin.tabs.length - 1);
          const createdIds: string[] = [];
          firstWin.tabs.forEach((t, idx) => {
            const tab = this.createTab(windowId, t.url, {
              pinned: t.pinned,
              suspended: idx !== activeIdx && !t.url.startsWith('masoom://'),
              title: t.title,
              spaceId: t.spaceId ?? 'personal'
            });
            if (tab) createdIds.push(tab.id);
          });
          if (createdIds[activeIdx]) {
            this.switchTab(windowId, createdIds[activeIdx]);
          }
        } else {
          this.createTab(windowId, 'masoom://newtab');
        }
      } else {
        this.createTab(windowId, 'masoom://private-newtab');
      }
    });

    const rendererUrl = process.env['ELECTRON_RENDERER_URL'];
    if (rendererUrl) {
      await win.loadURL(`${rendererUrl}?windowId=${windowId}&mode=${mode}`);
    } else {
      await win.loadFile(path.join(__dirname, '../renderer/index.html'), {
        query: { windowId: String(windowId), mode }
      });
    }

    win.on('closed', async () => {
      for (const [tabId, view] of managed.views.entries()) {
        this.wcToTab.delete(view.webContents.id);
        this.deps.adBlockEngine.clearTabCounter(view.webContents.id);
        try {
          if (!view.webContents.isDestroyed()) view.webContents.close();
        } catch {
          // ignore
        }
        managed.views.delete(tabId);
      }
      this.deps.tabManager.destroyWindow(windowId);
      this.windows.delete(windowId);

      if (mode !== 'normal') {
        this.deps.privateVpnManager?.detachSession(managed.session);
        await this.deps.privateWindowManager.teardownWindow(
          windowId,
          this.deps.database.getSettings().privateMode.clearOnClose
        );
        this.deps.downloadsManager.purgePrivateWindow(windowId);
      }
    });

    return windowId;
  }

  private installMenu(win: BrowserWindow, _mode: WindowMode): void {
    const isMac = process.platform === 'darwin';
    const sendShortcut = (name: string) => {
      if (!win.isDestroyed()) win.webContents.send(IPC.SHORTCUT_TRIGGERED, name);
    };

    const template: Electron.MenuItemConstructorOptions[] = [
      ...(isMac ? [{ role: 'appMenu' as const }] : []),
      {
        label: 'File',
        submenu: [
          { label: 'New Tab', accelerator: 'CmdOrCtrl+T', click: () => this.createTab(win.id, 'masoom://newtab') },
          { label: 'Reopen Closed Tab', accelerator: 'CmdOrCtrl+Shift+T', click: () => this.restoreClosedTab(win.id) },
          { label: 'New Window', accelerator: 'CmdOrCtrl+N', click: () => void this.createWindow('normal') },
          { label: 'New Private Window', accelerator: 'CmdOrCtrl+Shift+N', click: () => void this.createWindow('private') },
          { label: 'Command Palette', accelerator: 'CmdOrCtrl+K', click: () => sendShortcut('command-palette') },
          { type: 'separator' },
          { label: 'Print', accelerator: 'CmdOrCtrl+P', click: () => this.printActiveTab(win.id) },
          {
            label: 'Close Tab',
            accelerator: 'CmdOrCtrl+W',
            click: () => {
              const m = this.windows.get(win.id);
              if (m?.activeTabId) this.closeTab(win.id, m.activeTabId);
            }
          }
        ]
      },
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          { label: 'Focus Address Bar', accelerator: 'CmdOrCtrl+L', click: () => sendShortcut('focus-omnibox') },
          { label: 'Find in Page', accelerator: 'CmdOrCtrl+F', click: () => sendShortcut('find') },
          { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => this.reloadActiveTab(win.id) },
          { label: 'Zoom In', accelerator: 'CmdOrCtrl+=', click: () => this.zoomActiveTab(win.id, 0.1) },
          { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => this.zoomActiveTab(win.id, -0.1) },
          { label: 'Reset Zoom', accelerator: 'CmdOrCtrl+0', click: () => this.zoomActiveTab(win.id, 0) },
          { label: 'Bookmark Page', accelerator: 'CmdOrCtrl+D', click: () => sendShortcut('bookmark') },
          { label: 'History', accelerator: 'CmdOrCtrl+H', click: () => sendShortcut('open-history') },
          { label: 'Downloads', accelerator: 'CmdOrCtrl+J', click: () => sendShortcut('open-downloads') },
          { label: 'Next Tab', accelerator: 'Ctrl+Tab', click: () => this.switchTabRelative(win.id, 1) },
          { label: 'Previous Tab', accelerator: 'Ctrl+Shift+Tab', click: () => this.switchTabRelative(win.id, -1) },
          { label: 'Fullscreen', accelerator: 'F11', click: () => win.setFullScreen(!win.isFullScreen()) },
          { label: 'Developer Tools', accelerator: 'F12', click: () => this.toggleDevTools(win.id) }
        ]
      }
    ];

    const menu = Menu.buildFromTemplate(template);
    if (isMac) {
      Menu.setApplicationMenu(menu);
    } else {
      win.setMenu(menu);
    }
  }

  private createViewForTab(managed: ManagedWindow, tab: TabInfo): WebContentsView {
    const view = new WebContentsView({
      webPreferences: {
        session: managed.session,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    const wc = view.webContents;
    this.deps.permissionManager.applyWebContentsPrivacy(wc, managed.mode);
    wc.setWebRTCIPHandlingPolicy(this.deps.database.getSettings().privacy.webrtcPolicy);
    managed.views.set(tab.id, view);
    this.wcToTab.set(wc.id, { windowId: managed.windowId, tabId: tab.id });

    // Cross-platform keyboard shortcuts inside WebContentsView
    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const mod = process.platform === 'darwin' ? input.meta : input.control;

      if (input.key === 'F11') {
        event.preventDefault();
        managed.win.setFullScreen(!managed.win.isFullScreen());
        return;
      }
      if (input.key === 'F12') {
        event.preventDefault();
        this.toggleDevTools(managed.windowId);
        return;
      }
      if (!mod) return;

      const lower = input.key.toLowerCase();
      if (lower === 'k') {
        event.preventDefault();
        managed.win.webContents.send(IPC.SHORTCUT_TRIGGERED, 'command-palette');
      } else if (lower === 't' && !input.shift) {
        event.preventDefault();
        this.createTab(managed.windowId, managed.mode === 'normal' ? 'masoom://newtab' : 'masoom://private');
      } else if (lower === 't' && input.shift) {
        event.preventDefault();
        this.restoreClosedTab(managed.windowId);
      } else if (lower === 'w') {
        event.preventDefault();
        this.closeTab(managed.windowId, tab.id);
      } else if (lower === 'l') {
        event.preventDefault();
        managed.win.webContents.send(IPC.SHORTCUT_TRIGGERED, 'focus-omnibox');
      } else if (lower === 'r') {
        event.preventDefault();
        this.reloadActiveTab(managed.windowId);
      } else if (lower === 'f') {
        event.preventDefault();
        managed.win.webContents.send(IPC.SHORTCUT_TRIGGERED, 'find');
      } else if (lower === 'h') {
        event.preventDefault();
        managed.win.webContents.send(IPC.SHORTCUT_TRIGGERED, 'open-history');
      } else if (lower === 'j') {
        event.preventDefault();
        managed.win.webContents.send(IPC.SHORTCUT_TRIGGERED, 'open-downloads');
      } else if (lower === 'd') {
        event.preventDefault();
        managed.win.webContents.send(IPC.SHORTCUT_TRIGGERED, 'bookmark');
      } else if (lower === 'p') {
        event.preventDefault();
        this.printActiveTab(managed.windowId);
      } else if (input.key === 'Tab') {
        event.preventDefault();
        this.switchTabRelative(managed.windowId, input.shift ? -1 : 1);
      } else if (/^[1-9]$/.test(input.key)) {
        event.preventDefault();
        this.switchTabByIndex(managed.windowId, Number(input.key) - 1);
      } else if (input.key === '=' || input.key === '+') {
        event.preventDefault();
        this.zoomActiveTab(managed.windowId, 0.1);
      } else if (input.key === '-') {
        event.preventDefault();
        this.zoomActiveTab(managed.windowId, -0.1);
      } else if (input.key === '0') {
        event.preventDefault();
        this.zoomActiveTab(managed.windowId, 0);
      }
    });

    wc.on('found-in-page', (_e, result) => {
      if (!managed.win.isDestroyed()) {
        managed.win.webContents.send(IPC.TAB_FOUND_IN_PAGE, {
          activeMatchOrdinal: result.activeMatchOrdinal,
          matches: result.matches,
          finalUpdate: result.finalUpdate
        });
      }
    });

    wc.setWindowOpenHandler(({ url }) => {
      if (isExternalProtocol(url)) {
        this.promptExternalProtocol(managed.windowId, url);
        return { action: 'deny' };
      }
      if (isSafeNavigationUrl(url, tab.url)) {
        this.createTab(managed.windowId, url);
      }
      return { action: 'deny' };
    });

    wc.on('will-navigate', (event, targetUrl) => {
      if (isExternalProtocol(targetUrl)) {
        event.preventDefault();
        this.promptExternalProtocol(managed.windowId, targetUrl);
        return;
      }
      if (!isSafeNavigationUrl(targetUrl, tab.url)) {
        event.preventDefault();
      }
    });

    wc.on('media-started-playing', () => {
      tab.audible = true;
      this.emitTabs(managed.windowId);
    });

    wc.on('media-paused', () => {
      tab.audible = false;
      this.emitTabs(managed.windowId);
    });

    wc.on('did-start-loading', () => {
      tab.loading = true;
      this.emitTabs(managed.windowId);
    });

    wc.on('did-stop-loading', () => {
      tab.loading = false;
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      void this.deps.cosmeticInjector.injectForPage(wc, tab.url);
      if (tab.scrollY > 0) {
        void wc.executeJavaScript(`window.scrollTo(0, ${Math.round(tab.scrollY)})`).catch(() => {});
        tab.scrollY = 0;
      }
      this.emitTabs(managed.windowId);
    });

    wc.on('page-title-updated', (_e, title) => {
      if (!tab.url.startsWith('masoom://')) {
        tab.title = title || tab.url;
        this.emitTabs(managed.windowId);
      }
    });

    wc.on('page-favicon-updated', (_e, favicons) => {
      if (favicons.length > 0) {
        tab.favicon = favicons[0];
        this.emitTabs(managed.windowId);
      }
    });

    const onNav = (url: string) => {
      if (tab.url.startsWith('masoom://') && url === 'about:blank') return;
      tab.url = url;
      tab.isHttps = url.startsWith('https://');
      tab.insecureWarning = url.startsWith('http://') && !url.includes('localhost') && !url.includes('127.0.0.1');
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      tab.readerMode = false;
      this.deps.adBlockEngine.resetTabCounter(wc.id);
      this.deps.tabManager.recomputeDuplicates(this.deps.tabManager.getTabs(managed.windowId));
      this.deps.historyManager.recordVisit(tab.title, url, managed.mode, tab.favicon);
      if (managed.mode === 'normal') {
        this.scheduleNormalSessionSave();
      }
      this.emitTabs(managed.windowId);
      this.layoutActiveTab(managed.windowId);
    };

    wc.on('did-navigate', (_e, url) => onNav(url));
    wc.on('did-navigate-in-page', (_e, url) => onNav(url));

    wc.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL) => {
      if (errorCode === -3) return;
      const origHttp = this.deps.requestHardener.consumeUpgradedFallback(validatedURL);
      if (origHttp && !managed.win.isDestroyed()) {
        managed.win.webContents.send(IPC.TAB_LOAD_ERROR, {
          tabId: tab.id,
          errorCode,
          errorType: 'http_warning',
          description: 'HTTPS upgrade failed or timed out. This site does not support secure HTTPS connections.',
          url: origHttp
        });
        return;
      }
      const info = classifyNetworkError(tab.id, errorCode, errorDescription, validatedURL);
      if (!managed.win.isDestroyed()) {
        managed.win.webContents.send(IPC.TAB_LOAD_ERROR, info);
      }
    });

    wc.on('render-process-gone', () => {
      if (!managed.win.isDestroyed()) {
        managed.win.webContents.send(IPC.TAB_UNRESPONSIVE, { tabId: tab.id, unresponsive: false });
        managed.win.webContents.send(IPC.TAB_LOAD_ERROR, {
          tabId: tab.id,
          errorCode: -1,
          errorType: 'crashed',
          description: 'This tab renderer process stopped unexpectedly. Reload to recover.',
          url: tab.url
        });
      }
    });

    wc.on('unresponsive', () => {
      if (!managed.win.isDestroyed()) {
        managed.win.webContents.send(IPC.TAB_UNRESPONSIVE, { tabId: tab.id, unresponsive: true });
      }
    });

    wc.on('responsive', () => {
      if (!managed.win.isDestroyed()) {
        managed.win.webContents.send(IPC.TAB_UNRESPONSIVE, { tabId: tab.id, unresponsive: false });
      }
    });

    return view;
  }

  createTab(
    windowId: number,
    rawInput = 'masoom://newtab',
    opts?: { pinned?: boolean; suspended?: boolean; title?: string; spaceId?: SpaceId }
  ): TabInfo | null {
    const managed = this.windows.get(windowId);
    if (!managed || managed.win.isDestroyed()) return null;

    const settings = this.deps.database.getSettings();
    const resolved = resolveUserInput(rawInput, settings);
    const tabId = `tab-${this.nextTabId++}`;
    const isLazySuspended = Boolean(opts?.suspended && !resolved.url.startsWith('masoom://'));

    const tab: TabInfo = {
      id: tabId,
      windowId,
      wcId: 0,
      title: opts?.title || (resolved.url.startsWith('masoom://') ? 'New Tab' : resolved.url),
      url: resolved.url,
      favicon: '',
      thumbnailDataUrl: '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      pinned: Boolean(opts?.pinned),
      muted: false,
      audible: false,
      suspended: isLazySuspended,
      scrollY: 0,
      zoomFactor: 1,
      readerMode: false,
      isDuplicate: false,
      blockedCount: 0,
      blockedAds: 0,
      blockedTrackers: 0,
      isHttps: resolved.url.startsWith('https://'),
      insecureWarning: resolved.url.startsWith('http://'),
      lastActiveAt: Date.now(),
      spaceId: opts?.spaceId ?? managed.activeSpace
    };

    if (isLazySuspended) {
      this.deps.tabManager.addTab(windowId, tab);
      this.emitTabs(windowId);
      return tab;
    }

    const view = this.createViewForTab(managed, tab);
    tab.wcId = view.webContents.id;
    this.deps.tabManager.addTab(windowId, tab);

    this.switchTab(windowId, tabId);
    this.navigateTab(windowId, tabId, resolved.url);
    return tab;
  }

  private promptExternalProtocol(windowId: number, url: string): void {
    const managed = this.windows.get(windowId);
    if (!managed || managed.win.isDestroyed()) return;
    const requestId = `proto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.pendingProtocols.set(requestId, url);
    managed.win.webContents.send(IPC.PROTOCOL_PROMPT, { requestId, url });
  }

  respondExternalProtocol(requestId: string, allow: boolean): void {
    const url = this.pendingProtocols.get(requestId);
    this.pendingProtocols.delete(requestId);
    if (allow && url) {
      void shell.openExternal(url);
    }
  }

  private async captureTabThumbnail(managed: ManagedWindow, tabId: string): Promise<void> {
    const view = managed.views.get(tabId);
    const tab = this.deps.tabManager.getTab(managed.windowId, tabId);
    if (!view || !tab || tab.url.startsWith('masoom://') || view.webContents.isDestroyed()) return;
    try {
      const image = await view.webContents.capturePage();
      if (!image.isEmpty()) {
        tab.thumbnailDataUrl = image.resize({ width: 240 }).toDataURL();
      }
    } catch {
      // ignore thumbnail capture errors
    }
  }

  switchTab(windowId: number, tabId: string): void {
    const managed = this.windows.get(windowId);
    if (!managed) return;
    const tab = this.deps.tabManager.getTab(windowId, tabId);
    if (!tab) return;

    if (managed.activeTabId && managed.activeTabId !== tabId) {
      const prevId = managed.activeTabId;
      void this.captureTabThumbnail(managed, prevId);
      const prevView = managed.views.get(prevId);
      if (prevView) {
        try {
          managed.win.contentView.removeChildView(prevView);
        } catch {
          // ignore
        }
      }
    }

    // Wake suspended tab by creating a fresh WebContentsView and reloading URL + scroll position
    let nextView = managed.views.get(tabId);
    if (tab.suspended || !nextView) {
      nextView = this.createViewForTab(managed, tab);
      this.deps.tabManager.markAwoken(windowId, tabId, nextView.webContents.id);
      if (tab.url && !tab.url.startsWith('masoom://')) {
        void nextView.webContents.loadURL(tab.url).catch(() => {});
      }
    } else {
      tab.lastActiveAt = Date.now();
    }

    managed.activeTabId = tabId;
    managed.activeSpace = tab.spaceId;
    managed.lastActiveBySpace.set(tab.spaceId, tabId);
    try {
      managed.win.contentView.addChildView(nextView);
    } catch {
      // ignore
    }

    this.layoutActiveTab(windowId);
    this.emitTabs(windowId);
  }

  switchSpace(windowId: number, spaceId: SpaceId): void {
    const managed = this.windows.get(windowId);
    if (!managed || managed.win.isDestroyed()) return;

    if (managed.activeTabId) {
      const curTab = this.deps.tabManager.getTab(windowId, managed.activeTabId);
      if (curTab) {
        managed.lastActiveBySpace.set(curTab.spaceId, curTab.id);
      }
    }

    managed.activeSpace = spaceId;
    const spaceTabs = this.deps.tabManager.getTabsForSpace(windowId, spaceId);

    if (spaceTabs.length === 0) {
      if (managed.activeTabId) {
        const prevView = managed.views.get(managed.activeTabId);
        if (prevView) {
          try {
            managed.win.contentView.removeChildView(prevView);
          } catch {
            // ignore
          }
        }
      }
      const newTabUrl = managed.mode === 'private' ? 'masoom://private-newtab' : 'masoom://newtab';
      this.createTab(windowId, newTabUrl, { spaceId });
      return;
    }

    const rememberedId = managed.lastActiveBySpace.get(spaceId);
    const target = (rememberedId && spaceTabs.find((t) => t.id === rememberedId)) || spaceTabs[spaceTabs.length - 1];
    this.switchTab(windowId, target.id);
  }

  switchTabByIndex(windowId: number, index: number): void {
    const managed = this.windows.get(windowId);
    if (!managed) return;
    const id = this.deps.tabManager.getTabIdByIndex(windowId, index, managed.activeSpace);
    if (id) this.switchTab(windowId, id);
  }

  switchTabRelative(windowId: number, delta: 1 | -1): void {
    const managed = this.windows.get(windowId);
    if (!managed) return;
    const id = this.deps.tabManager.getRelativeTabId(windowId, managed.activeTabId, delta, managed.activeSpace);
    if (id) this.switchTab(windowId, id);
  }

  closeTab(windowId: number, tabId: string): void {
    const managed = this.windows.get(windowId);
    if (!managed) return;
    const view = managed.views.get(tabId);
    if (view) {
      try {
        managed.win.contentView.removeChildView(view);
      } catch {
        // ignore
      }
      this.wcToTab.delete(view.webContents.id);
      this.deps.adBlockEngine.clearTabCounter(view.webContents.id);
      try {
        if (!view.webContents.isDestroyed()) view.webContents.close();
      } catch {
        // ignore
      }
      managed.views.delete(tabId);
    }

    const removed = this.deps.tabManager.closeTab(windowId, tabId, managed.mode);
    const closedSpace = removed?.spaceId ?? managed.activeSpace;
    const remainingInSpace = this.deps.tabManager.getTabsForSpace(windowId, closedSpace);

    if (remainingInSpace.length === 0) {
      const newTabUrl = managed.mode === 'private' ? 'masoom://private-newtab' : 'masoom://newtab';
      this.createTab(windowId, newTabUrl, { spaceId: closedSpace });
      return;
    }

    if (managed.activeTabId === tabId) {
      this.switchTab(windowId, remainingInSpace[remainingInSpace.length - 1].id);
    } else {
      this.emitTabs(windowId);
    }
  }

  duplicateTab(windowId: number, tabId: string): void {
    const tab = this.deps.tabManager.getTab(windowId, tabId);
    if (tab) this.createTab(windowId, tab.url, { spaceId: tab.spaceId });
  }

  togglePinTab(windowId: number, tabId: string): void {
    this.deps.tabManager.togglePin(windowId, tabId);
    this.emitTabs(windowId);
  }

  toggleMuteTab(windowId: number, tabId: string): void {
    const managed = this.windows.get(windowId);
    const tab = this.deps.tabManager.getTab(windowId, tabId);
    const view = managed?.views.get(tabId);
    if (!tab || !view) return;
    tab.muted = !tab.muted;
    view.webContents.setAudioMuted(tab.muted);
    this.emitTabs(windowId);
  }

  reorderTab(windowId: number, fromIndex: number, toIndex: number): void {
    this.deps.tabManager.reorderTab(windowId, fromIndex, toIndex);
    this.emitTabs(windowId);
  }

  restoreClosedTab(windowId: number): void {
    const managed = this.windows.get(windowId);
    const rec = this.deps.tabManager.popClosedTab(windowId);
    if (rec) this.createTab(windowId, rec.url, { pinned: rec.pinned, spaceId: managed?.activeSpace ?? 'personal' });
  }

  navigateTab(windowId: number, tabId: string | undefined, rawInput: string): void {
    const managed = this.windows.get(windowId);
    if (!managed) return;
    const targetId = tabId || managed.activeTabId;
    if (!targetId) return;
    const tab = this.deps.tabManager.getTab(windowId, targetId);
    if (!tab) return;

    const settings = this.deps.database.getSettings();
    const resolved = resolveUserInput(rawInput, settings);
    if (resolved.kind === 'blocked') {
      return;
    }

    let view = managed.views.get(targetId);
    if (tab.suspended || !view) {
      view = this.createViewForTab(managed, tab);
      this.deps.tabManager.markAwoken(windowId, targetId, view.webContents.id);
    }

    tab.url = resolved.url;
    tab.readerMode = false;

    if (resolved.url.startsWith('masoom://')) {
      tab.title =
        resolved.url === 'masoom://settings'
          ? 'Settings'
          : resolved.url === 'masoom://private'
            ? 'Private Mode'
            : 'New Tab';
      tab.loading = false;
      void view.webContents.loadURL('about:blank').catch(() => {});
      this.layoutActiveTab(windowId);
      this.emitTabs(windowId);
      return;
    }

    if (!isSafeNavigationUrl(resolved.url, 'masoom://browser')) return;
    managed.overlayOpen = false;
    this.layoutActiveTab(windowId);
    void view.webContents.loadURL(resolved.url).catch(() => {});
    this.emitTabs(windowId);
  }

  goBack(windowId: number): void {
    const view = this.getActiveView(windowId);
    if (view?.webContents.navigationHistory.canGoBack()) {
      view.webContents.navigationHistory.goBack();
    }
  }

  goForward(windowId: number): void {
    const view = this.getActiveView(windowId);
    if (view?.webContents.navigationHistory.canGoForward()) {
      view.webContents.navigationHistory.goForward();
    }
  }

  reloadActiveTab(windowId: number): void {
    const managed = this.windows.get(windowId);
    if (!managed?.activeTabId) return;
    const tab = this.deps.tabManager.getTab(windowId, managed.activeTabId);
    const view = managed.views.get(managed.activeTabId);
    if (!tab || !view || tab.url.startsWith('masoom://')) return;
    if (tab.loading) view.webContents.stop();
    else view.webContents.reload();
  }

  stopActiveTab(windowId: number): void {
    this.getActiveView(windowId)?.webContents.stop();
  }

  zoomActiveTab(windowId: number, delta: number): void {
    const managed = this.windows.get(windowId);
    if (!managed?.activeTabId) return;
    const tab = this.deps.tabManager.getTab(windowId, managed.activeTabId);
    const view = managed.views.get(managed.activeTabId);
    if (!tab || !view) return;
    tab.zoomFactor = delta === 0 ? 1 : Math.min(3, Math.max(0.5, Number((tab.zoomFactor + delta).toFixed(2))));
    view.webContents.setZoomFactor(tab.zoomFactor);
    this.emitTabs(windowId);
  }

  findInPage(windowId: number, text: string, forward = true, matchCase = false, findNext = false): void {
    const view = this.getActiveView(windowId);
    if (!view || !text) return;
    view.webContents.findInPage(text, { forward, matchCase, findNext });
  }

  stopFindInPage(windowId: number): void {
    this.getActiveView(windowId)?.webContents.stopFindInPage('clearSelection');
  }

  printActiveTab(windowId: number): void {
    this.getActiveView(windowId)?.webContents.print();
  }

  async saveActiveTabAsPdf(windowId: number): Promise<string | null> {
    const managed = this.windows.get(windowId);
    const view = this.getActiveView(windowId);
    if (!managed || !view) return null;
    const res = await dialog.showSaveDialog(managed.win, {
      title: 'Save Page as PDF',
      defaultPath: 'page.pdf',
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
    });
    if (res.canceled || !res.filePath) return null;
    const pdfBuffer = await view.webContents.printToPDF({});
    fs.writeFileSync(res.filePath, pdfBuffer);
    return res.filePath;
  }

  toggleDevTools(windowId: number): void {
    this.getActiveView(windowId)?.webContents.toggleDevTools();
  }

  async toggleReaderMode(windowId: number): Promise<ReaderArticle | null> {
    const managed = this.windows.get(windowId);
    if (!managed?.activeTabId) return null;
    const tab = this.deps.tabManager.getTab(windowId, managed.activeTabId);
    const view = managed.views.get(managed.activeTabId);
    if (!tab || !view || tab.url.startsWith('masoom://')) return null;

    if (tab.readerMode) {
      tab.readerMode = false;
      this.layoutActiveTab(windowId);
      this.emitTabs(windowId);
      return null;
    }

    try {
      const html = (await view.webContents.executeJavaScript('document.documentElement.outerHTML')) as string;
      const article = extractAndSanitizeArticle(html, tab.url, tab.title);
      if (!article) return null;
      tab.readerMode = true;
      managed.win.webContents.send(IPC.TAB_READER_DATA, article);
      this.layoutActiveTab(windowId);
      this.emitTabs(windowId);
      return article;
    } catch {
      return null;
    }
  }

  private scheduleNormalSessionSave(): void {
    const normalWindows = Array.from(this.windows.values())
      .filter((w) => w.mode === 'normal')
      .map((w) => ({
        tabs: this.deps.tabManager.getTabs(w.windowId),
        activeTabId: w.activeTabId
      }));
    this.deps.sessionManager.scheduleSave(normalWindows);
  }

  async startElementPicker(windowId: number): Promise<void> {
    const managed = this.windows.get(windowId);
    const view = this.getActiveView(windowId);
    if (!managed || !view) return;
    const pageUrl = view.webContents.getURL();
    const selector = await this.deps.cosmeticInjector.pickElement(view.webContents);
    if (selector && pageUrl.startsWith('http')) {
      try {
        const host = new URL(pageUrl).hostname.toLowerCase();
        const rules = this.deps.cosmeticInjector.addRule(host, selector);
        const created = rules.find((r) => r.hostname === host && r.selector === selector);
        if (!managed.win.isDestroyed()) {
          managed.win.webContents.send(IPC.ADBLOCK_ELEMENT_PICKED, created || { id: 0, hostname: host, selector, createdAt: Date.now() });
        }
      } catch {
        // ignore
      }
    }
  }

  proceedHttpOnce(windowId: number, httpUrl: string): void {
    this.deps.requestHardener.allowHttpOnce(httpUrl);
    this.navigateTab(windowId, undefined, httpUrl);
  }

  setChromeMetrics(windowId: number, topOffset: number, leftOffset: number, overlayOpen: boolean): void {
    const managed = this.windows.get(windowId);
    if (!managed) return;
    managed.topOffset = topOffset;
    managed.leftOffset = leftOffset;
    managed.overlayOpen = overlayOpen;
    this.layoutActiveTab(windowId);
  }

  setTabSpace(windowId: number, tabId: string, spaceId: SpaceId): void {
    const tab = this.deps.tabManager.getTab(windowId, tabId);
    if (!tab) return;
    tab.spaceId = spaceId;
    this.emitTabs(windowId);
  }

  toggleSplitView(windowId: number, secondaryTabId?: string | null): SplitViewState {
    const managed = this.windows.get(windowId);
    if (!managed) return { enabled: false, secondaryTabId: null, ratio: 0.5 };

    if (managed.split.enabled && !secondaryTabId) {
      if (managed.split.secondaryTabId) {
        const secView = managed.views.get(managed.split.secondaryTabId);
        if (secView) {
          secView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
          try {
            managed.win.contentView.removeChildView(secView);
          } catch {
            // ignore
          }
        }
      }
      managed.split = { enabled: false, secondaryTabId: null, ratio: managed.split.ratio };
    } else {
      const tabs = this.deps.tabManager.getTabs(windowId);
      const targetSecId =
        secondaryTabId ??
        tabs.find((t) => t.id !== managed.activeTabId && !t.url.startsWith('masoom://'))?.id ??
        tabs.find((t) => t.id !== managed.activeTabId)?.id ??
        null;

      if (!targetSecId) {
        const created = this.createTab(windowId, 'https://duckduckgo.com');
        if (created) {
          managed.split = { enabled: true, secondaryTabId: created.id, ratio: managed.split.ratio };
        }
      } else {
        managed.split = { enabled: true, secondaryTabId: targetSecId, ratio: managed.split.ratio };
      }

      if (managed.split.enabled && managed.split.secondaryTabId) {
        const secTab = this.deps.tabManager.getTab(windowId, managed.split.secondaryTabId);
        let secView = managed.views.get(managed.split.secondaryTabId);
        if (secTab && (!secView || secTab.suspended)) {
          secView = this.createViewForTab(managed, secTab);
          this.deps.tabManager.markAwoken(windowId, secTab.id, secView.webContents.id);
          if (secTab.url && !secTab.url.startsWith('masoom://')) {
            void secView.webContents.loadURL(secTab.url).catch(() => {});
          }
        }
        if (secView) {
          try {
            managed.win.contentView.addChildView(secView);
          } catch {
            // ignore
          }
        }
      }
    }

    this.layoutActiveTab(windowId);
    if (!managed.win.isDestroyed()) {
      managed.win.webContents.send(IPC.SPLIT_VIEW_UPDATED, managed.split);
    }
    return managed.split;
  }

  setSplitRatio(windowId: number, ratio: number): SplitViewState {
    const managed = this.windows.get(windowId);
    if (!managed) return { enabled: false, secondaryTabId: null, ratio: 0.5 };
    managed.split.ratio = Math.min(0.8, Math.max(0.2, ratio));
    this.layoutActiveTab(windowId);
    if (!managed.win.isDestroyed()) {
      managed.win.webContents.send(IPC.SPLIT_VIEW_UPDATED, managed.split);
    }
    return managed.split;
  }

  getWindow(windowId: number): BrowserWindow | undefined {
    return this.windows.get(windowId)?.win;
  }

  getWindowMode(windowId: number): WindowMode {
    return this.windows.get(windowId)?.mode || 'normal';
  }

  getActiveView(windowId: number): WebContentsView | undefined {
    const managed = this.windows.get(windowId);
    if (!managed?.activeTabId) return undefined;
    return managed.views.get(managed.activeTabId);
  }

  private layoutActiveTab(windowId: number): void {
    const managed = this.windows.get(windowId);
    if (!managed || managed.win.isDestroyed() || !managed.activeTabId) return;
    const tab = this.deps.tabManager.getTab(windowId, managed.activeTabId);
    const view = managed.views.get(managed.activeTabId);
    if (!tab || !view) return;

    const secView =
      managed.split.enabled && managed.split.secondaryTabId && managed.split.secondaryTabId !== managed.activeTabId
        ? managed.views.get(managed.split.secondaryTabId)
        : undefined;

    const hideView = managed.overlayOpen || tab.url.startsWith('masoom://') || tab.readerMode || tab.suspended;
    if (hideView) {
      view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      if (secView) secView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      return;
    }

    const [width, height] = managed.win.getContentSize();
    const x = Math.max(0, Math.round(managed.leftOffset));
    const y = Math.max(0, Math.round(managed.topOffset));
    const availW = Math.max(0, width - x);
    const availH = Math.max(0, height - y);

    if (secView) {
      const dividerW = 4;
      const leftW = Math.max(120, Math.round(availW * managed.split.ratio - dividerW / 2));
      const rightW = Math.max(120, availW - leftW - dividerW);
      view.setBounds({ x, y, width: leftW, height: availH });
      secView.setBounds({ x: x + leftW + dividerW, y, width: rightW, height: availH });
    } else {
      view.setBounds({ x, y, width: availW, height: availH });
    }
  }

  private emitTabs(windowId: number): void {
    const managed = this.windows.get(windowId);
    if (!managed || managed.win.isDestroyed()) return;
    const list = this.deps.tabManager.getTabs(windowId).map((t) => {
      const c = this.deps.adBlockEngine.getTabCounter(t.wcId);
      return {
        ...t,
        blockedCount: c.total,
        blockedAds: c.ads,
        blockedTrackers: c.trackers
      };
    });
    managed.win.webContents.send(IPC.TABS_UPDATED, {
      tabs: list,
      activeTabId: managed.activeTabId,
      activeSpace: managed.activeSpace
    });
  }

  handleCertificateError(wcId: number, url: string, error: string): void {
    const ref = this.wcToTab.get(wcId);
    if (!ref) return;
    const managed = this.windows.get(ref.windowId);
    if (!managed || managed.win.isDestroyed()) return;
    managed.win.webContents.send(
      IPC.TAB_LOAD_ERROR,
      classifyNetworkError(ref.tabId, -202, error, url)
    );
  }

  broadcastRemoteConfig(): void {
    const status = this.deps.remoteConfigClient.getStatus();
    for (const m of this.windows.values()) {
      if (!m.win.isDestroyed()) m.win.webContents.send(IPC.REMOTE_CONFIG_UPDATED, status);
    }
  }

  broadcastUpdateStatus(): void {
    const status = this.deps.appUpdater?.getStatus();
    if (!status) return;
    for (const m of this.windows.values()) {
      if (!m.win.isDestroyed()) m.win.webContents.send(IPC.UPDATER_STATUS_UPDATED, status);
    }
  }

  broadcastPrivateVpnState(): void {
    const state = this.deps.privateVpnManager?.getState();
    if (!state) return;
    for (const m of this.windows.values()) {
      if (!m.win.isDestroyed() && m.mode !== 'normal') {
        m.win.webContents.send(IPC.PRIVATE_VPN_STATE_UPDATED, state);
      }
    }
  }

  private async suspendTab(windowId: number, tab: TabInfo): Promise<void> {
    const managed = this.windows.get(windowId);
    if (!managed || managed.win.isDestroyed()) return;
    const view = managed.views.get(tab.id);
    let scrollY = 0;
    if (view && !view.webContents.isDestroyed()) {
      try {
        scrollY = Number(await view.webContents.executeJavaScript('window.scrollY || 0')) || 0;
      } catch {
        // ignore
      }
      try {
        managed.win.contentView.removeChildView(view);
      } catch {
        // ignore
      }
      this.wcToTab.delete(view.webContents.id);
      this.deps.adBlockEngine.clearTabCounter(view.webContents.id);
      try {
        view.webContents.close();
      } catch {
        // ignore
      }
      managed.views.delete(tab.id);
    }
    this.deps.tabManager.markSuspended(managed.windowId, tab.id, scrollY);
    this.emitTabs(managed.windowId);
  }

  broadcastSettings(): void {
    const settings = this.deps.database.getSettings();
    for (const m of this.windows.values()) {
      if (!m.win.isDestroyed()) m.win.webContents.send(IPC.SETTINGS_UPDATED, settings);
    }
  }

  broadcastBookmarks(): void {
    const data = this.deps.bookmarksManager.getAll();
    for (const m of this.windows.values()) {
      if (!m.win.isDestroyed()) m.win.webContents.send(IPC.BOOKMARKS_UPDATED, data);
    }
  }

  broadcastDownloads(): void {
    for (const m of this.windows.values()) {
      if (!m.win.isDestroyed()) {
        const list = this.deps.downloadsManager.getDownloads(m.windowId, m.mode !== 'normal');
        m.win.webContents.send(IPC.DOWNLOADS_UPDATED, list);
      }
    }
  }

  broadcastAdblockStats(): void {
    for (const m of this.windows.values()) {
      if (!m.win.isDestroyed()) {
        const activeView = this.getActiveView(m.windowId);
        const stats = this.deps.adBlockEngine.getStats(activeView?.webContents.id);
        m.win.webContents.send(IPC.ADBLOCK_STATS_UPDATED, stats);
        this.emitTabs(m.windowId);
      }
    }
  }

  dispose(): void {
    this.performanceManager.stop();
  }
}
