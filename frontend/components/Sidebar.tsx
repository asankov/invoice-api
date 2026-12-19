import { initials } from '../lib/format';
import type { Page, Settings } from '../lib/types';

export default function Sidebar({
  page,
  settings,
  invoiceCount,
}: {
  page: Page;
  settings: Settings | null;
  invoiceCount: number;
}) {
  return (
    <aside className="sidebar">
      <a className="brand" href="#invoices" aria-label="Ledger home">
        <span className="brand-mark">
          L<span />
        </span>
        ledger<span className="brand-period">.</span>
      </a>
      <div className="workspace">
        <span className="workspace-icon">
          {settings ? initials(settings.companyName.en) : 'LW'}
        </span>
        <div>
          <strong>{settings?.companyName.en || 'Your workspace'}</strong>
          <span>Business workspace</span>
        </div>
      </div>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Main navigation">
        {(['invoices', 'customers', 'settings'] as const).map((name) => (
          <a
            key={name}
            href={`#${name}`}
            className={page === name ? 'active' : ''}
            aria-current={page === name ? 'page' : undefined}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {name === 'invoices' ? (
                <path d="M7 3h10v18l-2.5-2-2.5 2-2.5-2L7 21V3Z M10 8h4m-4 4h4" />
              ) : name === 'customers' ? (
                <>
                  <circle cx="9" cy="8" r="3" />
                  <path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2" />
                </>
              ) : (
                <path d="M4 21V3h16v18M9 21v-5h6v5M8 7h1m6 0h1M8 11h1m6 0h1" />
              )}
            </svg>
            {name.charAt(0).toUpperCase() + name.slice(1)}
            {name === 'invoices' && <span id="nav-count">{invoiceCount}</span>}
          </a>
        ))}
      </nav>
      <form method="post" action="/logout">
        <button className="logout">Sign out</button>
      </form>
      <div className="sidebar-bottom">
        <span className="tiny-label">LESS ADMIN. MORE FOCUS.</span>
        <p>
          A little order.
          <br />A lot of clarity.
        </p>
        <a href="/docs" target="_blank" rel="noopener">
          API documentation{' '}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7" />
          </svg>
        </a>
      </div>
    </aside>
  );
}
