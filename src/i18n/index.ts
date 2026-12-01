import { en } from './en';
import { zh, type Dictionary } from './zh';

export type Locale = 'zh-CN' | 'en';
export const DEFAULT_LOCALE: Locale = 'zh-CN';

export type { Dictionary };

export const DICTIONARIES: Record<Locale, Dictionary> = {
  'zh-CN': zh,
  en,
};

type NestedKeyOf<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends Record<string, unknown>
      ? `${K}.${NestedKeyOf<T[K]>}`
      : never;
}[keyof T & string];

export type TranslationKey = NestedKeyOf<Dictionary>;

export function t(locale: Locale, key: TranslationKey): string {
  const dict = DICTIONARIES[locale];
  const segments = key.split('.');
  let current: unknown = dict;

  for (const segment of segments) {
    if (current !== null && typeof current === 'object' && segment in current) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return key;
    }
  }

  return typeof current === 'string' ? current : key;
}
