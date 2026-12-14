import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EXAMPLE_POSTCARD } from '../content/postcard';
import { GameApp } from '../game/GameApp';
import { PostcardSession } from '../game/PostcardSession';
import { capturePostcard } from '../game/postcard';
import { gameStore } from '../game/store';

interface Canvas extends EventTarget {
  parentElement: HTMLElement | null;
}

interface Renderer {
  domElement: Canvas;
  dispose: ReturnType<typeof vi.fn>;
  forceContextLoss: ReturnType<typeof vi.fn>;
}

const renderers: Renderer[] = [];

vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof import('three')>();
  return {
    ...three,
    WebGLRenderer: class {
      domElement = Object.assign(new EventTarget(), { style: {}, parentElement: null });
      shadowMap = {};
      extensions = { has: (name: string) => name === 'WEBGL_lose_context' };
      info = { reset: vi.fn(), render: { calls: 0, triangles: 0 } };
      setPixelRatio = vi.fn();
      setSize = vi.fn();
      getContext = () => ({ getExtension: () => null, getParameter: () => 'WebGL2' });
      getRenderTarget = () => null;
      getClearAlpha = () => 1;
      getClearColor = vi.fn();
      initRenderTarget = vi.fn();
      setRenderTarget = vi.fn();
      copyTextureToTexture = vi.fn();
      setClearColor = vi.fn();
      clearColor = vi.fn();
      render() {}
      dispose = vi.fn();
      forceContextLoss = vi.fn();

      constructor() {
        renderers.push(this);
      }
    },
  };
});

const canvases = new Set<Canvas>();
const host = {
  clientWidth: 844, clientHeight: 390, closest: () => null, setAttribute: vi.fn(),
  appendChild(canvas: Canvas) {
    canvas.parentElement = host;
    canvases.add(canvas);
  },
  removeChild(canvas: Canvas) {
    canvas.parentElement = null;
    canvases.delete(canvas);
  },
} as unknown as HTMLElement;
const options = { muted: false, masterVolume: 0.8, musicVolume: 0.6, reducedMotion: false };
const requestFrame = vi.fn<(draw: FrameRequestCallback) => number>().mockReturnValue(1);

beforeEach(() => {
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { search: '' } }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    createElement: () => ({ getContext: () => null }),
  }));
  vi.stubGlobal('requestAnimationFrame', requestFrame);
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

afterEach(() => {
  gameStore.setState(gameStore.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  canvases.clear();
  renderers.length = 0;
});

function expectRetired(renderer: Renderer) {
  expect(renderer.dispose).toHaveBeenCalledOnce();
  expect(renderer.forceContextLoss).toHaveBeenCalledOnce();
  expect(renderer.dispose).toHaveBeenCalledBefore(renderer.forceContextLoss);
  expect(canvases.has(renderer.domElement)).toBe(false);
}

it('retires each composer renderer while the live farm keeps its canvas, audio and draft', () => {
  const game = new GameApp(host);
  game.applyPreset('wildsong_score');
  const actions = gameStore.getState().actions!;
  actions.gardenCommand('toggle');
  actions.gardenCommand('score');
  const score = gameStore.getState().garden!.score!;
  const world = structuredClone(game.world);
  const sourceAudio = game.sceneManager.audioEngine;
  sourceAudio.setMusicVolume(0.4);
  const original = renderers[0]!;
  for (let i = 0; i < 3; i++) {
    const preview = new PostcardSession(host, capturePostcard(game.world, score), { ...options, sourceAudio }, vi.fn());
    const temporary = renderers.at(-1)!;
    expect(canvases.size).toBe(2);
    expect(sourceAudio.isMuted()).toBe(true);
    preview.play();
    requestFrame.mock.lastCall![0](10);
    preview.dispose();
    preview.dispose();
    expectRetired(temporary);
    expect(canvases).toEqual(new Set([original.domElement]));
    expect(original.dispose).not.toHaveBeenCalled();
    expect(original.forceContextLoss).not.toHaveBeenCalled();
    expect(sourceAudio.isMuted()).toBe(false);
    expect(sourceAudio.getMusicVolume()).toBe(0.4);
    expect(gameStore.getState().garden?.score).toBe(score);
    expect(game.world).toEqual(world);
  }
  game.dispose();
  expectRetired(original);
});

it('retires both sides of repeated title and example transitions', () => {
  for (let i = 0; i < 2; i++) {
    const game = new GameApp(host);
    const title = renderers.at(-1)!;
    expect(canvases.size).toBe(1);
    game.dispose();
    expectRetired(title);
    const card = new PostcardSession(host, EXAMPLE_POSTCARD, options, vi.fn());
    const example = renderers.at(-1)!;
    card.play();
    requestFrame.mock.lastCall![0](10);
    card.dispose();
    expectRetired(example);
    expect(canvases.size).toBe(0);
  }
});
