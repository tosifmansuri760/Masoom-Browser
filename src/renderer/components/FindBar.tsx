import React, { useEffect, useState } from 'react';
import type { FindInPageResult } from '@shared/types';

interface FindBarProps {
  windowId: number;
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({ windowId, onClose }) => {
  const [text, setText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [result, setResult] = useState<FindInPageResult>({ activeMatchOrdinal: 0, matches: 0, finalUpdate: true });

  useEffect(() => {
    const unsub = window.masoomAPI.onFoundInPage(setResult);
    return () => {
      unsub();
    };
  }, []);

  const triggerFind = (query: string, forward: boolean, _findNext: boolean, caseSensitive = matchCase) => {
    if (!query) {
      setResult({ activeMatchOrdinal: 0, matches: 0, finalUpdate: true });
      void window.masoomAPI.stopFindInPage(windowId);
      return;
    }
    void window.masoomAPI.findInPage(windowId, query, forward, caseSensitive, true);
  };

  const handleClose = () => {
    void window.masoomAPI.stopFindInPage(windowId);
    onClose();
  };

  return (
    <div className="find-bar">
      <input
        autoFocus
        value={text}
        placeholder="Find in page..."
        onChange={(e) => {
          const val = e.target.value;
          setText(val);
          triggerFind(val, true, false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && text) {
            e.preventDefault();
            triggerFind(text, !e.shiftKey, true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            handleClose();
          }
        }}
      />
      <span className="muted" style={{ minWidth: 56, textAlign: 'center', fontSize: 12 }}>
        {text ? `${result.activeMatchOrdinal} / ${result.matches}` : '0 / 0'}
      </span>
      <button
        className="btn-secondary"
        title="Previous match (Shift+Enter)"
        onClick={() => text && triggerFind(text, false, true)}
      >
        Prev
      </button>
      <button
        className="btn-secondary"
        title="Next match (Enter)"
        onClick={() => text && triggerFind(text, true, true)}
      >
        Next
      </button>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={matchCase}
          onChange={(e) => {
            setMatchCase(e.target.checked);
            if (text) triggerFind(text, true, false, e.target.checked);
          }}
        />
        Match Case
      </label>
      <button className="btn-secondary" onClick={handleClose}>
        Close
      </button>
    </div>
  );
};
