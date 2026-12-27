import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Headphones,
  Lock,
  Minus,
  Moon,
  Plus,
  RotateCw,
  Settings,
  Shield,
  Square,
  Sun,
  Unlock,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import type {
  OmniboxSuggestion,
  PrivateVpnState,
  SpaceId,
  SplitViewState,
  TabInfo,
  VibeSoundMode,
  WindowMode
} from '@shared/types';
import { getSecurityState } from '@shared/utils/urlResolver';
import { MasoomLogo } from './MasoomLogo';

interface SidebarProps {
  windowId: number;
  mode: WindowMode;
  platform: NodeJS.Platform;
  collapsed: boolean;
  tabs: TabInfo[];
  activeTab: TabInfo | null;
  activeSpace: SpaceId;
  splitView: SplitViewState;
  splitEnabledFlag: boolean;
  vibeEnabledFlag: boolean;
  vibeMode: VibeSoundMode;
  blockedCount: number;
  isDarkTheme: boolean;
  omniboxRef: React.RefObject<HTMLInputElement>;
  onSelectSpace: (space: SpaceId) => void;
  onNewTab: () => void;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onMuteTab: (tabId: string) => void;
  onNavigate: (input: string) => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onToggleShield: () => void;
  onToggleSplitView: () => void;
  onCycleVibeMode: () => void;
  onToggleCollapse: () => void;
  onNewPrivateWindow: () => void;
  vpnState?: PrivateVpnState;
  onToggleVpn?: () => void;
}

const SPACES: { id: SpaceId; label: string }[] = [
  { id: 'personal', label: 'Personal' },
  { id: 'work', label: 'Work' },
  { id: 'fun', label: 'Fun' }
];

export const Sidebar: React.FC<SidebarProps> = ({
  windowId,
  mode,
  platform,
  collapsed,
  tabs,
  activeTab,
  activeSpace,
  splitView,
  splitEnabledFlag,
  vibeEnabledFlag,
  vibeMode,
  blockedCount,
  isDarkTheme,
  omniboxRef,
  onSelectSpace,
  onNewTab,
  onSwitchTab,
  onCloseTab,
  onMuteTab,
  onNavigate,
  onOpenSettings,
  onToggleTheme,
  onToggleShield,
  onToggleSplitView,
  onCycleVibeMode,
  onToggleCollapse,
  onNewPrivateWindow,
  vpnState,
  onToggleVpn
}) => {
  const [address, setAddress] = useState(activeTab?.url || 'masoom://newtab');
  const [suggestions, setSuggestions] = useState<OmniboxSuggestion[]>([]);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setAddress(activeTab?.url || 'masoom://newtab');
    }
  }, [activeTab?.url, focused]);

  const secState = getSecurityState(activeTab?.url || '');
  const visibleTabs = tabs.filter((t) => (t.spaceId || 'personal') === activeSpace);

  if (collapsed) {
    return (
      <aside className="sidebar collapsed" data-testid="sidebar">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingTop: 8 }}>
          <MasoomLogo size={26} />
          <button className="icon-btn" title="Expand Sidebar" onClick={onToggleCollapse}>
            <ChevronRight size={16} />
          </button>
          <button className="icon-btn" title="New Tab (Ctrl/Cmd+T)" onClick={onNewTab}>
            <Plus size={16} />
          </button>
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, overflowY: 'auto', padding: '8px 0' }}>
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              className={`icon-btn ${t.id === activeTab?.id ? 'active-pill' : ''}`}
              title={t.title || t.url}
              onClick={() => onSwitchTab(t.id)}
              style={{ width: 34, height: 34, fontSize: 12, fontWeight: 600 }}
            >
              {t.favicon ? (
                <img src={t.favicon} alt="" style={{ width: 15, height: 15, borderRadius: 3 }} />
              ) : (
                (t.title || 'N').slice(0, 1).toUpperCase()
              )}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, paddingBottom: 10 }}>
          {splitEnabledFlag && (
            <button
              className={`icon-btn ${splitView.enabled ? 'active-pill' : ''}`}
              title="Toggle Split View"
              onClick={onToggleSplitView}
            >
              <Columns2 size={15} />
            </button>
          )}
          <button className="icon-btn" title="Settings" onClick={onOpenSettings}>
            <Settings size={15} />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="sidebar" data-testid="sidebar">
      {/* Top: Window Controls + Masoom Logo & Title */}
      <div className="sidebar-header drag-region">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <MasoomLogo size={24} />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap' }}>
            Masoom browser
          </span>
          {mode === 'private' && (
            <span className="private-pill">Private</span>
          )}
        </div>
        {platform !== 'darwin' && (
          <div className="no-drag" style={{ display: 'flex', gap: 2 }}>
            <button className="icon-btn" title="Minimize" onClick={() => void window.masoomAPI.minimizeWindow(windowId)}>
              <Minus size={13} />
            </button>
            <button className="icon-btn" title="Maximize" onClick={() => void window.masoomAPI.maximizeWindow(windowId)}>
              <Square size={11} />
            </button>
            <button className="icon-btn" title="Close" onClick={() => void window.masoomAPI.closeWindow(windowId)}>
              <X size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Navigation + Compact Omnibox */}
      <div className="sidebar-nav">
        <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
          <button
            className="icon-btn"
            title="Back"
            disabled={!activeTab?.canGoBack}
            onClick={() => void window.masoomAPI.goBack(windowId)}
          >
            <ChevronLeft size={15} />
          </button>
          <button
            className="icon-btn"
            title="Forward"
            disabled={!activeTab?.canGoForward}
            onClick={() => void window.masoomAPI.goForward(windowId)}
          >
            <ChevronRight size={15} />
          </button>
          <button
            className="icon-btn"
            title={activeTab?.loading ? 'Stop' : 'Reload'}
            onClick={() =>
              activeTab?.loading ? void window.masoomAPI.stop(windowId) : void window.masoomAPI.reload(windowId)
            }
          >
            {activeTab?.loading ? <X size={14} /> : <RotateCw size={14} />}
          </button>
          <div style={{ flex: 1 }} />
          {mode === 'private' && vpnState && (
            <button
              className="icon-btn"
              data-testid="sidebar-vpn-btn"
              title={
                vpnState.profiles.length === 0
                  ? 'Configure Private VPN'
                  : vpnState.enabled
                    ? `Private VPN: ${vpnState.status} (Click to disconnect)`
                    : 'Private VPN: Off (Click to connect)'
              }
              onClick={() => {
                if (vpnState.profiles.length === 0) {
                  onNavigate('masoom://private-newtab');
                } else {
                  onToggleVpn?.();
                }
              }}
              style={{
                fontSize: 10,
                fontWeight: 600,
                padding: '0 7px',
                width: 'auto',
                borderRadius: 6,
                border: '1px solid var(--border)',
                color:
                  vpnState.status === 'connected'
                    ? '#22c55e'
                    : vpnState.status === 'error'
                      ? '#ef4444'
                      : vpnState.status === 'connecting'
                        ? '#f59e0b'
                        : 'var(--text-muted)'
              }}
            >
              {vpnState.status === 'connected'
                ? 'VPN: ON'
                : vpnState.status === 'connecting'
                  ? 'VPN: ...'
                  : vpnState.status === 'error'
                    ? 'VPN: ERR'
                    : 'VPN: OFF'}
            </button>
          )}
          <button
            className="icon-btn"
            title="Open New Private Window (Ctrl/Cmd+Shift+N)"
            onClick={onNewPrivateWindow}
            style={{ fontSize: 11, padding: '0 6px', width: 'auto' }}
          >
            Private
          </button>
        </div>

        <form
          style={{ position: 'relative' }}
          onSubmit={(e) => {
            e.preventDefault();
            setSuggestions([]);
            onNavigate(address);
          }}
        >
          <div className="sidebar-omnibox">
            <span style={{ color: secState === 'secure' ? '#22c55e' : 'var(--text-muted)', display: 'flex', flexShrink: 0 }}>
              {secState === 'insecure' ? <Unlock size={12} /> : <Lock size={12} />}
            </span>
            <input
              ref={omniboxRef}
              className="omnibox-input"
              value={address}
              onFocus={() => {
                setFocused(true);
                setTimeout(() => omniboxRef.current?.select(), 0);
              }}
              onBlur={() => {
                setFocused(false);
                setTimeout(() => setSuggestions([]), 140);
              }}
              onChange={(e) => {
                const v = e.target.value;
                setAddress(v);
                void window.masoomAPI.suggest(windowId, v).then(setSuggestions);
              }}
              placeholder="Search or enter URL..."
            />
          </div>
          {suggestions.length > 0 && (
            <div className="omnibox-dropdown">
              {suggestions.map((s, idx) => (
                <button
                  key={`${s.url}-${idx}`}
                  type="button"
                  className="omnibox-suggestion"
                  onMouseDown={() => {
                    setSuggestions([]);
                    onNavigate(s.url);
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.title || s.url}
                  </span>
                  <span className="muted" style={{ fontSize: 10.5 }}>{s.kind}</span>
                </button>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* Spaces Switcher */}
      <div className="spaces-row">
        {SPACES.map((sp) => (
          <button
            key={sp.id}
            className={`space-pill ${activeSpace === sp.id ? 'active' : ''}`}
            onClick={() => onSelectSpace(sp.id)}
          >
            {sp.label}
          </button>
        ))}
      </div>

      {/* Vertical Tabs */}
      <div className="sidebar-tabs">
        {visibleTabs.map((tab) => {
          const isActive = tab.id === activeTab?.id;
          const isSecondary = splitView.enabled && splitView.secondaryTabId === tab.id;
          return (
            <div
              key={tab.id}
              className={`vtab-item ${isActive ? 'active' : ''} ${tab.suspended ? 'suspended' : ''}`}
              onClick={() => onSwitchTab(tab.id)}
            >
              <span style={{ width: 15, height: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {tab.favicon ? (
                  <img src={tab.favicon} alt="" style={{ width: 14, height: 14, borderRadius: 3 }} />
                ) : (
                  <span className="muted" style={{ fontSize: 11 }}>●</span>
                )}
              </span>
              <span className="vtab-title">
                {tab.pinned ? '📌 ' : ''}
                {tab.loading ? 'Loading...' : tab.title || 'New Tab'}
              </span>
              {isSecondary && <span className="muted" style={{ fontSize: 10 }}>2nd</span>}
              {(tab.audible || tab.muted) && (
                <button
                  className="tab-icon-btn"
                  title={tab.muted ? 'Unmute' : 'Mute'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMuteTab(tab.id);
                  }}
                >
                  {tab.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                </button>
              )}
              <button
                className="tab-icon-btn vtab-close"
                title="Close Tab"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}

        <button className="vtab-new-btn" title="New Tab (Ctrl/Cmd+T)" onClick={onNewTab}>
          <Plus size={14} />
          <span>New Tab</span>
        </button>
      </div>

      {/* Bottom Bar */}
      <div className="sidebar-footer">
        <button className="icon-btn" title="Settings" onClick={onOpenSettings}>
          <Settings size={15} />
        </button>
        <button
          className="icon-btn"
          data-testid="theme-toggle-btn"
          title={isDarkTheme ? 'Switch to White (Light) Theme' : 'Switch to Black (Dark) Theme'}
          onClick={onToggleTheme}
        >
          {isDarkTheme ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button className="icon-btn" title="Masoom Shield (Ad Blocker)" onClick={onToggleShield} style={{ width: 'auto', padding: '0 6px', gap: 4 }}>
          <Shield size={14} />
          {blockedCount > 0 && <span style={{ fontSize: 11 }}>{blockedCount}</span>}
        </button>
        {splitEnabledFlag && (
          <button
            className={`icon-btn ${splitView.enabled ? 'active-pill' : ''}`}
            title="Toggle Split View"
            onClick={onToggleSplitView}
          >
            <Columns2 size={15} />
          </button>
        )}
        {vibeEnabledFlag && (
          <button
            className={`icon-btn ${vibeMode !== 'off' ? 'active-pill' : ''}`}
            title={`Vibe Mode: ${vibeMode}`}
            onClick={onCycleVibeMode}
          >
            <Headphones size={15} />
          </button>
        )}
        <div style={{ flex: 1 }} />
        <button className="icon-btn" title="Collapse Sidebar" onClick={onToggleCollapse}>
          <ChevronLeft size={15} />
        </button>
      </div>
    </aside>
  );
};
