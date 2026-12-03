import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALMANAC_BY_CATEGORY, ALMANAC_ENTRIES } from '../content/almanac';
import {
  CURIOS,
  CURIO_IDS,
  CURIO_LIST,
  CURIO_MILESTONES,
  DRIFT_NOTES,
  DRIFT_NOTE_LIST,
  VALLEY_ARCHIVIST_THRESHOLD,
  getCurioDef,
  getDriftNoteDef,
} from '../content/curios';
import { ITEMS, ITEM_LIST, getItemDef } from '../content/items';
import { resolvePreserveJarRecipe } from '../content/recipes';
import { SQUARE_ZONE } from '../content/zones/square';
import { DICTIONARIES, translateKey } from '../i18n';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { DiscoveryRenderer } from '../render/DiscoveryRenderer';
import { LightingController } from '../render/LightingController';
import { buildHomesteadScene } from '../render/MeshFactory';
import { PixelTextures } from '../render/PixelTextures';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildQuarryScene, buildRiverbankScene, buildSquareScene } from '../render/ZoneBuilders';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import {
  AFTERNOON_DIG_SPOT_MINUTE,
  NIGHT_FORAGE_ITEMS,
  NIGHT_FORAGE_MINUTE,
  claimCurioMilestone,
  donateCurioToDisplay,
  excavateDigSpot,
  isNightGlowForageItemId,
  refreshTimedWorldDiscoveries,
} from '../sim/curios';
import { sleepAndAdvanceDay } from '../sim/economy';
import { SEASONAL_FORAGEABLES, pickupForageOnTile } from '../sim/foraging';
import { createInitialWorldState, ensureZone, getTile, isWalkable } from '../sim/grid';
import { countTotalItem } from '../sim/crafting';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import { restOnBench } from '../sim/rest';
import { SAVE_SCHEMA_VERSION, deserializeSave, serializeSave } from '../sim/save';
import { createCalendarState } from '../sim/time';
import { useToolOnFootprint } from '../sim/tools';
import { CurioDisplayModal } from '../ui/CurioDisplayModal';
import { DialogueBox } from '../ui/DialogueBox';
import { ItemIcon, hasDedicatedItemIcon } from '../ui/ItemIcon';
import { JournalModal } from '../ui/JournalModal';

describe('M15-C: Curios, Drift Notes & Night Glow Forage content + Almanac + Icons', () => {
  it('registers 8 curios, 6 bilingual drift notes, 4 milestones, and 2 night glow forageables', () => {
    expect(CURIO_LIST).toHaveLength(8);
    expect(CURIO_IDS).toHaveLength(8);
    expect(DRIFT_NOTE_LIST).toHaveLength(6);
    expect(CURIO_MILESTONES).toHaveLength(4);
    expect(VALLEY_ARCHIVIST_THRESHOLD).toBe(8);
    expect(NIGHT_FORAGE_ITEMS).toEqual(['mooncap_mushroom', 'star_dew_herb']);

    const expectedSellPrices: Record<string, number> = {
      old_brass_coin: 45,
      painted_glaze_shard: 55,
      sea_tumbled_glass: 50,
      pine_resin_amber: 75,
      fossilized_fern: 70,
      sun_bleached_shell: 40,
      millstone_fragment: 80,
      starlight_prism: 120,
    };

    for (const curioId of CURIO_IDS) {
      const def = getCurioDef(curioId);
      expect(def).toBeDefined();
      expect(CURIOS[curioId]).toEqual(def);
      expect(def!.sellPrice).toBe(expectedSellPrices[curioId]);

      const item = getItemDef(curioId);
      expect(item, `missing item ${curioId}`).toBeDefined();
      expect(item!.sellable).toBe(true);
      expect(item!.stackable).toBe(true);
      expect(item!.sellPrice).toBe(expectedSellPrices[curioId]);
      expect(hasDedicatedItemIcon(curioId), `missing pixel icon for ${curioId}`).toBe(true);

      const svg = renderToStaticMarkup(createElement(ItemIcon, { itemId: curioId, size: 24 }));
      expect(svg).toContain('shape-rendering="crispEdges"');

      for (const locale of ['zh-CN', 'en'] as const) {
        expect(translateKey(locale, item!.nameKey)).not.toBe(item!.nameKey);
        const entry = ALMANAC_BY_CATEGORY.forage_minerals.find((e) => e.id === curioId);
        expect(entry, `missing Almanac entry for ${curioId}`).toBeDefined();
        expect(translateKey(locale, entry!.sourceKey)).not.toBe(entry!.sourceKey);
      }
    }

    for (const note of DRIFT_NOTE_LIST) {
      expect(DRIFT_NOTES[note.id]).toEqual(note);
      expect(getDriftNoteDef(note.id)).toEqual(note);
      for (const locale of ['zh-CN', 'en'] as const) {
        expect(translateKey(locale, note.titleKey)).not.toBe(note.titleKey);
        expect(translateKey(locale, note.bodyKey)).not.toBe(note.bodyKey);
      }
    }

    expect(ITEMS.mooncap_mushroom).toMatchObject({
      category: 'forage',
      sellable: true,
      sellPrice: 60,
      edibleStamina: 30,
      stackable: true,
    });
    expect(ITEMS.star_dew_herb).toMatchObject({
      category: 'forage',
      sellable: true,
      sellPrice: 70,
      edibleStamina: 25,
      stackable: true,
    });

    for (const nightId of NIGHT_FORAGE_ITEMS) {
      expect(isNightGlowForageItemId(nightId)).toBe(true);
      expect(hasDedicatedItemIcon(nightId), `missing pixel icon for ${nightId}`).toBe(true);
      expect(resolvePreserveJarRecipe(nightId)).not.toBeNull();
      const entry = ALMANAC_BY_CATEGORY.forage_minerals.find((e) => e.id === nightId);
      expect(entry).toBeDefined();
      expect(entry!.minMinute).toBe(1140);
      expect(entry!.maxMinute).toBe(1440);
      expect(entry!.seasons).toHaveLength(4);
      for (const locale of ['zh-CN', 'en'] as const) {
        expect(translateKey(locale, entry!.item.nameKey)).not.toBe(entry!.item.nameKey);
        expect(translateKey(locale, entry!.sourceKey)).not.toBe(entry!.sourceKey);
      }
    }

    expect(isNightGlowForageItemId('wild_daffodil')).toBe(false);
    expect(ITEM_LIST.length).toBeGreaterThanOrEqual(135);
    expect(ALMANAC_ENTRIES.length).toBeGreaterThanOrEqual(96);
  });
});

describe('M15-C: Timed Afternoon Dig Spots (11:00), Rainy Bonus, Night Glow Forage (19:00) & Sleep Cleanup', () => {
  it('spawns zero timed discoveries before 11:00, spawns deterministic afternoon spots at 11:00 with rainy bonus, and blooms night glow forage at 19:00', () => {
    expect(AFTERNOON_DIG_SPOT_MINUTE).toBe(660);
    expect(NIGHT_FORAGE_MINUTE).toBe(1140);

    const morningWorld = createInitialWorldState(1024);
    morningWorld.calendar = createCalendarState(1, 'spring', 2, 659);
    expect(refreshTimedWorldDiscoveries(morningWorld)).toEqual([]);
    expect(morningWorld.zones.homestead.tiles.some((t) => t.digSpot !== undefined)).toBe(false);

    const sunnyWorld = createInitialWorldState(1024);
    sunnyWorld.calendar = createCalendarState(1, 'spring', 2, 660);
    sunnyWorld.weather = 'sunny';
    sunnyWorld.restorationStage = 1;
    const afternoonEvents = refreshTimedWorldDiscoveries(sunnyWorld);
    expect(afternoonEvents.some((e) => e.type === 'AFTERNOON_SPOTS_APPEARED')).toBe(true);
    expect(sunnyWorld.afternoonSpotsSpawnedDay).toBe(sunnyWorld.calendar.totalDay);

    const hsSpots = sunnyWorld.zones.homestead.tiles.filter((t) => t.digSpot !== undefined);
    const rbSpotsSunny = sunnyWorld.zones.riverbank!.tiles.filter((t) => t.digSpot !== undefined);
    const qrSpots = sunnyWorld.zones.quarry!.tiles.filter((t) => t.digSpot !== undefined);

    expect(hsSpots.length).toBeGreaterThanOrEqual(2);
    expect(hsSpots.length).toBeLessThanOrEqual(3);
    expect(rbSpotsSunny.length).toBeGreaterThanOrEqual(3);
    expect(rbSpotsSunny.length).toBeLessThanOrEqual(4);
    expect(rbSpotsSunny.some((t) => t.digSpot?.kind === 'driftwood')).toBe(true);
    expect(qrSpots.length).toBeGreaterThanOrEqual(2);
    expect(qrSpots.length).toBeLessThanOrEqual(3);

    // Idempotent within the same day
    expect(refreshTimedWorldDiscoveries(sunnyWorld)).toEqual([]);

    // Rainy day guarantees +1 bonus spot in Riverbank
    const rainyWorld = createInitialWorldState(1024);
    rainyWorld.calendar = createCalendarState(1, 'spring', 2, 660);
    rainyWorld.weather = 'rainy';
    rainyWorld.restorationStage = 1;
    refreshTimedWorldDiscoveries(rainyWorld);
    const rbSpotsRainy = rainyWorld.zones.riverbank!.tiles.filter((t) => t.digSpot !== undefined);
    expect(rbSpotsRainy.length).toBe(rbSpotsSunny.length + 1);

    // Night glow blooms after 19:00 (1140)
    sunnyWorld.calendar = createCalendarState(1, 'spring', 2, 1140);
    const nightEvents = refreshTimedWorldDiscoveries(sunnyWorld);
    expect(nightEvents.some((e) => e.type === 'NIGHT_FORAGE_BLOOMED')).toBe(true);
    expect(sunnyWorld.nightForageSpawnedDay).toBe(sunnyWorld.calendar.totalDay);

    const countNightGlow = (zoneId: 'homestead' | 'riverbank' | 'quarry') =>
      sunnyWorld.zones[zoneId]!.tiles.filter(
        (t) => t.forage && isNightGlowForageItemId(t.forage.itemId),
      );
    expect(countNightGlow('homestead').length).toBeGreaterThanOrEqual(2);
    expect(countNightGlow('homestead').length).toBeLessThanOrEqual(3);
    expect(countNightGlow('riverbank').length).toBeGreaterThanOrEqual(2);
    expect(countNightGlow('riverbank').length).toBeLessThanOrEqual(3);
    expect(countNightGlow('quarry').length).toBeGreaterThanOrEqual(2);
    expect(countNightGlow('quarry').length).toBeLessThanOrEqual(3);

    // Sleeping to next morning clears uncollected dig spots and uncollected night glow forageables
    sleepAndAdvanceDay(sunnyWorld, false);
    expect(sunnyWorld.calendar.minuteOfDay).toBe(360);
    expect(sunnyWorld.zones.homestead.tiles.some((t) => t.digSpot !== undefined)).toBe(false);
    expect(sunnyWorld.zones.riverbank!.tiles.some((t) => t.digSpot !== undefined)).toBe(false);
    expect(sunnyWorld.zones.quarry!.tiles.some((t) => t.digSpot !== undefined)).toBe(false);
    expect(countNightGlow('homestead')).toHaveLength(0);
    expect(countNightGlow('riverbank')).toHaveLength(0);
    expect(countNightGlow('quarry')).toHaveLength(0);

    // Morning regeneration only keeps seasonal daytime forageables
    const springAllowed = new Set<string>(SEASONAL_FORAGEABLES.spring);
    for (const z of [sunnyWorld.zones.homestead, sunnyWorld.zones.riverbank!, sunnyWorld.zones.quarry!]) {
      for (const t of z.tiles) {
        if (t.forage) {
          expect(springAllowed.has(t.forage.itemId)).toBe(true);
        }
      }
    }
  });

  it('triggers afternoon & night discoveries when bench resting crosses 11:00 or 19:00 without overwriting crops or props', () => {
    const world = createInitialWorldState(2026);
    const homestead = world.zones.homestead;
    const cropTile = getTile(homestead, 12, 12)!;
    delete cropTile.obstacle;
    cropTile.tilled = true;
    cropTile.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };

    // 10:00 -> +120m bench rest crosses 11:00 into 12:00
    world.calendar = createCalendarState(1, 'spring', 3, 600);
    const rest1 = restOnBench(world);
    expect(rest1.changed).toBe(true);
    expect(world.calendar.minuteOfDay).toBe(720);
    expect(rest1.events.some((e) => e.type === 'AFTERNOON_SPOTS_APPEARED')).toBe(true);

    // Crop tile must remain unharmed
    expect(getTile(homestead, 12, 12)?.crop?.id).toBe('turnip');
    expect(getTile(homestead, 12, 12)?.digSpot).toBeUndefined();

    // 18:00 -> +120m bench rest crosses 19:00 into 20:00
    world.calendar = createCalendarState(1, 'spring', 3, 1080);
    const rest2 = restOnBench(world);
    expect(rest2.changed).toBe(true);
    expect(world.calendar.minuteOfDay).toBe(1200);
    expect(rest2.events.some((e) => e.type === 'NIGHT_FORAGE_BLOOMED')).toBe(true);
  });
});

describe('M15-C: Excavating Dig Spots via Hoe & Interact, Drift Note deduplication, and Curio Display Milestones', () => {
  it('excavates sparkle_soil via Hoe (1 stamina) without tilling tile, excavates driftwood at 0 stamina, and deduplicates Drift Notes', () => {
    const world = createInitialWorldState(1024);
    const hs = world.zones.homestead;
    const soilTile = getTile(hs, 12, 12)!;
    delete soilTile.obstacle;
    delete soilTile.forage;
    soilTile.tilled = false;
    soilTile.ground = 'grass';
    soilTile.digSpot = {
      kind: 'sparkle_soil',
      itemId: 'old_brass_coin',
      noteId: 'bram_bridge_blueprint',
    };

    const driftwoodTile = getTile(hs, 13, 12)!;
    delete driftwoodTile.obstacle;
    delete driftwoodTile.forage;
    driftwoodTile.tilled = false;
    driftwoodTile.ground = 'grass';
    driftwoodTile.digSpot = {
      kind: 'driftwood',
      itemId: 'sea_tumbled_glass',
      noteId: 'bram_bridge_blueprint',
    };

    const plainTile = getTile(hs, 14, 12)!;
    delete plainTile.obstacle;
    delete plainTile.forage;
    plainTile.tilled = false;
    plainTile.ground = 'grass';

    world.player.x = 12;
    world.player.y = 11;
    world.player.subX = 12.5;
    world.player.subY = 11.5;
    world.player.stamina = 100;
    selectHotbarSlot(world.player, 0); // Hoe

    const hoeDigRes = useToolOnFootprint(world, 12, 12);
    expect(hoeDigRes.changed).toBe(true);
    expect(world.player.stamina).toBe(99);
    expect(getTile(hs, 12, 12)?.digSpot).toBeUndefined();
    expect(getTile(hs, 12, 12)?.tilled).toBe(false);
    expect(countTotalItem(world.player.inventory, 'old_brass_coin')).toBe(1);
    expect(world.curioDisplay?.discoveredNotes).toEqual(['bram_bridge_blueprint']);
    expect(hoeDigRes.events.some((e) => e.type === 'DIG_SPOT_FOUND' && e.itemId === 'old_brass_coin')).toBe(true);
    expect(hoeDigRes.events.some((e) => e.type === 'DRIFT_NOTE_FOUND' && e.noteId === 'bram_bridge_blueprint')).toBe(true);

    // Excavating driftwood via interact costs 0 stamina and does not duplicate already-discovered noteId
    const handDriftRes = excavateDigSpot(world, 13, 12, 'interact');
    expect(handDriftRes.changed).toBe(true);
    expect(world.player.stamina).toBe(99);
    expect(getTile(hs, 13, 12)?.digSpot).toBeUndefined();
    expect(countTotalItem(world.player.inventory, 'sea_tumbled_glass')).toBe(1);
    expect(world.curioDisplay?.discoveredNotes).toEqual(['bram_bridge_blueprint']);
    expect(handDriftRes.events.some((e) => e.type === 'DRIFT_NOTE_FOUND')).toBe(false);

    // Normal Hoe tilling on plain tile remains unchanged (costs 2 stamina)
    const normalTillRes = useToolOnFootprint(world, 14, 12);
    expect(normalTillRes.changed).toBe(true);
    expect(getTile(hs, 14, 12)?.tilled).toBe(true);
    expect(world.player.stamina).toBe(97);

    // Night forage pickup works and discovers item
    const nightTile = getTile(hs, 14, 11)!;
    delete nightTile.obstacle;
    nightTile.forage = { itemId: 'mooncap_mushroom', quality: 1 };
    const nightPickRes = pickupForageOnTile(world, 14, 11);
    expect(nightPickRes.changed).toBe(true);
    expect(countTotalItem(world.player.inventory, 'mooncap_mushroom')).toBe(1);
    expect(world.discoveredItems).toContain('mooncap_mushroom');
    expect(world.discoveredStarItems).toContain('mooncap_mushroom');
  });

  it('handles Curio Display donations, duplicate guard, and all 4 milestones with permanent maxStamina increases', () => {
    const world = createInitialWorldState(1024);
    world.player.gold = 0;
    world.player.maxStamina = 100;
    world.player.stamina = 80;

    for (const id of CURIO_IDS) {
      addItemToInventory(world.player.inventory, id, 2, 0);
    }

    // Donate #1
    const d1 = donateCurioToDisplay(world, 'old_brass_coin');
    expect(d1.changed).toBe(true);
    expect(countTotalItem(world.player.inventory, 'old_brass_coin')).toBe(1);
    expect(world.curioDisplay?.donatedCurios).toEqual(['old_brass_coin']);
    expect(world.player.gold).toBe(0);

    // Reject duplicate donation
    const dup = donateCurioToDisplay(world, 'old_brass_coin');
    expect(dup.changed).toBe(false);
    expect(countTotalItem(world.player.inventory, 'old_brass_coin')).toBe(1);

    // Donate #2 -> Milestone 2 (150g + 3 seed_tulip)
    const d2 = donateCurioToDisplay(world, 'painted_glaze_shard');
    expect(d2.changed).toBe(true);
    expect(world.player.gold).toBe(150);
    expect(countTotalItem(world.player.inventory, 'seed_tulip')).toBe(3);
    expect(world.curioDisplay?.claimedMilestones).toContain(2);
    expect(claimCurioMilestone(world, 2).changed).toBe(false);

    // Donate #3 & #4 -> Milestone 4 (+300g, +10 maxStamina)
    expect(donateCurioToDisplay(world, 'sea_tumbled_glass').changed).toBe(true);
    expect(donateCurioToDisplay(world, 'pine_resin_amber').changed).toBe(true);
    expect(world.player.gold).toBe(450);
    expect(world.player.maxStamina).toBe(110);
    expect(world.player.stamina).toBe(90);
    expect(world.curioDisplay?.claimedMilestones).toContain(4);

    // Donate #5 & #6 -> Milestone 6 (+500g, +2 firefly_jar)
    expect(donateCurioToDisplay(world, 'fossilized_fern').changed).toBe(true);
    expect(donateCurioToDisplay(world, 'sun_bleached_shell').changed).toBe(true);
    expect(world.player.gold).toBe(950);
    expect(countTotalItem(world.player.inventory, 'firefly_jar')).toBe(2);
    expect(world.curioDisplay?.claimedMilestones).toContain(6);

    // Donate #7 & #8 -> Milestone 8 (+1000g, +15 maxStamina, Archivist complete)
    expect(donateCurioToDisplay(world, 'millstone_fragment').changed).toBe(true);
    const d8 = donateCurioToDisplay(world, 'starlight_prism');
    expect(d8.changed).toBe(true);
    expect(world.player.gold).toBe(1950);
    expect(world.player.maxStamina).toBe(125);
    expect(world.player.stamina).toBe(105);
    expect(world.curioDisplay?.claimedMilestones).toEqual([2, 4, 6, 8]);
    expect(world.curioDisplay?.donatedCurios).toHaveLength(8);
  });
});

describe('M15-C: Legacy save reconciliation, CurioDisplayModal UI, Audio SFX & 3D Batch Budgets', () => {
  it('places curio_display at (21, 19) in Square cleanly and reconciles legacy v1 saves without bumping SAVE_SCHEMA_VERSION', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(1);
    const cabinet = SQUARE_ZONE.props.find((p) => p.kind === 'curio_display');
    expect(cabinet).toEqual({
      id: 'square_curio_display',
      kind: 'curio_display',
      x: 21,
      y: 19,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.curioDisplay',
    });

    const world = createInitialWorldState(1024);
    const square = ensureZone(world, 'square');
    expect(isWalkable(square, 21, 19)).toBe(false);
    expect(isWalkable(square, 20, 19)).toBe(true);
    expect(isWalkable(square, 22, 19)).toBe(true);
    expect(isWalkable(square, 21, 18)).toBe(true);
    expect(isWalkable(square, 21, 20)).toBe(true);

    // Mid-day digSpot + curioDisplay save round-trip
    world.calendar = createCalendarState(1, 'spring', 4, 720);
    refreshTimedWorldDiscoveries(world);
    addItemToInventory(world.player.inventory, 'old_brass_coin', 1, 0);
    donateCurioToDisplay(world, 'old_brass_coin');
    world.curioDisplay!.discoveredNotes.push('oren_windmill_sails');

    const raw = serializeSave(world, 'slot_curio', '2026-12-03T12:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world).toEqual(world);

    // Legacy v1 save missing curio_display prop, curioDisplay state, and spawn day markers
    const legacy = JSON.parse(raw) as {
      world: Record<string, unknown> & {
        zones: { square: { props: Array<{ kind: string }> } };
      };
    };
    legacy.world.zones.square.props = legacy.world.zones.square.props.filter(
      (p) => p.kind !== 'curio_display',
    );
    delete legacy.world.curioDisplay;
    delete legacy.world.afternoonSpotsSpawnedDay;
    delete legacy.world.nightForageSpawnedDay;

    const migrated = deserializeSave(JSON.stringify(legacy));
    expect(migrated.schemaVersion).toBe(1);
    expect(
      migrated.world.zones.square!.props.filter((p) => p.kind === 'curio_display'),
    ).toHaveLength(1);
    expect(migrated.world.curioDisplay).toEqual({
      donatedCurios: [],
      claimedMilestones: [],
      discoveredNotes: [],
    });
  });

  it('renders CurioDisplayModal, Oren Dialogue shortcut, and Journal Archivist badge in zh-CN and en', () => {
    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'old_brass_coin', 1, 0);
    world.curioDisplay = {
      donatedCurios: [...CURIO_IDS],
      claimedMilestones: [2, 4, 6, 8],
      discoveredNotes: ['bram_bridge_blueprint', 'oren_windmill_sails'],
    };

    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].landmarks.curioDisplay.trim().length).toBeGreaterThan(0);

      const modalHtml = renderToStaticMarkup(
        createElement(CurioDisplayModal, {
          open: true,
          locale,
          inventory: world.player.inventory,
          curioDisplay: world.curioDisplay,
          onDonateCurio: () => {},
          onClose: () => {},
        }),
      );
      expect(modalHtml).toContain('data-testid="curio-display-modal"');
      expect(modalHtml).toContain(translateKey(locale, DRIFT_NOTES.bram_bridge_blueprint.titleKey));
      expect(modalHtml).toContain(translateKey(locale, DICTIONARIES[locale] ? 'curioDisplay.archivistBadge' : 'curioDisplay.archivistBadge'));

      const orenDialogueHtml = renderToStaticMarkup(
        createElement(DialogueBox, {
          open: true,
          locale,
          npcId: 'oren',
          expression: 'happy',
          text: 'Hello',
          friendshipPoints: 100,
          giftableItem: null,
          giftedToday: false,
          curioDisplayShortcut: true,
          onOpenCurioDisplay: () => {},
          onAdvanceOrClose: () => {},
          onGiftHeldItem: () => {},
          onDeliverQuest: () => {},
          onClose: () => {},
        }),
      );
      expect(orenDialogueHtml).toContain('data-testid="dialogue-open-curio-display-btn"');

      const journalHtml = renderToStaticMarkup(
        createElement(JournalModal, {
          open: true,
          tab: 'mastery',
          locale,
          gold: 100,
          inventory: world.player.inventory,
          toolTiers: world.player.toolTiers,
          discoveredItems: [],
          discoveredStarItems: [],
          restorationStage: 0,
          coopBuilt: false,
          coopChickens: [],
          coopHayInTrough: 0,
          coopNestEggsCount: 0,
          windmill: world.windmill,
          shrineOfferings: world.shrineOfferings,
          seenHeartEvents: [],
          unlockedRecipes: [],
          npcFriendships: {
            mina: { id: 'mina', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
            bram: { id: 'bram', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
            sora: { id: 'sora', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
            oren: { id: 'oren', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
          },
          curioDisplay: world.curioDisplay,
          onSetTab: () => {},
          onClose: () => {},
          onSwapInventorySlots: () => {},
          onCraftItem: () => {},
          onStartHeartEvent: () => {},
          onPlayUiClick: () => {},
        }),
      );
      expect(journalHtml).toContain('data-testid="journal-archivist-badge"');
    }
  });

  it('batches curio_display, digSpot markers, and glowing night forageables within < 120 draw calls and <= 150k triangles', () => {
    const world = createInitialWorldState(1024);
    world.restorationStage = 1;
    world.calendar = createCalendarState(1, 'spring', 2, 1140);
    refreshTimedWorldDiscoveries(world);

    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const hs = buildHomesteadScene(world.zones.homestead, spring, lighting.sharedUniforms, water);
    const sq = buildSquareScene(ensureZone(world, 'square'), spring, lighting.sharedUniforms, water);
    const rb = buildRiverbankScene(ensureZone(world, 'riverbank'), spring, lighting.sharedUniforms, water);
    const qr = buildQuarryScene(ensureZone(world, 'quarry'), spring, lighting.sharedUniforms, water);

    const discovery = new DiscoveryRenderer(lighting.sharedUniforms);
    discovery.syncFromZone(world.zones.riverbank!);
    discovery.update(1.5, 0.9);

    expect(discovery.getDigSpotCount()).toBeGreaterThanOrEqual(3);
    expect(discovery.getNightGlowCount()).toBeGreaterThanOrEqual(2);
    expect(discovery.getMeshCount()).toBeLessThanOrEqual(6);

    let hasEmissiveNightHalo = false;
    discovery.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.layers.isEnabled(LAYER_EMISSIVE) && obj.visible) {
        hasEmissiveNightHalo = true;
      }
    });
    expect(hasEmissiveNightHalo).toBe(true);

    const measurePassBudget = (root: THREE.Object3D): { drawCalls: number; triangles: number } => {
      let drawCalls = 0;
      let triangles = 0;
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
        let p = obj.parent;
        while (p) {
          if (!p.visible) return;
          p = p.parent;
        }
        const index = obj.geometry.getIndex();
        const pos = obj.geometry.getAttribute('position');
        const baseTris = index ? index.count / 3 : pos ? pos.count / 3 : 0;
        const count = obj instanceof THREE.InstancedMesh ? obj.count : 1;
        const tris = baseTris * count;
        if (obj.layers.isEnabled(LAYER_OPAQUE)) {
          drawCalls += 1;
          triangles += tris;
        }
        if (obj.layers.isEnabled(LAYER_OUTLINE)) {
          drawCalls += 1;
          triangles += tris;
        }
        if (obj.layers.isEnabled(LAYER_EMISSIVE)) {
          drawCalls += 1;
        }
        if (obj.layers.isEnabled(LAYER_WATER)) {
          drawCalls += 1;
          triangles += tris;
        }
        if (obj.layers.isEnabled(LAYER_FX)) {
          drawCalls += 1;
          triangles += tris;
        }
        if (obj.castShadow) {
          drawCalls += 1;
          if (obj.layers.isEnabled(LAYER_OPAQUE)) triangles += tris;
        }
      });
      return { drawCalls, triangles };
    };

    for (const [label, zoneState, built] of [
      ['homestead', world.zones.homestead, hs],
      ['square', ensureZone(world, 'square'), sq],
      ['riverbank', ensureZone(world, 'riverbank'), rb],
      ['quarry', ensureZone(world, 'quarry'), qr],
    ] as const) {
      discovery.syncFromZone(zoneState);
      discovery.update(1.5, 0.9);
      const zoneStats = measurePassBudget(built.group);
      const discoveryStats = measurePassBudget(discovery.group);
      const totalDrawCalls = zoneStats.drawCalls + discoveryStats.drawCalls;
      const totalTriangles = zoneStats.triangles + discoveryStats.triangles;

      if (label === 'square') {
        const propsMesh = built.group.getObjectByName('square_props');
        expect(propsMesh).toBeInstanceOf(THREE.Mesh);
        expect(propsMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
        expect(propsMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(true);
      }

      expect(totalDrawCalls, `${label} drawCalls`).toBeLessThan(120);
      expect(totalTriangles, `${label} triangles`).toBeLessThanOrEqual(150_000);
    }

    const audio = new AudioEngine();
    const foley = new FoleySynth(audio);
    foley.handleSimEvents([
      { type: 'DIG_SPOT_FOUND', zone: 'riverbank', x: 5, y: 12, kind: 'driftwood', itemId: 'sea_tumbled_glass' },
    ]);
    expect(foley.getLastPlayedSound()).toBeTruthy();
    foley.handleSimEvents([
      { type: 'NIGHT_FORAGE_BLOOMED', zone: 'homestead', count: 6 },
    ]);
    expect(foley.getLastPlayedSound()).toBeTruthy();

    audio.dispose();
    discovery.dispose();
    qr.dispose();
    rb.dispose();
    sq.dispose();
    hs.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });
});
