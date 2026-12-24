import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n/index.ts';

interface MenuProps {
  label: ComponentChildren;
  /** Name for screen readers, when the label is not enough. */
  name?: string;
  class?: string;
  children: (close: () => void) => ComponentChildren;
}

/** A button that opens a panel beside it. Escape and a click elsewhere close it. */
export function Menu({ label, name, class: cls, children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  useLayoutEffect(() => {
    const b = button.current;
    const p = panel.current;
    if (!open || !b || !p) return;
    const put = () => {
      const r = b.getBoundingClientRect();
      const below = innerHeight - r.bottom - 16;
      const above = r.top - 16;
      const up = p.scrollHeight > below && above > below;
      p.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
      p.style.left = `${Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.left + r.width / 2 - p.offsetWidth / 2))}px`;
      p.style.top = up ? 'auto' : `${r.bottom + 8}px`;
      p.style.bottom = up ? `${innerHeight - r.top + 8}px` : 'auto';
    };
    // Over everything else, whatever it is inside of.
    p.showPopover();
    put();
    p.querySelector<HTMLElement>('button, input, select, a')?.focus({ preventScroll: true });
    const watch = new ResizeObserver(put);
    watch.observe(p);
    const away = (e: Event) => {
      if (!p.contains(e.target as Node) && !b.contains(e.target as Node)) setOpen(false);
    };
    addEventListener('pointerdown', away, true);
    addEventListener('resize', put);
    return () => {
      watch.disconnect();
      removeEventListener('pointerdown', away, true);
      removeEventListener('resize', put);
    };
  }, [open]);
  return (
    <>
      <button ref={button} type="button" class={cls} aria-expanded={open} aria-label={name} onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <div
          ref={panel}
          class="panel"
          popover="manual"
          role="group"
          aria-label={name ?? (typeof label === 'string' ? label : undefined)}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            close();
          }}
        >
          {children(close)}
        </div>
      )}
    </>
  );
}

/** Colours to choose from, and any other. */
export function Palette({ colors, value, onPick }: { colors: readonly string[]; value: string | null; onPick: (c: string) => void }) {
  return (
    <span class="palette" role="group" aria-label={t('color')}>
      {colors.map((c) => (
        <button type="button" key={c} class="dot" aria-label={`${t('color')} ${c}`} aria-pressed={value === c} onClick={() => onPick(c)}>
          <i style={{ background: c }} />
        </button>
      ))}
      <label class={`dot any${value && !colors.includes(value) ? ' on' : ''}`} title={t('otherColor')}>
        <input type="color" aria-label={t('otherColor')} value={value ?? '#888888'} onInput={(e) => onPick(e.currentTarget.value)} />
        <i style={value && !colors.includes(value) ? { background: value } : {}} />
      </label>
    </span>
  );
}

/** A modal window. The browser keeps the focus inside and gives it back on closing. */
export function Dialog({ label, class: cls, onClose, onKeyDown, children, outer }: {
  label: string; class?: string; onClose: () => void; onKeyDown?: (e: KeyboardEvent) => void; children: ComponentChildren; outer?: RefObject<HTMLDialogElement | null>;
}) {
  const own = useRef<HTMLDialogElement>(null);
  const ref = outer ?? own;
  useLayoutEffect(() => {
    const d = ref.current;
    const back = document.activeElement as HTMLElement | null;
    d?.showModal();
    return () => {
      d?.close();
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={ref} class={cls} aria-label={label} onKeyDown={onKeyDown} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {children}
    </dialog>
  );
}
