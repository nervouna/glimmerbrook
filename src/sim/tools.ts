import { gardenHint } from './garden';
import { CROP_LIST } from '../content/crops';
import { getItemDef, type ToolKind } from '../content/items';
import { tryRevealCavernLadder } from './cavern';
import { pickupEmptyPlaceable } from './crafting';
import { excavateDigSpot } from './curios';
import { triggerPassOutIfNeeded } from './economy';
import type { RockKind, SimActionResult, SimEvent } from './events';
import { harvestCropOnTile } from './farming';
import { getActiveZone, getTile, isBlockedByProp, isWithinTileReach } from './grid';
import { deliverDropToPlayer, getSelectedItem } from './inventory';
import { createRng, hashSeed } from './rng';
import { TOOL_STAMINA_COST, getEffectiveToolStaminaCost } from './stamina';
import {
  type Direction,
  type PlaceableState,
  type PlayerState,
  type ToolTier,
  WATERING_CAN_CAPACITY,
  type WorldState,
  type ZoneState,
} from './state';

export { TOOL_STAMINA_COST, WATERING_CAN_CAPACITY };
export const MAX_TOOL_REACH = 2.25;

export function getWateringCanCapacity(tier: ToolTier): number {
  return WATERING_CAN_CAPACITY[tier];
}

export function isWithinToolReach(
  player: Pick<PlayerState, 'x' | 'y' | 'subX' | 'subY'>,
  tileX: number,
  tileY: number,
  maxReach = MAX_TOOL_REACH,
): boolean {
  return isWithinTileReach(player, tileX, tileY, maxReach);
}

const DIRECTION_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  north: { dx: 0, dy: -1 },
  south: { dx: 0, dy: 1 },
  east: { dx: 1, dy: 0 },
  west: { dx: -1, dy: 0 },
};

export function getFacingTile(player: PlayerState, zone: ZoneState) {
  const delta = DIRECTION_DELTAS[player.facing];
  return {
    x: Math.max(0, Math.min(zone.width - 1, player.x + delta.dx)),
    y: Math.max(0, Math.min(zone.height - 1, player.y + delta.dy)),
  };
}

export function getToolFootprint(
  tileX: number,
  tileY: number,
  facing: Direction,
  toolKind: ToolKind,
  tier: ToolTier,
  charged = true,
): Array<{ x: number; y: number }> {
  if (!charged || (toolKind !== 'hoe' && toolKind !== 'watering_can') || tier === 0) {
    return [{ x: tileX, y: tileY }];
  }

  if (tier === 1) {
    const delta = DIRECTION_DELTAS[facing];
    return [
      { x: tileX, y: tileY },
      { x: tileX + delta.dx, y: tileY + delta.dy },
      { x: tileX + delta.dx * 2, y: tileY + delta.dy * 2 },
    ];
  }

  const tiles: Array<{ x: number; y: number }> = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      tiles.push({ x: tileX + dx, y: tileY + dy });
    }
  }
  return tiles;
}

function getTierForToolKind(player: PlayerState, toolKind: ToolKind): ToolTier {
  switch (toolKind) {
    case 'hoe':
      return player.toolTiers.hoe;
    case 'watering_can':
      return player.toolTiers.wateringCan;
    case 'axe':
      return player.toolTiers.axe;
    case 'pickaxe':
      return player.toolTiers.pickaxe;
    case 'fishing_rod':
      return player.toolTiers.fishingRod;
    case 'sickle':
    case 'bug_net':
      return 0;
  }
}

function isStoneWellTile(zone: ZoneState, x: number, y: number): boolean {
  return zone.props.some(
    (prop) =>
      prop.kind === 'stone_well' &&
      x >= prop.x &&
      x < prop.x + prop.width &&
      y >= prop.y &&
      y < prop.y + prop.height,
  );
}

function spendStaminaAndCheckPassOut(world: WorldState, amount: number, events: SimEvent[]): void {
  const effectiveCost = getEffectiveToolStaminaCost(world, amount);
  if (effectiveCost <= 0) {
    return;
  }
  world.player.stamina = Math.max(0, world.player.stamina - effectiveCost);
  if (world.player.stamina <= 0) {
    const passOut = triggerPassOutIfNeeded(world, 'stamina');
    events.push(...passOut.events);
  }
}

function resolveChargeTier(actualTier: ToolTier, charge: boolean | ToolTier): ToolTier {
  if (typeof charge === 'number') {
    return Math.min(actualTier, charge) as ToolTier;
  }
  return charge ? actualTier : 0;
}

export function isTillableTile(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  return Boolean(
    tile &&
      !tile.tilled &&
      !tile.obstacle &&
      !tile.placeable &&
      !tile.forage &&
      !tile.digSpot &&
      !isBlockedByProp(zone, x, y) &&
      (tile.ground === 'grass' || tile.ground === 'dirt'),
  );
}

function isPickupableEmptyPlaceable(placeable: PlaceableState): boolean {
  return !placeable.processing && !(placeable.inventory && placeable.inventory.length > 0);
}

export function refillWateringCan(
  world: WorldState,
  targetX: number,
  targetY: number,
): SimActionResult {
  if (!isWithinToolReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }
  const zone = getActiveZone(world);
  world.player.wateringCanMax = getWateringCanCapacity(world.player.toolTiers.wateringCan);
  world.player.wateringCanWater = world.player.wateringCanMax;
  return {
    changed: true,
    events: [
      {
        type: 'WATERING_CAN_REFILLED',
        zone: zone.id,
        x: targetX,
        y: targetY,
        amount: world.player.wateringCanWater,
        max: world.player.wateringCanMax,
      },
    ],
  };
}

function isRockKind(kind: string): kind is RockKind {
  return (
    kind === 'stone' ||
    kind === 'coal_rock' ||
    kind === 'copper_ore' ||
    kind === 'gold_ore' ||
    kind === 'geode_node' ||
    kind === 'glimmer_crystal_ore'
  );
}

export function estimateToolActionStaminaCost(
  world: WorldState,
  targetX: number,
  targetY: number,
  charge: boolean | ToolTier = true,
): number {
  if (!isWithinToolReach(world.player, targetX, targetY)) {
    return 0;
  }

  const selected = getSelectedItem(world.player);
  if (!selected) {
    return 0;
  }

  const itemDef = getItemDef(selected.itemId);
  if (!itemDef || itemDef.category !== 'tool' || !itemDef.toolKind) {
    return 0;
  }

  const toolKind = itemDef.toolKind;
  if (toolKind === 'sickle' || toolKind === 'bug_net' || toolKind === 'fishing_rod') {
    return 0;
  }

  const actualTier = getTierForToolKind(world.player, toolKind);
  const chargeTier = resolveChargeTier(actualTier, charge);
  const footprintCharged = chargeTier > 0;
  const zone = getActiveZone(world);
  const targetTile = getTile(zone, targetX, targetY);
  if (targetTile?.placeable?.id === 'garden') return 0;

  if (toolKind === 'hoe') {
    if (zone.id === 'farmhouse') {
      return 0;
    }
    if (targetTile?.digSpot) {
      return targetTile.digSpot.kind === 'sparkle_soil' ? 1 : 0;
    }
    const footprint = getToolFootprint(
      targetX,
      targetY,
      world.player.facing,
      toolKind,
      chargeTier,
      footprintCharged,
    );
    return footprint.some((pos) => isTillableTile(zone, pos.x, pos.y))
      ? getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST)
      : 0;
  }

  if (toolKind === 'watering_can') {
    if (targetTile?.ground === 'water' || isStoneWellTile(zone, targetX, targetY)) {
      return 0;
    }
    if (zone.id === 'farmhouse' || world.player.wateringCanWater <= 0) {
      return 0;
    }
    const footprint = getToolFootprint(
      targetX,
      targetY,
      world.player.facing,
      toolKind,
      chargeTier,
      footprintCharged,
    );
    return footprint.some((pos) => {
      const tile = getTile(zone, pos.x, pos.y);
      return Boolean(tile && tile.tilled && !tile.watered);
    })
      ? getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST)
      : 0;
  }

  if (toolKind === 'axe') {
    const obstacle = targetTile?.obstacle;
    if (
      !targetTile ||
      !obstacle ||
      (obstacle.kind !== 'twig' && obstacle.kind !== 'tree' && obstacle.kind !== 'hardwood')
    ) {
      return 0;
    }
    if (obstacle.kind === 'hardwood' && actualTier === 0) {
      return 0;
    }
    return getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST);
  }

  if (toolKind === 'pickaxe') {
    if (!targetTile) {
      return 0;
    }
    if (targetTile.obstacle && isRockKind(targetTile.obstacle.kind)) {
      return getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST);
    }
    if (targetTile.placeable) {
      return isPickupableEmptyPlaceable(targetTile.placeable)
        ? getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST)
        : 0;
    }
    if (targetTile.tilled && !targetTile.crop) {
      return getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST);
    }
    return 0;
  }

  return 0;
}

export function useToolOnFootprint(
  world: WorldState,
  targetX: number,
  targetY: number,
  charge: boolean | ToolTier = true,
): SimActionResult {
  if (!isWithinToolReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }

  const selected = getSelectedItem(world.player);
  if (!selected) {
    return { changed: false, events: [] };
  }

  const itemDef = getItemDef(selected.itemId);
  if (!itemDef || itemDef.category !== 'tool' || !itemDef.toolKind) {
    return { changed: false, events: [] };
  }

  const toolKind = itemDef.toolKind;
  const actualTier = getTierForToolKind(world.player, toolKind);
  const chargeTier = resolveChargeTier(actualTier, charge);
  const footprintCharged = chargeTier > 0;
  const tier = actualTier;
  const zone = getActiveZone(world);
  const targetTile = getTile(zone, targetX, targetY);
  if (targetTile?.placeable?.id === 'garden') return gardenHint();

  if (toolKind === 'fishing_rod') {
    return { changed: false, events: [], toastKey: 'toasts.useNearWater' };
  }

  if (toolKind === 'hoe') {
    if (zone.id === 'farmhouse') {
      return { changed: false, events: [], toastKey: 'toasts.cannotUseIndoors' };
    }
    if (targetTile?.digSpot) {
      const digRes = excavateDigSpot(world, targetX, targetY, 'hoe');
      if (!digRes.changed) {
        return digRes;
      }
      const events: SimEvent[] = [
        { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
        ...digRes.events,
      ];
      if (world.player.stamina <= 0) {
        const passOut = triggerPassOutIfNeeded(world, 'stamina');
        events.push(...passOut.events);
      }
      return { changed: true, events };
    }
    const footprint = getToolFootprint(
      targetX,
      targetY,
      world.player.facing,
      toolKind,
      chargeTier,
      footprintCharged,
    );
    const events: SimEvent[] = [
      { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
    ];
    let tilledCount = 0;

    for (const pos of footprint) {
      const tile = getTile(zone, pos.x, pos.y);
      if (tile && isTillableTile(zone, pos.x, pos.y)) {
        tile.tilled = true;
        if (world.weather === 'rainy') tile.watered = true;
        tilledCount += 1;
        events.push({ type: 'TILE_TILLED', zone: zone.id, x: pos.x, y: pos.y });
      }
    }

    if (tilledCount === 0) {
      return { changed: false, events: [] };
    }

    if (world.objectiveStep === 0) {
      world.objectiveStep = 1;
    }
    spendStaminaAndCheckPassOut(world, TOOL_STAMINA_COST, events);
    return { changed: true, events };
  }

  if (toolKind === 'watering_can') {
    world.player.wateringCanMax = getWateringCanCapacity(tier);

    if (targetTile?.ground === 'water' || isStoneWellTile(zone, targetX, targetY)) {
      const refilled = refillWateringCan(world, targetX, targetY);
      return {
        changed: refilled.changed,
        events: [
          { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
          ...refilled.events,
        ],
      };
    }

    if (zone.id === 'farmhouse') {
      return { changed: false, events: [], toastKey: 'toasts.cannotUseIndoors' };
    }

    if (world.player.wateringCanWater <= 0) {
      return { changed: false, events: [], toastKey: 'toasts.wateringCanEmpty' };
    }

    const footprint = getToolFootprint(
      targetX,
      targetY,
      world.player.facing,
      toolKind,
      chargeTier,
      footprintCharged,
    );
    const events: SimEvent[] = [
      { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
    ];
    let wateredCount = 0;

    for (const pos of footprint) {
      if (world.player.wateringCanWater <= 0) {
        break;
      }
      const tile = getTile(zone, pos.x, pos.y);
      if (tile && tile.tilled && !tile.watered) {
        tile.watered = true;
        if (world.objectiveStep === 2 && tile.crop && !tile.crop.withered) {
          world.objectiveStep = 3;
        }
        world.player.wateringCanWater -= 1;
        wateredCount += 1;
        events.push({ type: 'CROP_WATERED', zone: zone.id, x: pos.x, y: pos.y });
      }
    }

    if (wateredCount === 0) {
      return { changed: false, events: [] };
    }

    spendStaminaAndCheckPassOut(world, TOOL_STAMINA_COST, events);
    return { changed: true, events };
  }

  if (toolKind === 'axe') {
    const obstacle = targetTile?.obstacle;
    if (
      !targetTile ||
      !obstacle ||
      (obstacle.kind !== 'twig' && obstacle.kind !== 'tree' && obstacle.kind !== 'hardwood')
    ) {
      return { changed: false, events: [] };
    }

    if (obstacle.kind === 'hardwood' && tier === 0) {
      return { changed: false, events: [], toastKey: 'toasts.needCopperAxe' };
    }

    const damage = tier === 2 ? 4 : tier === 1 ? 2 : 1;
    obstacle.hp -= damage;
    const remainingHp = Math.max(0, obstacle.hp);
    const events: SimEvent[] = [
      { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
      { type: 'TREE_HIT', zone: zone.id, x: targetX, y: targetY, remainingHp },
    ];

    if (obstacle.hp <= 0) {
      const kind = obstacle.kind;
      delete targetTile.obstacle;
      if (kind === 'tree' || kind === 'hardwood') {
        events.push({ type: 'TREE_FELL', zone: zone.id, x: targetX, y: targetY, kind });
      }
      const dropItemId = kind === 'hardwood' ? 'hardwood' : 'wood';
      const dropCount = kind === 'twig' ? 1 : kind === 'hardwood' ? 4 : 8;
      events.push(deliverDropToPlayer(world, targetX, targetY, dropItemId, dropCount, 0));
    }

    spendStaminaAndCheckPassOut(world, TOOL_STAMINA_COST, events);
    return { changed: true, events };
  }

  if (toolKind === 'pickaxe') {
    if (!targetTile) {
      return { changed: false, events: [] };
    }

    const obstacle = targetTile.obstacle;
    if (obstacle && isRockKind(obstacle.kind)) {
      const damage = tier === 2 ? 4 : tier === 1 ? 2 : 1;
      obstacle.hp -= damage;
      const events: SimEvent[] = [
        { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
      ];

      if (obstacle.hp <= 0) {
        const kind = obstacle.kind;
        delete targetTile.obstacle;
        events.push({ type: 'ROCK_MINED', zone: zone.id, x: targetX, y: targetY, kind });

        if (kind === 'stone') {
          events.push(deliverDropToPlayer(world, targetX, targetY, 'stone', 2, 0));
        } else if (kind === 'coal_rock') {
          events.push(deliverDropToPlayer(world, targetX, targetY, 'coal', 2, 0));
          events.push(deliverDropToPlayer(world, targetX, targetY, 'stone', 1, 0));
        } else if (kind === 'copper_ore') {
          events.push(deliverDropToPlayer(world, targetX, targetY, 'copper_ore', 2, 0));
          events.push(deliverDropToPlayer(world, targetX, targetY, 'stone', 1, 0));
        } else if (kind === 'gold_ore') {
          events.push(deliverDropToPlayer(world, targetX, targetY, 'gold_ore', 2, 0));
          events.push(deliverDropToPlayer(world, targetX, targetY, 'stone', 1, 0));
        } else if (kind === 'geode_node') {
          events.push(deliverDropToPlayer(world, targetX, targetY, 'geode', 1, 0));
          events.push(deliverDropToPlayer(world, targetX, targetY, 'stone', 1, 0));
        } else if (kind === 'glimmer_crystal_ore') {
          const crystalRng = createRng(
            hashSeed(
              world.seed,
              world.calendar.totalDay,
              world.cavern.currentFloor,
              targetX,
              targetY,
              0x474c494d,
            ),
          );
          const crystalCount = crystalRng.chance(0.45 + tier * 0.15) ? 2 : 1;
          events.push(
            deliverDropToPlayer(world, targetX, targetY, 'glimmer_crystal', crystalCount, 0),
          );
          events.push(deliverDropToPlayer(world, targetX, targetY, 'stone', 1, 0));
        }

        if (zone.id === 'cavern') {
          const ladderEv = tryRevealCavernLadder(world, targetX, targetY);
          if (ladderEv) {
            events.push(ladderEv);
          }
        }
      }

      spendStaminaAndCheckPassOut(world, TOOL_STAMINA_COST, events);
      return { changed: true, events };
    }

    if (targetTile.placeable) {
      const pickupRes = pickupEmptyPlaceable(world, targetX, targetY);
      if (!pickupRes.changed) {
        return pickupRes;
      }
      const events: SimEvent[] = [
        { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
        ...pickupRes.events,
      ];
      spendStaminaAndCheckPassOut(world, TOOL_STAMINA_COST, events);
      return { changed: true, events };
    }

    if (targetTile.tilled && !targetTile.crop && !targetTile.placeable) {
      targetTile.tilled = false;
      targetTile.watered = false;
      delete targetTile.fertilized;
      const events: SimEvent[] = [
        { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
        { type: 'TILE_UNTILLED', zone: zone.id, x: targetX, y: targetY },
      ];
      spendStaminaAndCheckPassOut(world, TOOL_STAMINA_COST, events);
      return { changed: true, events };
    }

    return { changed: false, events: [] };
  }

  if (toolKind === 'sickle') {
    if (!targetTile) {
      return { changed: false, events: [] };
    }

    if (targetTile.obstacle?.kind === 'weed') {
      delete targetTile.obstacle;
      const events: SimEvent[] = [
        { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
        { type: 'WEED_CLEARED', zone: zone.id, x: targetX, y: targetY },
        deliverDropToPlayer(world, targetX, targetY, 'fiber', 1, 0),
      ];

      const rng = createRng(
        hashSeed(world.seed, world.calendar.totalDay, targetX, targetY, 0x57454544),
      );
      if (rng.chance(0.1)) {
        const seasonalCrops = CROP_LIST.filter((c) => c.seasons.includes(world.calendar.season));
        if (seasonalCrops.length > 0) {
          const picked = rng.pick(seasonalCrops);
          events.push(deliverDropToPlayer(world, targetX, targetY, picked.seedItemId, 1, 0));
        }
      }

      return { changed: true, events };
    }

    if (targetTile.crop?.withered) {
      delete targetTile.crop;
      return {
        changed: true,
        events: [
          { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
          { type: 'WEED_CLEARED', zone: zone.id, x: targetX, y: targetY },
        ],
      };
    }

    if (targetTile.crop?.harvestable) {
      const harvested = harvestCropOnTile(world, targetX, targetY);
      if (!harvested.changed) {
        return harvested;
      }
      return {
        changed: true,
        events: [
          { type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier },
          ...harvested.events,
        ],
      };
    }

    return { changed: false, events: [] };
  }

  if (toolKind === 'bug_net') {
    if (zone.id === 'farmhouse') {
      return { changed: false, events: [], toastKey: 'toasts.cannotUseIndoors' };
    }
    return {
      changed: false,
      events: [{ type: 'TOOL_SWUNG', toolId: itemDef.id, zone: zone.id, x: targetX, y: targetY, tier: 0 }],
    };
  }

  return { changed: false, events: [] };
}

export function useToolOnTile(
  world: WorldState,
  targetX: number,
  targetY: number,
  charged = false,
): SimActionResult {
  return useToolOnFootprint(world, targetX, targetY, charged);
}
