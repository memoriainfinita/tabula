// Interface languages. Reading `lang` inside a component re-renders it when the language changes.
// To add one: copy en.ts, translate it, and list it here.
import { effect, signal } from '@preact/signals';
import { en } from './en.ts';
import { es, type Key, type Messages, type Plural } from './es.ts';

export type Lang = 'es' | 'en';
export const LANGS: readonly { id: Lang; name: string }[] = [{ id: 'es', name: 'Español' }, { id: 'en', name: 'English' }];
export const MESSAGES: Record<Lang, Messages> = { es, en };
const STORE = 'tabula-lang';

/** The first browser language we have, and English when there is none. */
export function pickLang(saved: string | null, preferred: readonly string[]): Lang {
  for (const tag of [saved ?? '', ...preferred]) {
    const base = tag.toLowerCase().split('-')[0];
    if (LANGS.some((l) => l.id === base)) return base as Lang;
  }
  return 'en';
}

const saved = () => {
  try {
    return globalThis.localStorage?.getItem(STORE) ?? null;
  } catch {
    return null;
  }
};
export const lang = signal<Lang>(pickLang(saved(), globalThis.navigator?.languages ?? []));

export function setLang(next: Lang) {
  lang.value = next;
  try {
    localStorage.setItem(STORE, next);
  } catch {
    // Private windows may forbid it: the choice lasts while the page is open.
  }
}

type Vars = Record<string, string | number>;
const fill = (text: string, vars: Vars = {}) => text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));

/** A message; plural messages take their form from `vars.n`. */
export function t(key: Key, vars?: Vars): string {
  const message = MESSAGES[lang.value][key] as string | Plural;
  if (typeof message === 'string') return fill(message, vars);
  const form = new Intl.PluralRules(lang.value).select(Number(vars?.n ?? 0)) === 'one' ? message.one : message.other;
  return fill(form, vars);
}

export const formatDate = (value: string | number, long = false): string => {
  // A bare day is read as local noon, so no time zone moves it to the day before.
  const d = typeof value === 'string' ? new Date(`${value.slice(0, 10)}T12:00:00`) : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(lang.value, long ? { dateStyle: 'long' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
};

/** Minutes and seconds. */
export const formatLength = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

if (typeof document !== 'undefined') effect(() => { document.documentElement.lang = lang.value; });

export type { Key };
