import React from 'react';
import type { ErrorPageInfo } from '@shared/types';

export const ErrorPage: React.FC<{
  error: ErrorPageInfo;
  canGoBack: boolean;
  onRetry: () => void;
  onGoBack: () => void;
  onOpenSettings: () => void;
  onProceedHttpOnce?: (url: string) => void;
}> = ({ error, canGoBack, onRetry, onGoBack, onOpenSettings, onProceedHttpOnce }) => {
  const titles: Record<ErrorPageInfo['errorType'], string> = {
    offline: 'No Internet Connection',
    dns: 'DNS Lookup Failed',
    invalid_url: 'Invalid Web Address',
    ssl: 'Untrusted Security Certificate',
    timeout: 'Connection Timed Out',
    tor: 'Tor Circuit Unavailable (Fail-Closed)',
    proxy: 'Proxy Connection Failed',
    crashed: 'Tab Crashed',
    http_warning: 'Insecure Site Warning (HTTPS Upgrade Failed)',
    unknown: 'Page Failed to Load'
  };

  return (
    <div style={{ maxWidth: 580, margin: '72px auto', padding: '0 24px' }}>
      <div className="card" style={error.errorType === 'http_warning' || error.errorType === 'ssl' ? { borderColor: 'var(--warn)' } : undefined}>
        <h2 style={{ marginTop: 0 }}>{titles[error.errorType]}</h2>
        <p>{error.description}</p>
        <p className="muted" style={{ wordBreak: 'break-all' }}>
          URL: {error.url} · Diagnostic Code: {error.errorCode}
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
          {error.errorType === 'http_warning' ? (
            <>
              <button className="btn-primary" onClick={onGoBack}>
                Go Back Safely
              </button>
              {onProceedHttpOnce && (
                <button className="btn-secondary" onClick={() => onProceedHttpOnce(error.url)}>
                  Proceed Once over HTTP
                </button>
              )}
            </>
          ) : (
            <button className="btn-primary" onClick={onRetry}>
              {error.errorType === 'crashed' ? 'Reload Tab' : 'Retry'}
            </button>
          )}
          {canGoBack && error.errorType !== 'http_warning' && (
            <button className="btn-secondary" onClick={onGoBack}>
              Go Back
            </button>
          )}
          {(error.errorType === 'tor' || error.errorType === 'proxy') && (
            <button className="btn-secondary" onClick={onOpenSettings}>
              Open Tor / Network Settings
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
