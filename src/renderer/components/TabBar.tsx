import React, { useState } from 'react';
import {
  Copy,
  Minus,
  Pin,
  Plus,
  Shield,
  Square,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import type { TabInfo, WindowMode } from '@shared/types';

interface TabBarProps {
  windowId: number;
  platform: NodeJS.Platform;
  mode: WindowMode;
  tabs: TabInfo[];
  activeTabId: string | null;
  onNewTab: () => void;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onPinTab: (tabId: string) => void;
  onMuteTab: (tabId: string) => void;
  onDuplicateTab: (tabId: string) => void;
  onReorderTab: (from: number, to: number) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  windowId,
  platform,
  mode,
  tabs,
  activeTabId,
  onNewTab,
  onSwitchTab,
  onCloseTab,
  onPinTab,
  onMuteTab,
  onDuplicateTab,
  onReorderTab
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverState, setHoverState] = useState<{ tab: TabInfo; left: number } | null>(null);

  return (
    <div className={`tab-strip drag-region ${platform === 'darwin' ? 'mac-inset' : ''}`}>
      <div className="tabs-scroll no-drag">
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIdx !== null && dragIdx !== idx) {
                  onReorderTab(dragIdx, idx);
                }
                setDragIdx(null);
              }}
              onMouseEnter={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setHoverState({ tab, left: Math.max(8, Math.min(rect.left, window.innerWidth - 260)) });
              }}
              onMouseLeave={() => setHoverState(null)}
              onClick={() => onSwitchTab(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                onDuplicateTab(tab.id);
              }}
              className={`tab-item ${isActive ? 'active' : ''} ${tab.pinned ? 'pinned' : ''} ${tab.suspended ? 'suspended' : ''}`}
            >
              {tab.favicon && !tab.loading && (
                <img src={tab.favicon} alt="" width={14} height={14} style={{ borderRadius: 2, flexShrink: 0 }} />
              )}
              {!tab.pinned && (
                <span className="tab-title">
                  {tab.loading ? 'Loading...' : tab.title || 'New Tab'}
                </span>
              )}
              {tab.audible && !tab.muted && !tab.pinned && (
                <span title="Playing audio" style={{ fontSize: 10, color: 'var(--accent)' }}>
                  ●
                </span>
              )}
              {tab.isDuplicate && !tab.pinned && (
                <span title="Duplicate tab detected" style={{ fontSize: 10, color: 'var(--warn)' }}>
                  2x
                </span>
              )}
              {!tab.pinned && (
                <button
                  className="tab-icon-btn"
                  title={tab.muted ? 'Unmute tab' : 'Mute tab'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMuteTab(tab.id);
                  }}
                >
                  {tab.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                </button>
              )}
              <button
                className="tab-icon-btn"
                title={tab.pinned ? 'Unpin tab' : 'Pin tab'}
                onClick={(e) => {
                  e.stopPropagation();
                  onPinTab(tab.id);
                }}
              >
                <Pin size={12} style={{ opacity: tab.pinned ? 1 : 0.45 }} />
              </button>
              {!tab.pinned && (
                <button
                  className="tab-icon-btn"
                  title="Close tab (Ctrl/Cmd+W)"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          );
        })}

        <button className="icon-btn no-drag" title="New Tab (Ctrl/Cmd+T)" onClick={onNewTab}>
          <Plus size={16} />
        </button>
      </div>

      {hoverState && (
        <div
          className="no-drag"
          style={{
            position: 'fixed',
            top: 40,
            left: hoverState.left,
            width: 248,
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: 10,
            boxShadow: '0 12px 28px rgba(0,0,0,0.4)',
            zIndex: 900,
            pointerEvents: 'none'
          }}
        >
          <div style={{ fontWeight: 600, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {hoverState.tab.title || 'New Tab'}
          </div>
          <div className="muted" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
            {hoverState.tab.url}
          </div>
          {hoverState.tab.suspended && (
            <div style={{ fontSize: 11, color: 'var(--warn)', marginTop: 4 }}>Suspended to save RAM — click to wake</div>
          )}
          {hoverState.tab.thumbnailDataUrl && (
            <img
              src={hoverState.tab.thumbnailDataUrl}
              alt="Tab preview"
              style={{ width: '100%', borderRadius: 6, marginTop: 8, border: '1px solid var(--border)' }}
            />
          )}
        </div>
      )}

      {mode !== 'normal' && (
        <div className="mode-pill no-drag" title={mode === 'tor' ? 'Private Window with Tor Routing' : 'Private Window (In-Memory)'}>
          <Shield size={12} />
          {mode === 'tor' ? 'TOR PRIVATE' : 'PRIVATE'}
        </div>
      )}

      {platform !== 'darwin' && (
        <div className="win-controls no-drag">
          <button className="win-btn" title="Duplicate active tab" onClick={() => activeTabId && onDuplicateTab(activeTabId)}>
            <Copy size={13} />
          </button>
          <button className="win-btn" title="Minimize" onClick={() => void window.masoomAPI.minimizeWindow(windowId)}>
            <Minus size={14} />
          </button>
          <button className="win-btn" title="Maximize / Restore" onClick={() => void window.masoomAPI.maximizeWindow(windowId)}>
            <Square size={12} />
          </button>
          <button className="win-btn close" title="Close Window" onClick={() => void window.masoomAPI.closeWindow(windowId)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
