import type { ItemDefinition } from '../content/items';
import type { ToolTiers } from '../sim/state';

export const TOOL_HOLD_REPEAT_INTERVAL_SEC = 0.28;
export const WATERING_HOLD_REPEAT_INTERVAL_SEC = 0.36;
export const PLANT_HOLD_REPEAT_INTERVAL_SEC = 0.24;

export function getPrimaryHoldRepeatInterval(
  itemDef: ItemDefinition | undefined,
  toolTiers: ToolTiers,
): number | null {
  if (!itemDef) {
    return null;
  }
  if (itemDef.edibleStamina !== undefined && itemDef.edibleStamina > 0) {
    return null;
  }
  if (itemDef.category === 'placeable') {
    return null;
  }
  if (itemDef.category === 'seed' || itemDef.id === 'rich_compost') {
    return PLANT_HOLD_REPEAT_INTERVAL_SEC;
  }
  if (itemDef.category === 'tool') {
    switch (itemDef.toolKind) {
      case 'axe':
      case 'pickaxe':
      case 'sickle':
        return TOOL_HOLD_REPEAT_INTERVAL_SEC;
      case 'hoe':
        return toolTiers.hoe === 0 ? TOOL_HOLD_REPEAT_INTERVAL_SEC : null;
      case 'watering_can':
        return toolTiers.wateringCan === 0 ? WATERING_HOLD_REPEAT_INTERVAL_SEC : null;
      case 'fishing_rod':
      default:
        return null;
    }
  }
  return null;
}
