import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { KeyboardEvent } from 'react';
import type { Invoice } from '../lib/types';

const statuses = ['draft', 'issued', 'paid'] as const;

type Props = {
  invoice: Invoice;
  onChange: (invoice: Invoice, status: Invoice['status']) => void;
};

export default function StatusMenu({ invoice, onChange }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const label = `Status of invoice ${invoice.invoiceNumber || invoice.id}`;
  useEffect(() => {
    if (!position) {
      return;
    }
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const dismiss = (event: PointerEvent) => {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !menu.current?.contains(event.target as Node)
      ) {
        setPosition(null);
      }
    };
    const close = () => setPosition(null);
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [position]);
  function open() {
    if (position) {
      setPosition(null);
      return;
    }
    const rect = trigger.current!.getBoundingClientRect();
    const menuHeight = 144;
    setPosition({
      top:
        rect.bottom + menuHeight + 4 <= window.innerHeight
          ? rect.bottom + 4
          : Math.max(4, rect.top - menuHeight - 4),
      left: Math.max(4, Math.min(rect.left, window.innerWidth - 164)),
    });
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
    );
    const index = buttons.findIndex((button) => button === document.activeElement);
    let next = index;
    if (event.key === 'ArrowDown') {
      next = (index + 1) % buttons.length;
    } else if (event.key === 'ArrowUp') {
      next = (index - 1 + buttons.length) % buttons.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = buttons.length - 1;
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setPosition(null);
      trigger.current?.focus();
      return;
    } else if (event.key === 'Tab') {
      setPosition(null);
      return;
    } else {
      return;
    }
    event.preventDefault();
    buttons[next]?.focus();
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`status-select ${invoice.status}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(position)}
        onClick={open}
      >
        {invoice.status.toUpperCase()}
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
      {position &&
        createPortal(
          <div
            ref={menu}
            className="status-menu"
            role="menu"
            aria-label={label}
            style={position}
            onKeyDown={navigate}
          >
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                role="menuitemradio"
                aria-checked={invoice.status === status}
                className={`status-option ${status}`}
                onClick={() => {
                  setPosition(null);
                  if (status !== invoice.status) {
                    onChange(invoice, status);
                  } else {
                    trigger.current?.focus();
                  }
                }}
              >
                <span className="status-dot" />
                {status.toUpperCase()}
                {invoice.status === status && (
                  <span className="status-check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
