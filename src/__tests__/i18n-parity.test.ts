import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, DICTIONARIES, t } from '../i18n';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const key of Object.keys(obj).sort()) {
    const path = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys;
}

function collectLeaves(obj: Record<string, unknown>, prefix = ''): Array<[string, unknown]> {
  const leaves: Array<[string, unknown]> = [];
  for (const key of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      leaves.push(...collectLeaves(value as Record<string, unknown>, path));
    } else {
      leaves.push([path, value]);
    }
  }
  return leaves;
}

describe('i18n parity', () => {
  it('uses zh-CN as default locale', () => {
    expect(DEFAULT_LOCALE).toBe('zh-CN');
  });

  it('keeps zh-CN and en dictionaries structurally identical', () => {
    const zhKeys = collectKeys(DICTIONARIES['zh-CN'] as unknown as Record<string, unknown>);
    const enKeys = collectKeys(DICTIONARIES.en as unknown as Record<string, unknown>);
    expect(zhKeys.length).toBeGreaterThan(0);
    expect(zhKeys).toEqual(enKeys);
  });

  it('contains zero empty or whitespace-only strings in either dictionary', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      const leaves = collectLeaves(DICTIONARIES[locale] as unknown as Record<string, unknown>);
      for (const [key, value] of leaves) {
        expect(typeof value, `${locale}.${key} should be a string`).toBe('string');
        expect((value as string).trim().length, `${locale}.${key} should be non-empty`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it('resolves localized strings via t()', () => {
    expect(t('zh-CN', 'zones.homestead')).toBe('微光农庄');
    expect(t('en', 'zones.homestead')).toBe('Glimmer Homestead');
  });
});
