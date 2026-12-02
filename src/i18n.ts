// Languages (design/i18n.md). The texts are in src/locales/en.ts and es.ts.
// No hard DOM dependency: in Node (tests, the simulation worker) the language is English
// unless set.

import { en } from './locales/en';
import type { MessageKey, Messages } from './locales/en';
import { es } from './locales/es';

export type { MessageKey } from './locales/en';
export type Locale = 'en' | 'es';
export const LOCALES: Record<Locale, Messages> = { en, es };
/** Each language in its own words, for the language menu. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', es: 'Español' };
/** The flag shown beside each language in the menu */
export const LOCALE_FLAGS: Record<Locale, string> = { en: '🇺🇸', es: '🇪🇸' };
const STORAGE_KEY = 'teratron-lang';

const asLocale = (value: unknown): Locale | null => (value === 'en' || value === 'es' ? value : null);

/** Which language: the address, then the stored choice, then the browser's list, then English. */
export function chooseLocale(query: string | null, stored: string | null, languages: readonly string[]): Locale {
  const fromQuery = asLocale(query?.toLowerCase());
  if (fromQuery) return fromQuery;
  const fromStore = asLocale(stored);
  if (fromStore) return fromStore;
  for (const language of languages) {
    const found = asLocale(language.toLowerCase().split('-')[0]);
    if (found) return found;
  }
  return 'en';
}

function detect(): Locale {
  // Only in a page: tests and the simulation worker (which shows no text) are in English
  if (typeof window === 'undefined') return 'en';
  try {
    const query = new URLSearchParams(window.location.search).get('lang');
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const languages = navigator.languages ?? [navigator.language];
    return chooseLocale(query, stored, languages.filter(Boolean));
  } catch {
    return 'en';
  }
}

let locale: Locale = detect();
const mark = (): void => { if (typeof document !== 'undefined') document.documentElement.lang = locale; };
mark();

export function getLocale(): Locale {
  return locale;
}

/** Change the language; `remember` keeps it for the next visits. */
export function setLocale(next: Locale, remember = false): void {
  locale = next;
  mark();
  if (remember) {
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage unavailable */ }
  }
}

/** The text of `key` in the current language, with `{name}` replaced from `values`. */
export function t(key: MessageKey, values?: Record<string, string | number>): string {
  const text = LOCALES[locale][key] ?? en[key] ?? key;
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}
