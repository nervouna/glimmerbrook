import { describe, expect, it } from 'vitest';
import { GARDEN_DESIGNS, GARDEN_TINTS } from '../content/garden';
import { PHRASE } from '../content/gardenScore';
import { NPC_IDS } from '../content/npcs';
import { EXAMPLE_POSTCARD, type Postcard } from '../content/postcard';
import { setupScoreGarden } from '../game/guestPreset';
import {
  capturePostcard, decodePostcard, encodePostcard, MAX_FRAGMENT, postcardUrl, resolvePostcard,
} from '../game/postcard';
import { openScore } from '../game/ScoreStudio';
import { stagePostcard } from '../render/postcardScene';
import { composeGarden } from '../sim/gardenScore';
import { createInitialWorldState, getTile } from '../sim/grid';
import { SEASON_ORDER } from '../sim/time';

const single: Postcard = {
  season: 'spring', minuteOfDay: 570,
  sites: [{ design: 'birdbath', tint: 'brook', rotation: 0, x: 17, y: 9 }],
  guests: [], parts: [], score: { notes: PHRASE, voice: null, bpm: 96 },
};
const known = '#wildsong=1.08w1W01230543024053210100H900';

function fullCard(): Postcard {
  const sites = Array.from({ length: 24 }, (_, i) => ({
    design: GARDEN_DESIGNS[i % 8]!,
    tint: GARDEN_TINTS[i % 3]!,
    rotation: (i % 4) as 0 | 1 | 2 | 3,
    x: 12 + i % 8, y: 10 + Math.floor(i / 8),
  }));
  return {
    sites, season: 'winter', minuteOfDay: 1439, parts: [...NPC_IDS].reverse(),
    guests: [
      { id: 'wren', x: 12, y: 10 }, { id: 'hare', x: 14, y: 11 }, { id: 'mouse', x: 19, y: 12 },
    ],
    score: { notes: PHRASE, voice: 'bat', bpm: 144 },
  };
}

describe('Wildsong fragment v1', () => {
  it('pins a known solo wire example and keeps solo even with guests on screen', () => {
    expect(encodePostcard(single)).toBe(known);
    expect(decodePostcard(known)).toEqual(single);
    const world = createInitialWorldState();
    setupScoreGarden(world);
    world.calendar.minuteOfDay = 1234.875;
    const view = openScore(world);
    const original = structuredClone(world);
    const score = { ...view.draft, voice: null, bpm: 60 };
    const card = capturePostcard(world, { ...view, draft: score, parts: ['oren', 'mina'] });
    expect(card).toEqual({
      season: 'spring', minuteOfDay: 1234, sites: view.sites, guests: world.guests.today,
      score, parts: ['oren', 'mina'],
    });
    expect(decodePostcard(encodePostcard(card))).toEqual(card);
    expect(card.guests).not.toBe(world.guests.today);
    expect(card.score.notes).not.toBe(view.draft.notes);
    expect(world).toEqual(original);
  });

  it('encodes only the approved fields, omitting save, route and location metadata', () => {
    const extra = {
      ...single, player: { gold: 123456 }, slotName: 'private', photoAlbum: ['private'],
      score: { ...single.score, inventory: [] },
      sites: [{ ...single.sites[0]!, filename: 'private' }],
    };
    expect(encodePostcard(extra)).toBe(known);
    expect(postcardUrl('https://user:pw@local.test/game/index.html?qa=1&slot=private#old', extra))
      .toBe('https://local.test/game/' + known);
    expect(postcardUrl('file:///private/index.html', extra)).toBeNull();
    expect(postcardUrl('https://local.test/' + 'a'.repeat(2000) + '/', extra)).toBeNull();
  });

  it('round-trips the full palette, three visitors and four parts at the exact length bound', () => {
    for (const season of SEASON_ORDER) {
      const card = { ...fullCard(), season };
      const hash = encodePostcard(card);
      expect(hash).toHaveLength(MAX_FRAGMENT);
      expect(hash.length).toBeLessThan(160);
      expect(decodePostcard(hash)).toEqual(card);
      expect(encodePostcard(decodePostcard(hash)!)).toBe(hash);
      expect(decodePostcard(hash + '0')).toBeNull();
      for (let i = 0; i < hash.length; i++) expect(decodePostcard(hash.slice(0, i))).toBeNull();
    }
  });

  it('rejects forged counts, hosts, duplicates, invalid locations, unplayable scores and extra input', () => {
    const head = '#wildsong=1.';
    const score = '08w1W01230543024053210';
    const invalid = [
      '', '#wildsong=', known.replace('1.', '2.'), known + known, known + '&save=1', known + '\n',
      known.replace('H', '%48'), known + '0'.repeat(100000),
      ...['48w1W0', '0001W0', '0MW1W0', '08w0x0', '08w2H0', '08w1W9'].map((s) => head + s + known.slice(head.length + 6)),
      known.replace('12305', '12306'), known.replace('1230543024053210', '0'.repeat(16)),
      ...[
        '000', '100H90C', '100H980', '100__00', '100H700', '100SJ00', '1005500',
        '200H900H910', '110H90010', '110H90001', '220H900H8000001', '120H9000000',
        '102H90011', '101H9004', '140H90000000000', '105H90001230',
      ].map((tail) => head + score + tail),
    ];
    for (const hash of invalid) expect(decodePostcard(hash), hash.slice(0, 100)).toBeNull();
    const full = fullCard();
    expect(() => encodePostcard({ ...full, sites: [...full.sites, single.sites[0]!] })).toThrow();
    expect(() => encodePostcard({ ...full, guests: [...full.guests, full.guests[0]!] })).toThrow();
    expect(() => encodePostcard({ ...single, minuteOfDay: 360.5 })).toThrow();
  });

  it('reserves the viewer for postcards after QA and wallpaper routing', () => {
    for (const search of ['?qa=1', '?wallpaper=1', '?qa=true&wallpaper=true']) {
      expect(resolvePostcard(search, known)).toBeNull();
      expect(resolvePostcard(search, '#wildsong=bad')).toBeNull();
    }
    expect(resolvePostcard('', '#other')).toBeNull();
    expect(resolvePostcard('', '#wildsong=bad')).toBe('invalid');
    expect(resolvePostcard('', known, 'https://local.test/' + 'a'.repeat(1024) + known)).toBe('invalid');
    expect(resolvePostcard('?qa=0&wallpaper=false', known)).toEqual(single);
  });
});

describe('Postcard staging', () => {
  it('plants the same cultivated example on a disposable title farm without leaking into a new valley', () => {
    const pristine = createInitialWorldState();
    const world = createInitialWorldState();
    const hash = encodePostcard(EXAMPLE_POSTCARD);
    expect(decodePostcard(hash)).toEqual(EXAMPLE_POSTCARD);
    stagePostcard(world, EXAMPLE_POSTCARD);
    expect(composeGarden(world).sites).toEqual(EXAMPLE_POSTCARD.sites);
    expect(world.guests.today).toEqual(EXAMPLE_POSTCARD.guests);
    expect(world.guests.today).toHaveLength(3);
    expect(world.zones.homestead.tiles.filter((tile) => tile.crop?.harvestable).length).toBeGreaterThan(35);
    expect(world.restorationStage).toBe(0);
    expect(world.ensemblePlayed).toBe(false);
    expect(world.gardenScore).toBeUndefined();
    expect(createInitialWorldState()).toEqual(pristine);
  });

  it.each(SEASON_ORDER)('stages %s beds around every selected furnishing, even on cleared tiles', (season) => {
    const card = { ...fullCard(), season };
    const world = createInitialWorldState();
    stagePostcard(world, card);
    expect(world.calendar).toMatchObject({ season, minuteOfDay: 1439 });
    expect(composeGarden(world).sites).toEqual(card.sites);
    for (const { x, y } of card.sites) {
      const tile = getTile(world.zones.homestead, x, y)!;
      expect(tile.crop).toBeUndefined();
      expect(tile.obstacle).toBeUndefined();
    }
    expect(world.guests.records.bat).toBeUndefined();
    expect(world.projects).toEqual({});
  });
});
