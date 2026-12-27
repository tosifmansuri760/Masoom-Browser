import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Download,
  Globe,
  Home,
  Lock,
  Printer,
  Puzzle,
  RotateCw,
  Settings,
  Shield,
  ShieldAlert,
  Star,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { BookmarkItem, OmniboxSuggestion, TabInfo, TorState, WindowMode } from '@shared/types';
import { getSecurityState } from '@shared/utils/urlResolver';

interface ToolbarProps {
  windowId: number;
  mode: WindowMode;
  activeTab: TabInfo | null;
  bookmarks: BookmarkItem[];
  torState: TorState;
  showHomeButton: boolean;
  activeDownloadCount: number;
  omniboxRef: React.RefObject<HTMLInputElement>;
  onNavigate: (input: string) => void;
  onSwitchTab: (tabId: string) => void;
  onToggleBookmark: () => void;
  onOpenOverlay: (section: string) => void;
  onToggleShieldPopover: () => void;
  onToggleTorPopover: () => void;
  onToggleDownloadsPopover: () => void;
  onSavePdf: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  windowId,
  mode,
  activeTab,
  bookmarks,
  torState,
  showHomeButton,
  activeDownloadCount,
  omniboxRef,
  onNavigate,
  onSwitchTab,
  onToggleBookmark,
  onOpenOverlay,
  onToggleShieldPopover,
  onToggleTorPopover,
  onToggleDownloadsPopover,
  onSavePdf
}) => {
  const [inputValue, setInputValue] = useState('');
  const [suggestions, setSuggestions] = useState<OmniboxSuggestion[]>([]);
  const [focused, setFocused] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeUrl = activeTab?.url || '';
  useEffect(() => {
    if (!focused) {
      setInputValue(activeUrl.startsWith('masoom://newtab') ? '' : activeUrl);
    }
  }, [activeUrl, focused]);

  const handleInputChange = async (val: string) => {
    setInputValue(val);
    if (!val.trim()) {
      setSuggestions([]);
      return;
    }
    const list = await window.masoomAPI.suggest(windowId, val);
    setSuggestions([
      ...list,
      { title: `Search for "${val.trim()}"`, url: val.trim(), kind: 'search' }
    ]);
  };

  const handleCopyUrl = async () => {
    if (!activeTab?.url) return;
    try {
      await navigator.clipboard.writeText(activeTab.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const isBookmarked = Boolean(activeTab && bookmarks.some((b) => b.url === activeTab.url));
  const secState = getSecurityState(activeUrl);

  const torDotColor =
    torState.status === 'connected'
      ? '#22c55e'
      : torState.status === 'connecting' || torState.status === 'reconnecting'
        ? '#f59e0b'
        : torState.status === 'error'
          ? '#ef4444'
          : '#64748b';

  return (
    <div className="nav-bar">
      <button
        className="icon-btn"
        title="Back"
        disabled={!activeTab?.canGoBack}
        onClick={() => void window.masoomAPI.goBack(windowId)}
      >
        <ArrowLeft size={16} />
      </button>
      <button
        className="icon-btn"
        title="Forward"
        disabled={!activeTab?.canGoForward}
        onClick={() => void window.masoomAPI.goForward(windowId)}
      >
        <ArrowRight size={16} />
      </button>
      <button
        className="icon-btn"
        title={activeTab?.loading ? 'Stop loading' : 'Reload (Ctrl/Cmd+R)'}
        onClick={() => void window.masoomAPI.reload(windowId)}
      >
        {activeTab?.loading ? <X size={16} /> : <RotateCw size={15} />}
      </button>
      {showHomeButton && (
        <button className="icon-btn" title="Home (masoom://newtab)" onClick={() => onNavigate('masoom://newtab')}>
          <Home size={16} />
        </button>
      )}

      <div className="omnibox-wrap">
        <form
          className="omnibox-form"
          onSubmit={(e) => {
            e.preventDefault();
            setSuggestions([]);
            omniboxRef.current?.blur();
            onNavigate(inputValue);
          }}
        >
          {secState === 'secure' ? (
            <span title="Secure HTTPS connection" style={{ color: '#22c55e', display: 'inline-flex' }}>
              <Lock size={14} />
            </span>
          ) : secState === 'insecure' ? (
            <span title="Insecure HTTP connection" style={{ color: '#f59e0b', display: 'inline-flex' }}>
              <ShieldAlert size={14} />
            </span>
          ) : (
            <span title="Masoom Internal Page" style={{ color: 'var(--accent)', display: 'inline-flex' }}>
              <Globe size={14} />
            </span>
          )}

          <input
            ref={omniboxRef}
            className="omnibox-input"
            value={inputValue}
            placeholder={
              mode === 'tor'
                ? 'Search or enter address (routed via Tor)...'
                : 'Search or enter web address...'
            }
            onFocus={(e) => {
              setFocused(true);
              e.target.select();
            }}
            onBlur={() => {
              setFocused(false);
              setTimeout(() => setSuggestions([]), 150);
            }}
            onChange={(e) => void handleInputChange(e.target.value)}
          />

          {activeTab && !activeTab.url.startsWith('masoom://') && (
            <button
              type="button"
              className="tab-icon-btn"
              title="Copy URL"
              onClick={() => void handleCopyUrl()}
              style={{ color: copied ? 'var(--success)' : undefined }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          )}

          {activeTab && !activeTab.url.startsWith('masoom://') && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <button
                type="button"
                className="tab-icon-btn"
                title="Zoom out (Ctrl/Cmd + -)"
                onClick={() => void window.masoomAPI.zoom(windowId, -0.1)}
              >
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                className="tab-icon-btn"
                title="Reset zoom (Ctrl/Cmd + 0)"
                onClick={() => void window.masoomAPI.zoom(windowId, 0)}
                style={{ fontSize: 11 }}
              >
                {Math.round(activeTab.zoomFactor * 100)}%
              </button>
              <button
                type="button"
                className="tab-icon-btn"
                title="Zoom in (Ctrl/Cmd + +)"
                onClick={() => void window.masoomAPI.zoom(windowId, 0.1)}
              >
                <ZoomIn size={13} />
              </button>
            </div>
          )}

          {activeTab && activeTab.url.startsWith('http') && (
            <button
              type="button"
              className="tab-icon-btn"
              title="Reader Mode"
              onClick={() => void window.masoomAPI.toggleReaderMode(windowId)}
              style={{ color: activeTab.readerMode ? 'var(--accent)' : undefined }}
            >
              <BookOpen size={15} />
            </button>
          )}

          <button
            type="button"
            className="tab-icon-btn"
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page (Ctrl/Cmd+D)'}
            onClick={onToggleBookmark}
            style={{ color: isBookmarked ? '#facc15' : undefined }}
          >
            <Star size={15} fill={isBookmarked ? '#facc15' : 'none'} />
          </button>
        </form>

        {suggestions.length > 0 && (
          <div className="suggestions-dropdown">
            {suggestions.map((s) => (
              <div
                key={`${s.kind}-${s.tabId || s.url}`}
                className="suggestion-row"
                onMouseDown={() => {
                  setSuggestions([]);
                  if (s.kind === 'tab' && s.tabId) {
                    onSwitchTab(s.tabId);
                  } else {
                    onNavigate(s.url);
                  }
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {s.title}
                </span>
                <span className="muted" style={{ fontSize: 11 }}>
                  {s.kind === 'tab' ? 'Switch to tab' : s.kind}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {mode === 'tor' && (
        <button className="pill-btn" title={torState.message} onClick={onToggleTorPopover}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: torDotColor,
              display: 'inline-block'
            }}
          />
          {torState.status === 'connected'
            ? 'Tor Connected'
            : torState.status === 'connecting'
              ? `Tor ${torState.bootstrapProgress}%`
              : torState.status === 'error'
                ? 'Tor Error'
                : 'Tor Off'}
        </button>
      )}

      <button className="pill-btn" title="Masoom Ad & Tracker Shield" onClick={onToggleShieldPopover}>
        <Shield size={14} color="var(--accent)" />
        <span>{activeTab?.blockedCount ?? 0}</span>
      </button>

      <button
        className="pill-btn"
        title="Downloads (Ctrl/Cmd+J)"
        onClick={onToggleDownloadsPopover}
      >
        <Download size={14} />
        {activeDownloadCount > 0 && <span>{activeDownloadCount}</span>}
      </button>

      <button
        className="icon-btn"
        title="Save Page as PDF"
        onClick={onSavePdf}
      >
        <Printer size={16} />
      </button>

      <button className="icon-btn" title="Extensions" onClick={() => onOpenOverlay('extensions')}>
        <Puzzle size={16} />
      </button>

      <button
        className="pill-btn"
        title="Open New Private Window"
        onClick={() => void window.masoomAPI.newWindow('private')}
      >
        + Private
      </button>

      <button
        className="pill-btn"
        title="Open New Private Window with Tor"
        onClick={() => void window.masoomAPI.newWindow('tor')}
      >
        <Globe size={13} /> Tor
      </button>

      <button className="icon-btn" title="Masoom Settings" onClick={() => onOpenOverlay('general')}>
        <Settings size={16} />
      </button>
    </div>
  );
};
