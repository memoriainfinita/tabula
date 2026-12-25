// The board as a list: to find a piece, and to follow the threads without seeing them.
import { signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t, type Key } from '../i18n/index.ts';
import { matches, wordsOf } from '../model/ops.ts';
import { board, select, selectedIds, selectThread } from '../store/app.ts';
import { stage } from './actions.ts';
import { nameOf, threadsOf } from './Pieces.tsx';

export const outlineOpen = signal(false);

export function KeyList() {
  const rows: [string, Key][] = [
    ['Tab', 'kTab'], [t('keyEnter'), 'kEnter'], [t('keyArrows'), 'kArrows'], [`Alt + ${t('keyArrows')}`, 'kAlt'], ['[  ]', 'kTurn'], ['M', 'kMenu'], ['D', 'kDraw'],
    [t('keyDelete'), 'kDelete'], ['Ctrl + Z / Y', 'kUndo'], ['Ctrl + A', 'kAll'], ['Ctrl + D', 'kDuplicate'], ['Esc', 'kEscape'],
  ];
  return (
    <>
      <dl class="keys">{rows.map(([k, what]) => <div key={what}><dt><kbd>{k}</kbd></dt><dd>{t(what)}</dd></div>)}</dl>
      <p>{t('kShift')}</p>
    </>
  );
}

export function Outline() {
  const query = useSignal('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    field.current?.focus();
    return () => { if (back?.isConnected && !back.closest('.view')) back.focus(); };
  }, []);
  const all = board.value?.pieces ?? [];
  // A thread's label finds the two pieces it joins.
  const found = all.filter((p) => !query.value.trim() || matches(`${nameOf(p)} ${wordsOf(p)} ${threadsOf(p.id).map((x) => x.thread.label).join(' ')}`, query.value));
  const go = (id: string) => {
    select([id]);
    stage.current?.reveal(id, true);
    document.querySelector<HTMLElement>(`[data-piece="${id}"]`)?.focus({ preventScroll: true });
    if (innerWidth <= 720) outlineOpen.value = false;
  };
  return (
    <aside class="outline" aria-label={t('contents')} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); outlineOpen.value = false; } }}>
      <div class="search">
        <input ref={field} type="search" value={query.value} placeholder={t('find')} aria-label={t('find')} onInput={(e) => { query.value = e.currentTarget.value; }} />
        <button type="button" aria-label={t('close')} onClick={() => { outlineOpen.value = false; }}>×</button>
      </div>
      <p class="total" role="status">{!all.length ? t('noPieces') : found.length ? t('pieces', { n: found.length }) : t('noMatch')}</p>
      <ul>
        {found.map((p) => {
          const threads = threadsOf(p.id);
          return (
            <li key={p.id}>
              <button type="button" aria-current={selectedIds.value.has(p.id)} onClick={() => go(p.id)}>{nameOf(p)}</button>
              {threads.length > 0 && (
                <ul aria-label={t('joinedTo')}>
                  {threads.map(({ thread, other }) => (
                    <li key={thread.id}>
                      <button
                        type="button"
                        aria-label={thread.label ? t('threadToLabel', { label: thread.label, name: nameOf(other) }) : t('threadTo', { name: nameOf(other) })}
                        onClick={() => {
                          selectThread(thread.id);
                          stage.current?.reveal(p.id);
                          requestAnimationFrame(() => document.querySelector<HTMLElement>('.tools button')?.focus());
                          if (innerWidth <= 720) outlineOpen.value = false;
                        }}
                      >
                        <i style={{ background: thread.color }} />
                        {thread.label && <b>{thread.label}</b>} {nameOf(other)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <details><summary>{t('keyboard')}</summary><KeyList /></details>
    </aside>
  );
}
