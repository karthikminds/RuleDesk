'use client';

/**
 * Shown when even the header and footer can't be made. It replaces the whole
 * page, so it brings its own html, body and colours and uses nothing else.
 */
export default function GlobalError() {
  return (
    <html lang="en">
      <head>
        <title>RuleDesk.in</title>
      </head>
      <body style={{ margin: 0, background: '#f8fafc', color: '#0f172a', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 520, margin: '0 auto', padding: '96px 20px', textAlign: 'center' }}>
          <p style={{ fontWeight: 700, fontSize: 20, margin: 0 }}>RuleDesk.in</p>
          <h1 style={{ fontSize: 26, margin: '20px 0 0' }}>RuleDesk did not open</h1>
          <p style={{ margin: '12px 0 0', lineHeight: 1.6 }}>
            Something went wrong on our side. Your tests and scores are safe. Please try again in a minute.
          </p>
          <button type="button" onClick={() => window.location.reload()}
            style={{ marginTop: 28, padding: '12px 24px', border: 0, borderRadius: 10, background: '#1d4ed8', color: '#fff', fontSize: 16, fontWeight: 600, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
