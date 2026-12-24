"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Action } from './paletteActions';

/** Keyboard launcher on ⌘K / Ctrl+K. A native <dialog> gives the focus trap and Escape for free. */
export default function CommandPalette() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [actions, setActions] = useState<Action[] | null>(null);
  const [failed, setFailed] = useState(false);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = actions ?? [];
    return q ? all.filter((a) => `${a.label} ${a.hint}`.toLowerCase().includes(q)) : all;
  }, [query, actions]);

  useEffect(() => {
    const show = () => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;
      setQuery('');
      setActive(0);
      dialog.showModal();
      setFailed(false);
      import('./paletteActions').then((m) => setActions(m.ACTIONS), () => setFailed(true));
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); show(); }
    };
    window.addEventListener('keydown', onKey);
    // Buttons anywhere on the page open it with this event
    window.addEventListener('hx:palette', show);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('hx:palette', show);
    };
  }, []);

  const run = (action?: Action) => {
    if (!action) return;
    dialogRef.current?.close();
    action.run();
  };

  return (
    <dialog
      className="hx-palette"
      ref={dialogRef}
      aria-label="Command palette"
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
    >
      <input
        type="text"
        value={query}
        placeholder="Type a command or search…"
        aria-label="Search commands"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.max(0, Math.min(i + 1, results.length - 1))); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); run(results[active]); }
        }}
      />
      <ul role="listbox" aria-label="Commands" data-lenis-prevent>
        {results.map((action, i) => (
          <li key={action.label} role="option" aria-selected={i === active}>
            <button type="button" tabIndex={-1} onClick={() => run(action)} onPointerEnter={() => setActive(i)}>
              <span>{action.label}</span>
              <small>{action.hint}</small>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="hx-palette-empty">{actions ? `Nothing matches “${query}”.` : failed ? 'The menu did not load. Check your connection and open it again.' : 'Loading…'}</li>}
      </ul>
      <p className="hx-cap">↑ ↓ to move · Enter to run · Esc to close</p>
    </dialog>
  );
}

/** Opens the palette from any button. */
export const openPalette = () => window.dispatchEvent(new Event('hx:palette'));
