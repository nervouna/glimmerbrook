import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

interface NodeUrlSubset {
  fileURLToPath: (url: URL | string) => string;
}

async function loadNodeUrl(): Promise<NodeUrlSubset> {
  const spec = `${'node:'}url`;
  return (await import(/* @vite-ignore */ spec)) as NodeUrlSubset;
}

describe('ESLint sim architectural guardrails', () => {
  it('passes with zero errors on actual src/sim files', async () => {
    const eslint = new ESLint();
    const results = await eslint.lintFiles(['src/sim/**/*.ts']);
    expect(results.length).toBeGreaterThan(0);
    for (const result of results) {
      expect(result.errorCount, `${result.filePath} had lint errors`).toBe(0);
    }
  });

  it('blocks all forbidden imports in src/sim/** via no-restricted-imports', async () => {
    const { fileURLToPath } = await loadNodeUrl();
    const probeFilePath = fileURLToPath(new URL('../sim/__guardrail_probe__.ts', import.meta.url));
    const eslint = new ESLint();
    const badImports = [
      `import * as THREE from 'three';\nexport const v = THREE;\n`,
      `import React from 'react';\nexport const r = React;\n`,
      `import { createRoot } from 'react-dom/client';\nexport const c = createRoot;\n`,
      `import { create } from 'zustand';\nexport const s = create;\n`,
      `import { a } from '../render/PixelPipeline';\nexport const x = a;\n`,
      `import { b } from '../audio/AudioEngine';\nexport const x = b;\n`,
      `import { c } from '../ui/HUD';\nexport const x = c;\n`,
      `import { d } from '../game/GameApp';\nexport const x = d;\n`,
    ];

    for (const code of badImports) {
      const [result] = await eslint.lintText(code, { filePath: probeFilePath });
      const ruleIds = result?.messages.map((m) => m.ruleId) ?? [];
      expect(ruleIds, `Expected no-restricted-imports for:\n${code}`).toContain(
        'no-restricted-imports',
      );
    }
  });

  it('blocks all forbidden browser/DOM/WebAudio globals in src/sim/** via no-restricted-globals', async () => {
    const { fileURLToPath } = await loadNodeUrl();
    const probeFilePath = fileURLToPath(new URL('../sim/__guardrail_probe__.ts', import.meta.url));
    const eslint = new ESLint();
    const badGlobals = [
      'export const v = window;\n',
      'export const v = document;\n',
      'export const v = AudioContext;\n',
      'export const v = webkitAudioContext;\n',
      'export const v = localStorage;\n',
      'export const v = indexedDB;\n',
      'export const v = requestAnimationFrame;\n',
      'export const v = HTMLElement;\n',
      'export const v = HTMLCanvasElement;\n',
    ];

    for (const code of badGlobals) {
      const [result] = await eslint.lintText(code, { filePath: probeFilePath });
      const ruleIds = result?.messages.map((m) => m.ruleId) ?? [];
      expect(ruleIds, `Expected no-restricted-globals for:\n${code}`).toContain(
        'no-restricted-globals',
      );
    }
  });
});
