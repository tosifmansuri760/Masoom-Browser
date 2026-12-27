import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS } from '@shared/constants';
import type {
  AdblockStats,
  BookmarkFolder,
  BookmarkItem,
  BrowserSettings,
  CosmeticRuleRecord,
  DownloadItem,
  ErrorPageInfo,
  HistoryClearRange,
  ReaderArticle,
  TabInfo,
  TorState,
  WindowMode
} from '@shared/types';
import { ElementPickerManager } from './components/ElementPicker';
import { FindBar } from './components/FindBar';
import { ReaderOverlay } from './components/ReaderOverlay';
import { ShieldPopover } from './components/ShieldPopover';
import { TabBar } from './components/TabBar';
import { Toolbar } from './components/Toolbar';
import { TorStatusPopover } from './components/TorStatusPopover';
import { BookmarksPage } from './pages/BookmarksPage';
import { DownloadsPage } from './pages/DownloadsPage';
import { ErrorPage } from './pages/ErrorPage';
import { ExtensionsPage } from './pages/ExtensionsPage';
import { HistoryPage } from './pages/HistoryPage';
import { NewTabPage } from './pages/NewTabPage';
import { PrivacyDashboard } from './pages/PrivacyDashboard';
import { PrivateExplainerPage } from './pages/PrivateExplainerPage';
import { TorNewTabPage } from './pages/TorNewTabPage';
import { SettingsPage } from './settings/SettingsPage';
import { ThemeProvider } from './themes/ThemeProvider';

const params = new URLSearchParams(window.location.search);
const initialWindowId = Number(params.get('windowId')) || 1;
const initialMode = (params.get('mode') as WindowMode) || 'normal';

export const App: React.FC = () => {
  const [windowId, setWindowId] = useState(initialWindowId);
  const [mode, setMode] = useState<WindowMode>(initialMode);
  const [platform, setPlatform] = useState<NodeJS.Platform>('linux');
  const [settings, setSettings] = useState<BrowserSettings>(DEFAULT_SETTINGS);
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [unresponsiveTabs, setUnresponsiveTabs] = useState<Record<string, boolean>>({});
  const [bookmarksData, setBookmarksData] = useState<{ bookmarks: BookmarkItem[]; folders: BookmarkFolder[] }>({
    bookmarks: [],
    folders: []
  });
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [torState, setTorState] = useState<TorState>({
    status: 'disconnected',
    bootstrapProgress: 0,
    message: 'Tor is disconnected',
    socksHost: '127.0.0.1',
    socksPort: 9050,
    controlPort: 9051,
    circuitId: 1,
    usingBundledBinary: false
  });
  const [adblockStats, setAdblockStats] = useState<AdblockStats>({
    totalBlockedAds: 0,
    totalBlockedTrackers: 0,
    totalBlockedRequests: 0,
    estimatedBandwidthSavedBytes: 0,
    perSiteCounts: {},
    tabBlockedDomains: [],
    lastListUpdateAt: 0,
    activeRulesCount: 0
  });

  const [overlaySection, setOverlaySection] = useState<string | null>(null);
  const [shieldOpen, setShieldOpen] = useState(false);
  const [torOpen, setTorOpen] = useState(false);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [bookmarkPopoverOpen, setBookmarkPopoverOpen] = useState(false);
  const [pickerModalOpen, setPickerModalOpen] = useState(false);
  const [lastPickedRule, setLastPickedRule] = useState<CosmeticRuleRecord | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [tabError, setTabError] = useState<ErrorPageInfo | null>(null);
  const [readerArticle, setReaderArticle] = useState<ReaderArticle | null>(null);
  const [permPrompt, setPermPrompt] = useState<{ requestId: string; origin: string; permission: string } | null>(null);
  const [protoPrompt, setProtoPrompt] = useState<{ requestId: string; url: string } | null>(null);
  const [clearDataOpen, setClearDataOpen] = useState(false);
  const [clearOpts, setClearOpts] = useState<{
    history: boolean;
    cookies: boolean;
    cache: boolean;
    siteData: boolean;
    downloads: boolean;
    range: HistoryClearRange;
  }>({ history: true, cookies: true, cache: true, siteData: false, downloads: false, range: 'all' });
  const [headerHeight, setHeaderHeight] = useState(80);

  const headerRef = useRef<HTMLElement>(null);
  const omniboxRef = useRef<HTMLInputElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) || null;
  const overlayOpen = Boolean(
    overlaySection || tabError || protoPrompt || clearDataOpen || downloadsOpen || bookmarkPopoverOpen || pickerModalOpen
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = platform === 'darwin' ? e.metaKey : e.ctrlKey;
      if (e.key === 'F11') {
        e.preventDefault();
        void window.masoomAPI.toggleFullscreen(windowId);
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        void window.masoomAPI.toggleDevTools(windowId);
        return;
      }
      if (!mod) return;
      const lower = e.key.toLowerCase();
      if (lower === 'l') {
        e.preventDefault();
        omniboxRef.current?.focus();
        omniboxRef.current?.select();
      } else if (lower === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if (lower === 'h') {
        e.preventDefault();
        void window.masoomAPI.navigate(windowId, 'masoom://history');
      } else if (lower === 'j') {
        e.preventDefault();
        void window.masoomAPI.getDownloads(windowId).then(setDownloads);
        void window.masoomAPI.navigate(windowId, 'masoom://downloads');
      } else if (e.key === 'Tab') {
        e.preventDefault();
        void window.masoomAPI.switchTabRelative(windowId, e.shiftKey ? -1 : 1);
      } else if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        void window.masoomAPI.switchTabByIndex(windowId, Number(e.key) - 1);
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        void window.masoomAPI.zoom(windowId, 0.1);
      } else if (e.key === '-') {
        e.preventDefault();
        void window.masoomAPI.zoom(windowId, -0.1);
      } else if (e.key === '0') {
        e.preventDefault();
        void window.masoomAPI.zoom(windowId, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [windowId, platform]);

  useEffect(() => {
    const unsubs = [
      window.masoomAPI.onInit((data) => {
        setWindowId(data.windowId);
        setMode(data.mode);
        setPlatform(data.platform);
        setSettings(data.settings);
        setBookmarksData(data.bookmarks);
        setTorState(data.torState);
        setAdblockStats(data.adblockStats);
      }),
      window.masoomAPI.onTabsUpdated((data) => {
        setTabs(data.tabs);
        setActiveTabId(data.activeTabId);
      }),
      window.masoomAPI.onTabError((err) => setTabError(err)),
      window.masoomAPI.onTabUnresponsive(({ tabId, unresponsive }) => {
        setUnresponsiveTabs((prev) => ({ ...prev, [tabId]: unresponsive }));
      }),
      window.masoomAPI.onReaderData((art) => setReaderArticle(art)),
      window.masoomAPI.onTorState(setTorState),
      window.masoomAPI.onSettingsUpdated(setSettings),
      window.masoomAPI.onBookmarksUpdated(setBookmarksData),
      window.masoomAPI.onDownloadsUpdated(setDownloads),
      window.masoomAPI.onAdblockStatsUpdated(setAdblockStats),
      window.masoomAPI.onElementPicked((rule) => {
        setLastPickedRule(rule);
        setPickerModalOpen(true);
      }),
      window.masoomAPI.onPermissionPrompt(setPermPrompt),
      window.masoomAPI.onProtocolPrompt(setProtoPrompt),
      window.masoomAPI.onShortcut((name) => {
        if (name === 'focus-omnibox') {
          omniboxRef.current?.focus();
          omniboxRef.current?.select();
        } else if (name === 'find') {
          setFindOpen((v) => !v);
        } else if (name === 'open-history') {
          setOverlaySection(null);
          void window.masoomAPI.navigate(windowId, 'masoom://history');
        } else if (name === 'open-downloads') {
          setOverlaySection(null);
          void window.masoomAPI.getDownloads(windowId).then(setDownloads);
          void window.masoomAPI.navigate(windowId, 'masoom://downloads');
        } else if (name === 'bookmark') {
          setBookmarkPopoverOpen(true);
        }
      })
    ];
    return () => unsubs.forEach((u) => u());
  }, [windowId]);

  useLayoutEffect(() => {
    const h = headerRef.current ? Math.round(headerRef.current.getBoundingClientRect().height) : 80;
    setHeaderHeight(h);
    void window.masoomAPI.setChromeMetrics(windowId, h, overlayOpen);
  }, [windowId, overlayOpen, bookmarksData.bookmarks.length, settings.general.showBookmarksBar, findOpen, permPrompt]);

  const handleNavigate = (input: string) => {
    if (input === 'masoom://settings') {
      setOverlaySection('general');
      return;
    }
    setOverlaySection(null);
    setTabError(null);
    setReaderArticle(null);
    setShieldOpen(false);
    setTorOpen(false);
    setDownloadsOpen(false);
    setBookmarkPopoverOpen(false);
    void window.masoomAPI.navigate(windowId, input);
  };

  const handleToggleBookmark = () => {
    if (!activeTab || activeTab.url.startsWith('masoom://')) return;
    const exists = bookmarksData.bookmarks.some((b) => b.url === activeTab.url);
    if (exists) {
      void window.masoomAPI.removeBookmark(activeTab.url);
    } else {
      void window.masoomAPI.addBookmark({
        title: activeTab.title || activeTab.url,
        url: activeTab.url,
        favicon: activeTab.favicon
      });
    }
  };

  const currentHost = (() => {
    try {
      return activeTab?.url ? new URL(activeTab.url).hostname : '';
    } catch {
      return '';
    }
  })();

  const isAllowlisted = Boolean(currentHost && settings.adblock.siteAllowlist.includes(currentHost));

  return (
    <ThemeProvider
      theme={settings.appearance.theme}
      accentColor={settings.appearance.accentColor}
      windowMode={mode}
    >
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
        <header ref={headerRef} className="chrome-header">
          <TabBar
            windowId={windowId}
            platform={platform}
            mode={mode}
            tabs={tabs}
            activeTabId={activeTabId}
            onNewTab={() => {
              setOverlaySection(null);
              void window.masoomAPI.newTab(
                windowId,
                mode === 'tor' ? 'masoom://tor-newtab' : mode === 'private' ? 'masoom://private-newtab' : 'masoom://newtab'
              );
            }}
            onSwitchTab={(id) => {
              setOverlaySection(null);
              setTabError(null);
              void window.masoomAPI.switchTab(windowId, id);
            }}
            onCloseTab={(id) => void window.masoomAPI.closeTab(windowId, id)}
            onPinTab={(id) => void window.masoomAPI.pinTab(windowId, id)}
            onMuteTab={(id) => void window.masoomAPI.muteTab(windowId, id)}
            onDuplicateTab={(id) => void window.masoomAPI.duplicateTab(windowId, id)}
            onReorderTab={(from, to) => void window.masoomAPI.reorderTab(windowId, from, to)}
          />

          <Toolbar
            windowId={windowId}
            mode={mode}
            activeTab={activeTab}
            bookmarks={bookmarksData.bookmarks}
            torState={torState}
            showHomeButton={settings.general.showHomeButton}
            activeDownloadCount={downloads.filter((d) => d.state === 'progressing').length}
            omniboxRef={omniboxRef}
            onNavigate={handleNavigate}
            onSwitchTab={(id) => {
              setOverlaySection(null);
              setTabError(null);
              void window.masoomAPI.switchTab(windowId, id);
            }}
            onToggleBookmark={() => {
              handleToggleBookmark();
              if (activeTab && !activeTab.url.startsWith('masoom://')) {
                setBookmarkPopoverOpen(true);
              }
            }}
            onOpenOverlay={(sec) => {
              if (sec === 'downloads') void window.masoomAPI.getDownloads(windowId).then(setDownloads);
              setOverlaySection((cur) => (cur === sec ? null : sec));
            }}
            onToggleShieldPopover={() => {
              setTorOpen(false);
              setDownloadsOpen(false);
              setBookmarkPopoverOpen(false);
              if (!shieldOpen) void window.masoomAPI.getAdblockStats(windowId).then(setAdblockStats);
              setShieldOpen((v) => !v);
            }}
            onToggleTorPopover={() => {
              setShieldOpen(false);
              setDownloadsOpen(false);
              setBookmarkPopoverOpen(false);
              setTorOpen((v) => !v);
            }}
            onToggleDownloadsPopover={() => {
              setShieldOpen(false);
              setTorOpen(false);
              setBookmarkPopoverOpen(false);
              void window.masoomAPI.getDownloads(windowId).then(setDownloads);
              setDownloadsOpen((v) => !v);
            }}
            onSavePdf={async () => {
              const saved = await window.masoomAPI.saveAsPdf(windowId);
              if (saved) {
                setToastMsg(`Saved PDF to ${saved}`);
                setTimeout(() => setToastMsg(''), 3000);
              }
            }}
          />

        {settings.general.showBookmarksBar && bookmarksData.bookmarks.length > 0 && (
          <div className="bookmarks-bar">
            {bookmarksData.bookmarks.map((bm) => (
              <button
                key={bm.id}
                className="bookmark-chip"
                title={bm.url}
                onClick={() => handleNavigate(bm.url)}
              >
                {bm.title}
              </button>
            ))}
          </div>
        )}

        {findOpen && <FindBar windowId={windowId} onClose={() => setFindOpen(false)} />}

        {/* Non-blocking Toolbar Permission Banner */}
        {permPrompt && (
          <div
            className="find-bar"
            style={{ justifyContent: 'space-between', background: 'var(--bg-card)', borderTop: '1px solid var(--accent)' }}
          >
            <span style={{ fontSize: 13 }}>
              <strong>{permPrompt.origin}</strong> requests permission for <strong>{permPrompt.permission}</strong>
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn-secondary"
                onClick={() => {
                  void window.masoomAPI.respondPermission(permPrompt.requestId, 'block', mode === 'normal');
                  setPermPrompt(null);
                }}
              >
                Block
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  void window.masoomAPI.respondPermission(permPrompt.requestId, 'allow-once', false);
                  setPermPrompt(null);
                }}
              >
                Allow Once
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  void window.masoomAPI.respondPermission(permPrompt.requestId, 'allow', mode === 'normal');
                  setPermPrompt(null);
                }}
              >
                Allow
              </button>
            </div>
          </div>
        )}
        {activeTabId && unresponsiveTabs[activeTabId] && (
          <div className="perm-banner" style={{ borderColor: '#f59e0b' }}>
            <span>
              <strong>Page Unresponsive:</strong> This tab is taking too long to respond.
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn-secondary"
                onClick={() => setUnresponsiveTabs((p) => ({ ...p, [activeTabId]: false }))}
              >
                Wait
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  setUnresponsiveTabs((p) => ({ ...p, [activeTabId]: false }));
                  void window.masoomAPI.reload(windowId);
                }}
              >
                Reload
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="content-area" style={{ height: `calc(100vh - ${headerHeight}px)` }}>
        {overlaySection ? (
          <SettingsPage
            section={overlaySection}
            settings={settings}
            bookmarksData={bookmarksData}
            downloads={downloads}
            adblockStats={adblockStats}
            onSelectSection={setOverlaySection}
            onClose={() => setOverlaySection(null)}
            onNavigate={handleNavigate}
            onOpenClearData={() => setClearDataOpen(true)}
          />
        ) : tabError ? (
          <ErrorPage
            error={tabError}
            canGoBack={Boolean(activeTab?.canGoBack)}
            onRetry={() => handleNavigate(tabError.url)}
            onGoBack={() => {
              setTabError(null);
              void window.masoomAPI.goBack(windowId);
            }}
            onProceedHttpOnce={(url) => {
              setTabError(null);
              void window.masoomAPI.proceedHttpOnce(windowId, url);
            }}
            onOpenSettings={() => setOverlaySection('tor')}
          />
        ) : activeTab?.readerMode && readerArticle ? (
          <ReaderOverlay
            article={readerArticle}
            onExit={() => void window.masoomAPI.toggleReaderMode(windowId)}
          />
        ) : activeTab?.url === 'masoom://privacy' ? (
          <PrivacyDashboard
            stats={adblockStats}
            settings={settings}
            onRefreshStats={() => void window.masoomAPI.getAdblockStats(windowId).then(setAdblockStats)}
          />
        ) : activeTab?.url === 'masoom://bookmarks' ? (
          <BookmarksPage
            bookmarks={bookmarksData.bookmarks}
            folders={bookmarksData.folders}
            onNavigate={handleNavigate}
          />
        ) : activeTab?.url === 'masoom://history' ? (
          <HistoryPage onNavigate={handleNavigate} />
        ) : activeTab?.url === 'masoom://downloads' ? (
          <DownloadsPage downloads={downloads} />
        ) : activeTab?.url === 'masoom://extensions' ? (
          <ExtensionsPage settings={settings} />
        ) : activeTab?.url === 'masoom://tor-newtab' ? (
          <TorNewTabPage
            torState={torState}
            onNavigate={handleNavigate}
            onNewIdentity={() => void window.masoomAPI.newTorIdentity()}
            onReconnect={() => void window.masoomAPI.connectTor()}
          />
        ) : activeTab?.url === 'masoom://private' || activeTab?.url === 'masoom://private-newtab' ? (
          <PrivateExplainerPage mode={mode} torState={torState} onNavigate={handleNavigate} />
        ) : activeTab?.url === 'masoom://newtab' ? (
          <NewTabPage
            mode={mode}
            stats={adblockStats}
            background={settings.appearance.newTabBackground}
            showClock={settings.appearance.showClock}
            showShortcuts={settings.appearance.showShortcuts}
            showPrivacyStats={settings.appearance.showPrivacyStats}
            onNavigate={handleNavigate}
          />
        ) : null}
      </main>

      {toastMsg && (
        <div
          className="card"
          style={{ position: 'fixed', bottom: 18, right: 18, zIndex: 950, padding: '10px 14px', borderColor: 'var(--accent)' }}
        >
          {toastMsg}
        </div>
      )}

      {downloadsOpen && (
        <div className="popover">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <strong>Recent Downloads</strong>
            <button
              className="tab-icon-btn"
              onClick={() => {
                setDownloadsOpen(false);
                handleNavigate('masoom://downloads');
              }}
            >
              All (Ctrl+J)
            </button>
          </div>
          {downloads.length === 0 ? (
            <div className="muted">No downloads yet.</div>
          ) : (
            downloads.slice(0, 5).map((d) => (
              <div key={d.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 12.5 }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {d.fileName}
                </div>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  {d.state} {d.totalBytes > 0 ? `· ${Math.round((d.receivedBytes / d.totalBytes) * 100)}%` : ''}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {bookmarkPopoverOpen && activeTab && (
        <div className="popover">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <strong>Bookmark Saved</strong>
            <button className="tab-icon-btn" onClick={() => setBookmarkPopoverOpen(false)}>×</button>
          </div>
          <div className="muted" style={{ marginBottom: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {activeTab.title}
          </div>
          <label className="muted" style={{ display: 'block', marginBottom: 6 }}>Folder</label>
          <select
            defaultValue=""
            onChange={(e) => {
              const bm = bookmarksData.bookmarks.find((b) => b.url === activeTab.url);
              if (bm) {
                void window.masoomAPI.updateBookmark({
                  id: bm.id,
                  title: bm.title,
                  url: bm.url,
                  folderId: e.target.value ? Number(e.target.value) : null
                });
              }
            }}
            style={{ width: '100%', padding: 6, borderRadius: 6, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)', marginBottom: 10 }}
          >
            <option value="">Bookmarks Bar (Root)</option>
            {bookmarksData.folders.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          <button
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={() => {
              setBookmarkPopoverOpen(false);
              handleNavigate('masoom://bookmarks');
            }}
          >
            Open Bookmarks Manager
          </button>
        </div>
      )}

      {shieldOpen && (
        <ShieldPopover
          currentHost={currentHost}
          isAllowlisted={isAllowlisted}
          blockedAds={activeTab?.blockedAds ?? 0}
          blockedTrackers={activeTab?.blockedTrackers ?? 0}
          stats={adblockStats}
          onToggleAllowlist={async () => {
            if (!currentHost) return;
            await window.masoomAPI.toggleSiteAllowlist(currentHost);
            setShieldOpen(false);
            void window.masoomAPI.reload(windowId);
          }}
          onStartPicker={() => {
            setShieldOpen(false);
            void window.masoomAPI.startElementPicker(windowId);
          }}
          onOpenDashboard={() => {
            setShieldOpen(false);
            handleNavigate('masoom://privacy');
          }}
          onManageCustomRules={() => {
            setShieldOpen(false);
            setPickerModalOpen(true);
          }}
        />
      )}

      {pickerModalOpen && (
        <ElementPickerManager
          hostname={currentHost}
          lastPicked={lastPickedRule}
          onUndoLast={async (id) => {
            await window.masoomAPI.deleteCosmeticRule(id);
            setLastPickedRule(null);
            setPickerModalOpen(false);
            void window.masoomAPI.reload(windowId);
          }}
          onClose={() => setPickerModalOpen(false)}
          onReloadTab={() => void window.masoomAPI.reload(windowId)}
        />
      )}

      {torOpen && mode === 'tor' && (
        <TorStatusPopover
          torState={torState}
          onNewIdentity={() => void window.masoomAPI.newTorIdentity()}
          onReconnect={() => void window.masoomAPI.connectTor()}
          onDisconnect={() => void window.masoomAPI.disconnectTor()}
          onOpenTorSettings={() => {
            setTorOpen(false);
            setOverlaySection('tor');
          }}
        />
      )}

      {/* External Protocol Confirmation Modal */}
      {protoPrompt && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3 style={{ marginTop: 0 }}>Open External Application?</h3>
            <p className="muted" style={{ wordBreak: 'break-all' }}>{protoPrompt.url}</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                className="btn-secondary"
                onClick={() => {
                  void window.masoomAPI.respondProtocol(protoPrompt.requestId, false);
                  setProtoPrompt(null);
                }}
              >
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  void window.masoomAPI.respondProtocol(protoPrompt.requestId, true);
                  setProtoPrompt(null);
                }}
              >
                Open External App
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Browsing Data Modal */}
      {clearDataOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3 style={{ marginTop: 0 }}>Clear Browsing Data</h3>
            <label className="muted" style={{ display: 'block', marginBottom: 10 }}>
              Time Range:
              <select
                value={clearOpts.range}
                onChange={(e) => setClearOpts({ ...clearOpts, range: e.target.value as HistoryClearRange })}
                style={{ width: '100%', padding: 6, marginTop: 4, borderRadius: 6, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="hour">Last Hour</option>
                <option value="24h">Last 24 Hours</option>
                <option value="7d">Last 7 Days</option>
                <option value="all">All Time</option>
              </select>
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
              <label style={{ display: 'flex', gap: 8 }}>
                <input type="checkbox" checked={clearOpts.history} onChange={(e) => setClearOpts({ ...clearOpts, history: e.target.checked })} />
                Browsing History
              </label>
              <label style={{ display: 'flex', gap: 8 }}>
                <input type="checkbox" checked={clearOpts.cookies} onChange={(e) => setClearOpts({ ...clearOpts, cookies: e.target.checked })} />
                Cookies
              </label>
              <label style={{ display: 'flex', gap: 8 }}>
                <input type="checkbox" checked={clearOpts.siteData} onChange={(e) => setClearOpts({ ...clearOpts, siteData: e.target.checked })} />
                Site Data (LocalStorage / IndexedDB)
              </label>
              <label style={{ display: 'flex', gap: 8 }}>
                <input type="checkbox" checked={clearOpts.cache} onChange={(e) => setClearOpts({ ...clearOpts, cache: e.target.checked })} />
                Cached Images &amp; Files
              </label>
              <label style={{ display: 'flex', gap: 8 }}>
                <input type="checkbox" checked={clearOpts.downloads} onChange={(e) => setClearOpts({ ...clearOpts, downloads: e.target.checked })} />
                Download History
              </label>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button className="btn-secondary" onClick={() => setClearDataOpen(false)}>Cancel</button>
              <button
                className="btn-danger"
                onClick={async () => {
                  await window.masoomAPI.clearBrowsingData(clearOpts);
                  setClearDataOpen(false);
                }}
              >
                Clear Data
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </ThemeProvider>
  );
};
