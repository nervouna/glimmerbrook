import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  GAMEPAD_BUTTON,
  applyRadialDeadzone,
  extractGamepadSnapshot,
} from '../game/GamepadController';
import { ACCESSIBILITY_STORAGE_KEY, PersistenceDriver } from '../game/Persistence';
import { parseQAQueryParams } from '../game/qaConfig';
import { createGameStore } from '../game/store';
import {
  DEFAULT_ACCESSIBILITY_SETTINGS,
  FONT_SCALE_FACTORS,
  deserializeAccessibilitySettings,
  normalizeAccessibilitySettings,
  serializeAccessibilitySettings,
} from '../sim/accessibility';
import { App } from '../App';
import { CameraRig } from '../render/CameraRig';
import { PauseAccessibilitySection, PauseSaveModal } from '../ui/PauseSaveModal';
import { TouchControls, shouldShowTouchControls } from '../ui/TouchControls';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('accessibility settings model & persistence', () => {
  it('normalizes valid and malformed inputs safely and round-trips JSON', () => {
    expect(FONT_SCALE_FACTORS).toEqual({
      normal: 1.0,
      large: 1.15,
      xlarge: 1.3,
    });

    expect(normalizeAccessibilitySettings(null)).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);
    expect(normalizeAccessibilitySettings('invalid')).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);
    expect(normalizeAccessibilitySettings([])).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);

    const partial = normalizeAccessibilitySettings({
      fontScale: 'xlarge',
      highContrast: true,
      fishingAssist: 'yes',
      reducedMotion: 1,
      touchControlsMode: 'invalid',
    });
    expect(partial).toEqual({
      fontScale: 'xlarge',
      highContrast: true,
      fishingAssist: false,
      reducedMotion: false,
      touchControlsMode: 'auto',
    });

    const full = normalizeAccessibilitySettings({
      fontScale: 'large',
      highContrast: true,
      fishingAssist: true,
      reducedMotion: true,
      touchControlsMode: 'on',
    });
    const raw = serializeAccessibilitySettings(full);
    expect(deserializeAccessibilitySettings(raw)).toEqual(full);
    expect(deserializeAccessibilitySettings('{not-json')).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);
    expect(deserializeAccessibilitySettings('')).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);
  });

  it('persists and loads accessibility settings via glimmerbrook_a11y_v1 with safe fallback', () => {
    expect(ACCESSIBILITY_STORAGE_KEY).toBe('glimmerbrook_a11y_v1');
    const storage = createMemoryStorage();
    const driver = new PersistenceDriver({ localStorage: storage, indexedDB: null });

    expect(driver.loadAccessibilitySettings()).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);

    const custom = {
      fontScale: 'large' as const,
      highContrast: true,
      fishingAssist: true,
      reducedMotion: true,
      touchControlsMode: 'on' as const,
    };
    expect(driver.saveAccessibilitySettings(custom)).toBe(true);
    expect(storage.getItem(ACCESSIBILITY_STORAGE_KEY)).toBeTruthy();
    expect(driver.loadAccessibilitySettings()).toEqual(custom);

    storage.setItem(ACCESSIBILITY_STORAGE_KEY, '{corrupt');
    expect(driver.loadAccessibilitySettings()).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);

    const noStorageDriver = new PersistenceDriver({ localStorage: null, indexedDB: null });
    expect(noStorageDriver.saveAccessibilitySettings(custom)).toBe(false);
    expect(noStorageDriver.loadAccessibilitySettings()).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);
  });
});

describe('Standard Gamepad deadzone & snapshot mapping', () => {
  it('filters stick noise below 0.18 deadzone and distinguishes stroll vs walk tilt', () => {
    const noiseCenter = applyRadialDeadzone(0.05, -0.09);
    expect(noiseCenter.x).toBe(0);
    expect(noiseCenter.y).toBe(0);
    expect(noiseCenter.magnitude).toBe(0);
    expect(noiseCenter.isStrolling).toBe(false);

    const noiseEdge = applyRadialDeadzone(0.12, 0.12);
    expect(Math.hypot(0.12, 0.12)).toBeLessThan(0.18);
    expect(noiseEdge.magnitude).toBe(0);

    const strollTilt = applyRadialDeadzone(0.45, 0);
    expect(strollTilt.x).toBeGreaterThan(0);
    expect(strollTilt.y).toBe(0);
    expect(strollTilt.magnitude).toBeGreaterThan(0);
    expect(strollTilt.magnitude).toBeLessThan(0.55);
    expect(strollTilt.isStrolling).toBe(true);

    const walkTilt = applyRadialDeadzone(0.9, 0);
    expect(walkTilt.magnitude).toBeGreaterThanOrEqual(0.55);
    expect(walkTilt.isStrolling).toBe(false);

    const diagonalClamp = applyRadialDeadzone(1, 1);
    expect(diagonalClamp.magnitude).toBeCloseTo(1, 5);
    expect(diagonalClamp.isStrolling).toBe(false);
  });

  it('extracts button press/release edges, D-pad, analog triggers, and right stick flick cleanly', () => {
    const prevButtons = new Array<boolean>(16).fill(false);
    prevButtons[GAMEPAD_BUTTON.B] = true;

    const buttons = Array.from({ length: 16 }, (_, idx) => ({
      pressed: idx === GAMEPAD_BUTTON.A || idx === GAMEPAD_BUTTON.DPAD_UP,
      value: idx === GAMEPAD_BUTTON.A || idx === GAMEPAD_BUTTON.DPAD_UP ? 1 : 0,
    }));
    buttons[GAMEPAD_BUTTON.RT] = { pressed: false, value: 0.8 };

    const snap = extractGamepadSnapshot(
      {
        axes: [0.25, -0.25, 0.85, 0],
        buttons,
      },
      prevButtons,
    );

    expect(snap.justPressed[GAMEPAD_BUTTON.A]).toBe(true);
    expect(snap.justPressed[GAMEPAD_BUTTON.RT]).toBe(true);
    expect(snap.justReleased[GAMEPAD_BUTTON.B]).toBe(true);
    expect(snap.justPressed[GAMEPAD_BUTTON.X]).toBe(false);
    expect(snap.moveX).toBe(0);
    expect(snap.moveY).toBe(1);
    expect(snap.isStrolling).toBe(false);
    expect(snap.rightStickX).toBeCloseTo(0.85, 5);
  });
});

describe('QA query params, TouchControls visibility & Pause accessibility UI', () => {
  it('parses touch=1 and a11y=1 cleanly without altering default QA presets', () => {
    expect(parseQAQueryParams('?touch=1&a11y=1')).toEqual({ enabled: false });
    expect(parseQAQueryParams('?qa=1&preset=dawn')).toEqual({
      enabled: true,
      preset: 'dawn',
    });
    expect(parseQAQueryParams('?qa=1&touch=1&a11y=1')).toEqual({
      enabled: true,
      touch: true,
      a11y: true,
    });
    expect(parseQAQueryParams('?qa=1&touch=0&a11y=0')).toEqual({
      enabled: true,
      touch: false,
      a11y: false,
    });
  });

  it('evaluates TouchControls visibility rules and renders virtual stick + action cluster', () => {
    expect(
      shouldShowTouchControls({
        mode: 'on',
        coarsePointer: false,
        hudVisible: true,
        blockingOverlayOpen: false,
      }),
    ).toBe(true);
    expect(
      shouldShowTouchControls({
        mode: 'off',
        coarsePointer: true,
        hudVisible: true,
        blockingOverlayOpen: false,
      }),
    ).toBe(false);
    expect(
      shouldShowTouchControls({
        mode: 'auto',
        coarsePointer: true,
        hudVisible: true,
        blockingOverlayOpen: false,
      }),
    ).toBe(true);
    expect(
      shouldShowTouchControls({
        mode: 'auto',
        coarsePointer: false,
        hudVisible: true,
        blockingOverlayOpen: false,
      }),
    ).toBe(false);
    expect(
      shouldShowTouchControls({
        mode: 'on',
        coarsePointer: true,
        hudVisible: true,
        blockingOverlayOpen: true,
      }),
    ).toBe(false);

    const html = renderToStaticMarkup(
      createElement(TouchControls, {
        visible: true,
        locale: 'zh-CN',
        onMoveVector: () => {},
        onPrimaryDown: () => {},
        onPrimaryUp: () => {},
        onSecondaryInteract: () => {},
        onGift: () => {},
        onRotateCCW: () => {},
        onRotateCW: () => {},
      }),
    );
    expect(html).toContain('data-testid="touch-controls"');
    expect(html).toContain('data-testid="touch-pad"');
    expect(html).toContain('data-testid="touch-action-primary"');
    expect(html).toContain('data-testid="touch-action-interact"');
    expect(html).toContain('data-testid="touch-action-gift"');
    expect(html).toContain('data-testid="touch-cam-ccw"');
    expect(html).toContain('data-testid="touch-cam-cw"');
  });

  it('stores accessibility + gamepad state and renders Accessibility & Controls inside PauseSaveModal', () => {
    const store = createGameStore();
    expect(store.getState().accessibility).toEqual(DEFAULT_ACCESSIBILITY_SETTINGS);
    expect(store.getState().gamepadConnected).toBe(false);

    store.getState().setAccessibility({
      fontScale: 'xlarge',
      highContrast: true,
      fishingAssist: true,
      reducedMotion: true,
      touchControlsMode: 'on',
    });
    store.getState().setGamepadStatus(true, 'Xbox Wireless Controller');

    expect(store.getState().accessibility.fontScale).toBe('xlarge');
    expect(store.getState().gamepadConnected).toBe(true);

    const html = renderToStaticMarkup(createElement(PauseSaveModal));
    expect(html).toBe('');

    for (const locale of ['zh-CN', 'en'] as const) {
      const sectionHtml = renderToStaticMarkup(
        createElement(PauseAccessibilitySection, {
          locale,
          accessibility: {
            fontScale: 'large',
            highContrast: true,
            fishingAssist: true,
            reducedMotion: true,
            touchControlsMode: 'on',
          },
          gamepadConnected: true,
          gamepadName: 'Xbox Wireless Controller',
          onChange: () => {},
        }),
      );
      expect(sectionHtml).toContain('data-testid="pause-accessibility-section"');
      expect(sectionHtml).toContain('data-testid="a11y-font-normal"');
      expect(sectionHtml).toContain('data-testid="a11y-font-large"');
      expect(sectionHtml).toContain('data-testid="a11y-font-xlarge"');
      expect(sectionHtml).toContain('data-testid="a11y-high-contrast"');
      expect(sectionHtml).toContain('data-testid="a11y-fishing-assist"');
      expect(sectionHtml).toContain('data-testid="a11y-reduced-motion"');
      expect(sectionHtml).toContain('data-testid="a11y-touch-auto"');
      expect(sectionHtml).toContain('data-testid="a11y-touch-on"');
      expect(sectionHtml).toContain('data-testid="a11y-touch-off"');
      expect(sectionHtml).toContain('data-testid="a11y-gamepad-status"');
      expect(sectionHtml).toContain('Xbox Wireless Controller');
    }

    const appHtml = renderToStaticMarkup(createElement(App));
    expect(appHtml).toContain('data-testid="glimmer-app"');
    expect(appHtml).toContain('data-font-scale="normal"');
    expect(appHtml).toContain('data-high-contrast="false"');
    expect(appHtml).toContain('data-reduced-motion="false"');

    const rig = new CameraRig();
    rig.setShakeScale(0);
    rig.triggerShake(1, 0, 0.12, 0.15);
    expect(rig.isShaking).toBe(false);
    rig.setShakeScale(1);
    rig.triggerShake(1, 0, 0.12, 0.15);
    expect(rig.isShaking).toBe(true);
  });
});
