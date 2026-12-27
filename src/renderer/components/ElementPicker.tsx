import React, { useEffect, useState } from 'react';
import type { CosmeticRuleRecord } from '@shared/types';

export const ElementPickerManager: React.FC<{
  hostname: string;
  lastPicked: CosmeticRuleRecord | null;
  onUndoLast: (id: number) => void;
  onClose: () => void;
  onReloadTab: () => void;
}> = ({ hostname, lastPicked, onUndoLast, onClose, onReloadTab }) => {
  const [rules, setRules] = useState<CosmeticRuleRecord[]>([]);

  useEffect(() => {
    void window.masoomAPI.getCosmeticRules(hostname || undefined).then(setRules);
  }, [hostname, lastPicked]);

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ width: 520 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Custom Cosmetic Rules {hostname ? `(${hostname})` : ''}</h3>
          <button className="tab-icon-btn" onClick={onClose}>×</button>
        </div>

        {lastPicked && (
          <div className="card" style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Hidden: <code>{lastPicked.selector}</code>
            </span>
            {lastPicked.id > 0 && (
              <button className="btn-secondary" onClick={() => onUndoLast(lastPicked.id)}>
                Undo
              </button>
            )}
          </div>
        )}

        <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {rules.length === 0 ? (
            <div className="muted">No custom cosmetic hiding rules for this site.</div>
          ) : (
            rules.map((r) => (
              <div key={r.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px' }}>
                <div style={{ overflow: 'hidden' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.hostname}</div>
                  <div className="muted" style={{ fontSize: 11.5 }}>{r.selector}</div>
                </div>
                <button
                  className="btn-danger"
                  onClick={async () => {
                    setRules(await window.masoomAPI.deleteCosmeticRule(r.id));
                    onReloadTab();
                  }}
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
