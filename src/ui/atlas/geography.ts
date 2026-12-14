import { buildCavernFloorZone } from '../../content/zones/cavern';
import { FARMHOUSE_ZONE } from '../../content/zones/farmhouse';
import { HOMESTEAD_ZONE } from '../../content/zones/homestead';
import { QUARRY_ZONE } from '../../content/zones/quarry';
import { RIVERBANK_ZONE } from '../../content/zones/riverbank';
import { SQUARE_ZONE } from '../../content/zones/square';
import type { MapVillagerPin } from '../../game/store';
import { t, translateKey, type Locale } from '../../i18n';
import type { ZoneDefinition, ZoneId, ZoneLayoutProp, ZonePortal } from '../../sim/state';
import { atlasText } from './text';

export const geography: Record<ZoneId, ZoneDefinition> = {
  homestead: HOMESTEAD_ZONE,
  farmhouse: FARMHOUSE_ZONE,
  square: SQUARE_ZONE,
  riverbank: RIVERBANK_ZONE,
  quarry: QUARRY_ZONE,
  cavern: buildCavernFloorZone(1),
};

export type Selection = { zone: ZoneId; landmark?: string } | { villager: string } | null;

interface Focus {
  zone: ZoneId;
  pin?: MapVillagerPin;
  landmark?: string;
}

export function atlasFocus(selection: Selection, active: ZoneId, pins: readonly MapVillagerPin[]): Focus {
  if (selection && 'zone' in selection) return selection;
  const pin = pins.find(person => person.id === selection?.villager);
  if (pin) return { zone: pin.zone, pin };
  return { zone: active };
}

export function atlasRoute(from: ZoneId, to: ZoneId, stage: number): ZonePortal[] | null {
  const queue: { zone: ZoneId; route: ZonePortal[] }[] = [{ zone: from, route: [] }];
  const visited = new Set([from]);
  for (const { zone, route } of queue) {
    if (zone === to) return route;
    for (const exit of geography[zone].portals) {
      if (stage < (exit.gatedByRestorationStage ?? 0) || visited.has(exit.targetZone)) continue;
      visited.add(exit.targetZone);
      queue.push({ zone: exit.targetZone, route: [...route, exit] });
    }
  }
  return null;
}

export function exitLabel(locale: Locale, exit: ZonePortal) {
  const text = atlasText[locale];
  const destination = t(locale, `zones.${exit.targetZone}`);
  switch (exit.labelKey) {
    case 'landmarks.northExit':
    case 'landmarks.northToHomestead': return `${text.north} → ${destination}`;
    case 'landmarks.southToHomestead':
    case 'landmarks.brokenBridge': return `${text.south} → ${destination}`;
    case 'landmarks.eastExit': return `${text.east} → ${destination}`;
    case 'landmarks.westToHomestead': return `${text.west} → ${destination}`;
    case 'landmarks.nwToSquare': return `${text.northwest} → ${destination}`;
    default: return exit.labelKey ? translateKey(locale, exit.labelKey) : destination;
  }
}

export function landmarkLabel(locale: Locale, prop: ZoneLayoutProp, stage: number, barn: boolean, coop: boolean) {
  if (prop.kind === 'windmill_ruin' && stage >= 3) return t(locale, 'windmill.title');
  if (prop.kind === 'coop_pad' && (coop || stage >= 2)) return atlasText[locale].coop;
  if (prop.kind === 'barn_pad' && barn) return atlasText[locale].barn;
  if (prop.kind === 'broken_bridge' && stage >= 1) return t(locale, 'map.unlockedQuarry');
  return translateKey(locale, prop.labelKey!);
}
