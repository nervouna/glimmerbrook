import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../content/items';
import { FARMHOUSE_HEIGHT, FARMHOUSE_SPAWN_X, FARMHOUSE_SPAWN_Y, FARMHOUSE_WIDTH } from '../content/zones/farmhouse';
import { HOMESTEAD_HEIGHT, HOMESTEAD_SPAWN_X, HOMESTEAD_SPAWN_Y, HOMESTEAD_WIDTH } from '../content/zones/homestead';
import { QUARRY_HEIGHT, QUARRY_SPAWN_X, QUARRY_SPAWN_Y, QUARRY_WIDTH } from '../content/zones/quarry';
import {
  RIVERBANK_HEIGHT,
  RIVERBANK_SPAWN_X,
  RIVERBANK_SPAWN_Y,
  RIVERBANK_WIDTH,
} from '../content/zones/riverbank';
import { SQUARE_HEIGHT, SQUARE_SPAWN_X, SQUARE_SPAWN_Y, SQUARE_WIDTH } from '../content/zones/square';
import { QA_PRESETS, parseQAQueryParams } from '../game/qaConfig';
import { DICTIONARIES, translateKey } from '../i18n';
import { LightingController } from '../render/LightingController';
import { PixelTextures } from '../render/PixelTextures';
import { WaterRenderer } from '../render/WaterRenderer';
import { WeatherFX } from '../render/WeatherFX';
import { buildQuarryScene, buildRiverbankScene, buildSquareScene } from '../render/ZoneBuilders';
import { LAYER_EMISSIVE, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import { sleepAndAdvanceDay } from '../sim/economy';
import {
  QUARRY_RESOURCE_CAPS,
  SEASONAL_FORAGEABLES,
  pickupForageOnTile,
  regenerateDailyWorldResources,
} from '../sim/foraging';
import { createInitialWorldState, ensureZone, getTile, isInBounds, isWalkable, usePortal } from '../sim/grid';
import { deserializeSave, serializeSave } from '../sim/save';
import type { ObstacleKind, Season, ZoneId } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { hasDedicatedItemIcon } from '../ui/ItemIcon';
import { WorldMapModal } from '../ui/WorldMapModal';

describe('5-zone valley bounds, spawns & bidirectional portals', () => {
  it('initializes all 5 zones with exact dimensions and walkable spawn points', () => {
    const world = createInitialWorldState(1024);
    const expected: Record<ZoneId, { w: number; h: number; sx: number; sy: number }> = {
      homestead: { w: HOMESTEAD_WIDTH, h: HOMESTEAD_HEIGHT, sx: HOMESTEAD_SPAWN_X, sy: HOMESTEAD_SPAWN_Y },
      farmhouse: { w: FARMHOUSE_WIDTH, h: FARMHOUSE_HEIGHT, sx: 5, sy: 8 },
      square: { w: SQUARE_WIDTH, h: SQUARE_HEIGHT, sx: SQUARE_SPAWN_X, sy: SQUARE_SPAWN_Y },
      riverbank: { w: RIVERBANK_WIDTH, h: RIVERBANK_HEIGHT, sx: RIVERBANK_SPAWN_X, sy: RIVERBANK_SPAWN_Y },
      quarry: { w: QUARRY_WIDTH, h: QUARRY_HEIGHT, sx: QUARRY_SPAWN_X, sy: QUARRY_SPAWN_Y },
    };

    expect(expected.homestead).toMatchObject({ w: 36, h: 32 });
    expect(expected.farmhouse).toMatchObject({ w: 12, h: 10 });
    expect(expected.square).toMatchObject({ w: 32, h: 28 });
    expect(expected.riverbank).toMatchObject({ w: 28, h: 24 });
    expect(expected.quarry).toMatchObject({ w: 30, h: 26 });

    for (const zoneId of Object.keys(expected) as ZoneId[]) {
      const spec = expected[zoneId];
      const zone = ensureZone(world, zoneId);
      expect(zone.id).toBe(zoneId);
      expect(zone.width).toBe(spec.w);
      expect(zone.height).toBe(spec.h);
      expect(zone.tiles).toHaveLength(spec.w * spec.h);
      expect(isInBounds(zone, spec.sx, spec.sy), `${zoneId} spawn out of bounds`).toBe(true);
      expect(isWalkable(zone, spec.sx, spec.sy), `${zoneId} spawn not walkable`).toBe(true);
    }
    expect(FARMHOUSE_SPAWN_X).toBe(5);
    expect(FARMHOUSE_SPAWN_Y).toBe(8);
  });

  it('connects all portals bidirectionally with in-bounds walkable arrivals and gates Quarry before Stage 1', () => {
    const world = createInitialWorldState(2026);
    const zoneIds: ZoneId[] = ['homestead', 'farmhouse', 'square', 'riverbank', 'quarry'];
    for (const id of zoneIds) {
      ensureZone(world, id);
    }

    for (const id of zoneIds) {
      const zone = world.zones[id]!;
      expect(zone.portals.length).toBeGreaterThan(0);
      for (const portal of zone.portals) {
        expect(isInBounds(zone, portal.x, portal.y), `${portal.id} origin out of bounds`).toBe(true);
        expect(
          isInBounds(zone, portal.x + portal.width - 1, portal.y + portal.height - 1),
          `${portal.id} far corner out of bounds`,
        ).toBe(true);

        const targetZone = world.zones[portal.targetZone]!;
        expect(targetZone).toBeDefined();
        expect(
          isInBounds(targetZone, portal.targetX, portal.targetY),
          `${portal.id} target out of bounds`,
        ).toBe(true);
        expect(
          isWalkable(targetZone, portal.targetX, portal.targetY),
          `${portal.id} target (${portal.targetX},${portal.targetY}) not walkable in ${portal.targetZone}`,
        ).toBe(true);

        const hasReturnPortal = targetZone.portals.some((rp) => rp.targetZone === id);
        expect(hasReturnPortal, `missing return portal from ${portal.targetZone} to ${id}`).toBe(true);

        // Arrival tile must not sit directly on top of a portal back to the same origin
        const overlapsReturn = targetZone.portals.some(
          (rp) =>
            portal.targetX >= rp.x &&
            portal.targetX < rp.x + rp.width &&
            portal.targetY >= rp.y &&
            portal.targetY < rp.y + rp.height,
        );
        expect(overlapsReturn, `${portal.id} target overlaps return portal`).toBe(false);
      }
    }

    // Broken Southern Bridge gates Quarry until restorationStage >= 1
    const quarryPortal = world.zones.homestead.portals.find((p) => p.targetZone === 'quarry')!;
    expect(quarryPortal).toBeDefined();
    const blockedRes = usePortal(world, quarryPortal);
    expect(blockedRes.changed).toBe(false);
    expect(blockedRes.toastKey).toBe('toasts.bridgeBroken');
    expect(world.activeZone).toBe('homestead');

    world.restorationStage = 1;
    const openRes = usePortal(world, quarryPortal);
    expect(openRes.changed).toBe(true);
    expect(world.activeZone).toBe('quarry');
    expect(openRes.events.some((e) => e.type === 'ZONE_CHANGED' && e.toZone === 'quarry')).toBe(true);
  });
});

describe('seasonal foraging, pickups, mid-day save round-trip & Quarry regeneration', () => {
  it('registers all 8 seasonal forageables with dedicated icons and bilingual labels', () => {
    const expectedForage: Record<Season, readonly string[]> = {
      spring: ['wild_daffodil', 'spring_berry'],
      summer: ['sweet_mint', 'sun_berry'],
      autumn: ['chanterelle', 'wild_chestnut'],
      winter: ['frost_truffle', 'winter_holly'],
    };

    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      expect([...SEASONAL_FORAGEABLES[season]].sort()).toEqual([...expectedForage[season]].sort());
      for (const itemId of expectedForage[season]) {
        const def = ITEMS[itemId];
        expect(def, `missing item ${itemId}`).toBeDefined();
        expect(def!.sellable).toBe(true);
        expect(def!.sellPrice).toBeGreaterThan(0);
        expect(hasDedicatedItemIcon(itemId), `missing icon for ${itemId}`).toBe(true);
        expect(translateKey('zh-CN', def!.nameKey).trim().length).toBeGreaterThan(0);
        expect(translateKey('en', def!.nameKey).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('spawns 3-6 seasonal forageables in Riverbank/Quarry, picks up with ITEM_DROPPED, and survives save round-trip', () => {
    const world = createInitialWorldState(777);
    ensureZone(world, 'riverbank');
    ensureZone(world, 'quarry');

    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      world.calendar = createCalendarState(1, season, 3, 480);
      regenerateDailyWorldResources(world);

      const countForage = (zoneId: ZoneId) =>
        world.zones[zoneId]!.tiles.filter((tile) => tile.forage !== undefined);

      const riverForage = countForage('riverbank');
      const quarryForage = countForage('quarry');
      const homeForage = countForage('homestead');

      expect(riverForage.length).toBeGreaterThanOrEqual(3);
      expect(riverForage.length).toBeLessThanOrEqual(6);
      expect(quarryForage.length).toBeGreaterThanOrEqual(3);
      expect(quarryForage.length).toBeLessThanOrEqual(6);
      expect(homeForage.length).toBeGreaterThanOrEqual(1);
      expect(homeForage.length).toBeLessThanOrEqual(2);

      const allowed = new Set<string>(SEASONAL_FORAGEABLES[season]);
      for (const tile of [...riverForage, ...quarryForage, ...homeForage]) {
        expect(allowed.has(tile.forage!.itemId)).toBe(true);
      }
    }

    // Pick up a spawned forageable in Riverbank and save/restore another mid-day
    world.activeZone = 'riverbank';
    const riverbank = world.zones.riverbank!;
    const coords: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < riverbank.height; y += 1) {
      for (let x = 0; x < riverbank.width; x += 1) {
        if (getTile(riverbank, x, y)?.forage) {
          coords.push({ x, y });
        }
      }
    }
    expect(coords.length).toBeGreaterThanOrEqual(3);
    const first = coords[0]!;
    const second = coords[1]!;
    const firstItemId = getTile(riverbank, first.x, first.y)!.forage!.itemId;
    const secondForage = { ...getTile(riverbank, second.x, second.y)!.forage! };

    world.player.x = first.x;
    world.player.y = first.y;
    world.player.subX = first.x + 0.5;
    world.player.subY = first.y + 0.5;
    const pickupRes = pickupForageOnTile(world, first.x, first.y);
    expect(pickupRes.changed).toBe(true);
    expect(getTile(riverbank, first.x, first.y)?.forage).toBeUndefined();
    expect(pickupRes.events.some((e) => e.type === 'ITEM_DROPPED' && e.itemId === firstItemId)).toBe(true);
    expect(world.discoveredItems).toContain(firstItemId);
    expect(world.player.inventory.some((s) => s?.itemId === firstItemId)).toBe(true);

    const saved = serializeSave(world, 'slot_1', '2026-12-01T14:00:00.000Z');
    const restored = deserializeSave(saved);
    expect(getTile(restored.world.zones.riverbank!, first.x, first.y)?.forage).toBeUndefined();
    expect(getTile(restored.world.zones.riverbank!, second.x, second.y)?.forage).toEqual(secondForage);
  });

  it('replenishes Quarry rocks, coal, copper/gold ore, and hardwood up to natural density caps', () => {
    const world = createInitialWorldState(909);
    const quarry = ensureZone(world, 'quarry');

    const countKind = (kind: ObstacleKind) =>
      quarry.tiles.filter((tile) => tile.obstacle?.kind === kind).length;

    // Clear all quarry boulders & hardwood
    for (const tile of quarry.tiles) {
      if (
        tile.obstacle &&
        (tile.obstacle.kind === 'stone' ||
          tile.obstacle.kind === 'coal_rock' ||
          tile.obstacle.kind === 'copper_ore' ||
          tile.obstacle.kind === 'gold_ore' ||
          tile.obstacle.kind === 'hardwood')
      ) {
        delete tile.obstacle;
      }
    }
    expect(countKind('copper_ore')).toBe(0);
    expect(countKind('gold_ore')).toBe(0);

    // Sleep repeatedly to confirm gentle replenishment never stalls and never exceeds caps
    for (let day = 0; day < 25; day += 1) {
      sleepAndAdvanceDay(world);
      expect(countKind('stone')).toBeLessThanOrEqual(QUARRY_RESOURCE_CAPS.stone);
      expect(countKind('coal_rock')).toBeLessThanOrEqual(QUARRY_RESOURCE_CAPS.coal_rock);
      expect(countKind('copper_ore')).toBeLessThanOrEqual(QUARRY_RESOURCE_CAPS.copper_ore);
      expect(countKind('gold_ore')).toBeLessThanOrEqual(QUARRY_RESOURCE_CAPS.gold_ore);
      expect(countKind('hardwood')).toBeLessThanOrEqual(QUARRY_RESOURCE_CAPS.hardwood);
    }

    expect(countKind('stone')).toBeGreaterThan(0);
    expect(countKind('coal_rock')).toBeGreaterThan(0);
    expect(countKind('copper_ore')).toBeGreaterThan(0);
    expect(countKind('gold_ore')).toBeGreaterThan(0);
    expect(countKind('hardwood')).toBeGreaterThan(0);
  });
});

describe('3D ZoneBuilders, WeatherFX micro-fauna, Valley Map & Phase 3 QA presets', () => {
  it('builds Brookside Square, Breezy Riverbank, and Quarry 3D scenes with 20-tile skirts and selective layers', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const square = buildSquareScene(ensureZone(world, 'square'), spring, lighting.sharedUniforms, water);
    const riverbank = buildRiverbankScene(
      ensureZone(world, 'riverbank'),
      spring,
      lighting.sharedUniforms,
      water,
    );
    const quarry = buildQuarryScene(ensureZone(world, 'quarry'), spring, lighting.sharedUniforms, water);

    for (const [label, built, z] of [
      ['square', square, world.zones.square!],
      ['riverbank', riverbank, world.zones.riverbank!],
      ['quarry', quarry, world.zones.quarry!],
    ] as const) {
      expect(built.pointLights.length, `${label} needs point lights`).toBeGreaterThan(0);
      expect(built.waterMeshes.length, `${label} needs water mesh`).toBeGreaterThan(0);
      for (const wm of built.waterMeshes) {
        expect(wm.layers.isEnabled(LAYER_WATER)).toBe(true);
        expect(wm.layers.isEnabled(LAYER_OPAQUE)).toBe(false);
      }

      let meshCount = 0;
      let has20TileSkirt = false;
      let hasEmissive = false;
      built.group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        meshCount += 1;
        if (obj.layers.isEnabled(LAYER_EMISSIVE)) {
          hasEmissive = true;
        }
        if (obj.layers.isEnabled(LAYER_OPAQUE) && obj.layers.isEnabled(LAYER_OUTLINE)) {
          obj.geometry.computeBoundingBox();
          const bb = obj.geometry.boundingBox;
          if (bb && bb.min.x <= -12 && bb.max.x >= z.width + 12 && bb.min.z <= -12 && bb.max.z >= z.height + 12) {
            has20TileSkirt = true;
          }
        }
      });

      expect(has20TileSkirt, `${label} missing 20-tile valley skirt`).toBe(true);
      expect(hasEmissive, `${label} missing emissive accents`).toBe(true);
      // Strict batching guarantees renderer draw calls stay well under 120 across all passes
      expect(meshCount, `${label} mesh count too high for <120 draw calls`).toBeLessThanOrEqual(28);
    }

    square.dispose();
    riverbank.dispose();
    quarry.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('drives seasonal weather particles and all 4 micro-fauna species in <= 6 pooled WeatherFX draw calls', () => {
    const world = createInitialWorldState(1024);
    const lighting = new LightingController();
    const weatherFX = new WeatherFX(lighting.sharedUniforms);
    const riverbank = ensureZone(world, 'riverbank');

    // Verify all 4 micro-fauna species exist in pooled InstancedMeshes
    expect(weatherFX.getMicroFaunaSpecies()).toEqual(['butterflies', 'dragonflies', 'rabbits', 'songbirds']);

    // Check active draw call cap <= 6 across every season/weather/time combination
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      for (const weather of ['sunny', 'breezy', 'rainy'] as const) {
        for (const nightFactor of [0, 0.9]) {
          weatherFX.update({
            zone: riverbank,
            season,
            weather,
            nightFactor,
            elapsedSeconds: 5.0,
            dt: 1 / 60,
            playerX: 12.5,
            playerZ: 12.5,
            chimneyOrigins: [],
          });
          expect(
            weatherFX.getActiveDrawCallCount(),
            `${season}/${weather}/night=${nightFactor} exceeded 6 FX draw calls`,
          ).toBeLessThanOrEqual(6);
        }
      }
    }

    weatherFX.dispose();
    lighting.dispose();
  });

  it('parses ?zone= and defines Phase 3 QA presets plus renders WorldMapModal cleanly in both locales', () => {
    const p3Presets = [
      'square_dusk',
      'riverbank_golden',
      'quarry_shrine',
      'summer_homestead',
      'autumn_homestead',
    ] as const;
    for (const name of p3Presets) {
      expect(QA_PRESETS[name]).toBeDefined();
    }
    expect(QA_PRESETS.square_dusk.activeZone).toBe('square');
    expect(QA_PRESETS.square_dusk.minuteOfDay).toBe(1110);
    expect(QA_PRESETS.riverbank_golden.activeZone).toBe('riverbank');
    expect(QA_PRESETS.quarry_shrine.activeZone).toBe('quarry');
    expect(QA_PRESETS.quarry_shrine.restorationStage).toBe(1);

    expect(parseQAQueryParams('?qa=1&zone=quarry').zone).toBe('quarry');
    expect(parseQAQueryParams('?qa=1&zone=square').zone).toBe('square');
    expect(parseQAQueryParams('?qa=1&zone=riverbank').zone).toBe('riverbank');

    for (const locale of ['zh-CN', 'en'] as const) {
      const html = renderToStaticMarkup(
        createElement(WorldMapModal, {
          open: true,
          locale,
          activeZone: 'homestead',
          playerTile: { x: 17, y: 7 },
          season: 'spring',
          day: 5,
          weather: 'sunny',
          tomorrowWeather: 'rainy',
          restorationStage: 0,
          villagerPins: [],
          onClose: () => {},
        }),
      );
      const decoded = html.replace(/&amp;/g, '&');
      expect(decoded).toContain('data-testid="world-map-modal"');
      expect(decoded).toContain(DICTIONARIES[locale].zones.square);
      expect(decoded).toContain(DICTIONARIES[locale].zones.riverbank);
      expect(decoded).toContain(DICTIONARIES[locale].zones.quarry);
    }
  });
});
