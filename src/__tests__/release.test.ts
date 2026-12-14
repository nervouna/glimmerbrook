import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';
import lock from '../../package-lock.json';

const shots = [
  'golden-farming',
  'postcard',
  'rainy-night',
  'river',
  'wardrobe',
  'wildsong',
  'windmill-autumn',
  'winter-festival',
];

async function pngSize(path: string): Promise<string> {
  const moduleName = 'node:fs/promises';
  const fs: { readFile(path: URL): Promise<Uint8Array> } = await import(moduleName);
  const bytes = await fs.readFile(new URL(`../../${path}`, import.meta.url));
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect(header.getBigUint64(0), path).toBe(0x89504e470d0a1a0an);
  expect(new TextDecoder().decode(bytes.subarray(12, 16)), path).toBe('IHDR');
  return `${header.getUint32(16)}x${header.getUint32(20)}`;
}

describe('Glimmerbrook release', () => {
  it('ships the same version in both lockfile roots and the package', () => {
    expect(pkg.version).toBe('3.0.0');
    expect(lock.version).toBe(pkg.version);
    expect(lock.packages[''].version).toBe(pkg.version);
  });

  it.each(['docs/media/banner.png', 'public/social-preview.png'])('publishes a 2:1 poster at %s', async (path) => {
    expect(await pngSize(path)).toBe('1280x640');
  });

  it('publishes eight 16:10 garden and valley captures at their original resolutions', async () => {
    const sizes = [];
    for (const shot of shots) {
      const path = `docs/media/shot-${shot}.png`;
      const size = await pngSize(path);
      expect(['1536x960', '1280x800'], path).toContain(size);
      sizes.push(size);
    }
    expect(sizes.filter((size) => size === '1536x960')).toHaveLength(6);
    expect(sizes.filter((size) => size === '1280x800')).toHaveLength(2);
  });
});
