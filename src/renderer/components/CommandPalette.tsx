import React, { useEffect, useRef, useState } from 'react';
import type { TabInfo, ThemePreset, VibeSoundMode } from '@shared/types';

interface CommandPaletteProps {
  open: boolean;
  tabs: TabInfo[];
  vibeMode: VibeSoundMode;
  onClose: () => void;
  onSwitchTab: (tabId: string) => void;
  onNavigate: (url: string) => void;
  onToggleSplitView: () => void;
  onToggleSidebar: () => void;
  onSetThemePreset: (preset: ThemePreset) => void;
  onSetVibeMode: (mode: VibeSoundMode) => void;
}

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  tabs,
  vibeMode,
  onClose,
  onSwitchTab,
  onNavigate,
  onToggleSplitView,
  onToggleSidebar,
  onSetThemePreset,
  onSetVibeMode
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const actions: PaletteItem[] = [
    ...tabs.map((t) => ({
      id: `tab-${t.id}`,
      label: t.title || t.url,
      hint: `Switch Tab · ${t.spaceId}`,
      action: () => {
        onSwitchTab(t.id);
        onClose();
      }
    })),
    {
      id: 'act-split',
      label: 'Toggle Split View',
      hint: 'View 2 tabs side-by-side',
      action: () => {
        onToggleSplitView();
        onClose();
      }
    },
    {
      id: 'act-sidebar',
      label: 'Toggle Sidebar Collapse',
      hint: 'Maximize screen space',
      action: () => {
        onToggleSidebar();
        onClose();
      }
    },
    {
      id: 'act-theme-graphite',
      label: 'Theme: Matte Graphite',
      hint: 'Dark charcoal',
      action: () => {
        onSetThemePreset('matte-graphite');
        onClose();
      }
    },
    {
      id: 'act-theme-light',
      label: 'Theme: Crisp Light',
      hint: 'Off-white matte',
      action: () => {
        onSetThemePreset('crisp-light');
        onClose();
      }
    },
    {
      id: 'act-theme-espresso',
      label: 'Theme: Warm Espresso',
      hint: 'Warm dark',
      action: () => {
        onSetThemePreset('warm-espresso');
        onClose();
      }
    },
    {
      id: 'act-theme-nordic',
      label: 'Theme: Nordic Slate',
      hint: 'Cool slate',
      action: () => {
        onSetThemePreset('nordic-slate');
        onClose();
      }
    },
    {
      id: 'act-vibe-rain',
      label: `Vibe Mode: Rain ${vibeMode === 'rain' ? '(Active)' : ''}`,
      hint: 'Ambient focus sound',
      action: () => {
        onSetVibeMode(vibeMode === 'rain' ? 'off' : 'rain');
        onClose();
      }
    },
    {
      id: 'act-vibe-lofi',
      label: `Vibe Mode: Lo-Fi Hum ${vibeMode === 'lofi' ? '(Active)' : ''}`,
      hint: 'Ambient focus sound',
      action: () => {
        onSetVibeMode(vibeMode === 'lofi' ? 'off' : 'lofi');
        onClose();
      }
    },
    {
      id: 'act-settings',
      label: 'Open Settings',
      hint: 'masoom://settings',
      action: () => {
        onNavigate('masoom://settings');
        onClose();
      }
    }
  ];

  const q = query.trim().toLowerCase();
  const filtered = q
    ? actions.filter((a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q))
    : actions;

  if (q) {
    filtered.push({
      id: 'act-open-url',
      label: `Go to "${query.trim()}"`,
      hint: 'Open URL or Search',
      action: () => {
        onNavigate(query.trim());
        onClose();
      }
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 540,
          maxWidth: '92vw',
          padding: 0,
          overflow: 'hidden',
          background: 'var(--bg-chrome)',
          border: '1px solid var(--border)'
        }}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onClose();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSelectedIdx((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter' && filtered[selectedIdx]) {
              e.preventDefault();
              filtered[selectedIdx].action();
            }
          }}
          placeholder="Type a command, tab, or URL... (Ctrl/Cmd + K)"
          style={{
            width: '100%',
            padding: '14px 16px',
            border: 'none',
            borderBottom: '1px solid var(--border)',
            background: 'transparent',
            color: 'var(--text)',
            fontSize: 14,
            outline: 'none'
          }}
        />
        <div style={{ maxHeight: 320, overflowY: 'auto', padding: 6 }}>
          {filtered.map((item, idx) => (
            <button
              key={item.id}
              onClick={item.action}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '9px 12px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                background: idx === selectedIdx ? 'var(--bg-hover)' : 'transparent',
                color: 'var(--text)',
                textAlign: 'left',
                fontSize: 13
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
              <span className="muted" style={{ fontSize: 11.5, marginLeft: 12, flexShrink: 0 }}>{item.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
