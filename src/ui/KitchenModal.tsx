import { COOKING_RECIPES, type CookingRecipe } from '../content/cooking';
import { getHeartEventById } from '../content/heartEvents';
import { getItemDef } from '../content/items';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { countTotalItem } from '../sim/crafting';
import type { BuffKind, ItemStack } from '../sim/state';
import { ItemIcon } from './ItemIcon';

export interface KitchenModalProps {
  open: boolean;
  locale: Locale;
  inventory: ReadonlyArray<ItemStack | null>;
  unlockedRecipes: readonly string[];
  cookedRecipes: readonly string[];
  onCook: (recipeId: string) => void;
  onClose: () => void;
}

function formatDurationBadge(minutes: number, locale: Locale): string {
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    if (rem === 0) {
      return translateKey(locale, 'kitchen.durationHoursShort', { hours });
    }
    return translateKey(locale, 'kitchen.durationHoursMinsShort', { hours, mins: rem });
  }
  return translateKey(locale, 'kitchen.durationMinsShort', { mins: minutes });
}

function formatBuffEffect(recipe: CookingRecipe, locale: Locale): string {
  switch (recipe.buffKind) {
    case 'speed':
      return translateKey(locale, 'kitchen.buffDesc.speed', {
        pct: Math.round(recipe.buffPotency * 100),
      });
    case 'luck':
      return translateKey(locale, 'kitchen.buffDesc.luck', {
        pct: Math.round(recipe.buffPotency * 100),
      });
    case 'fishing':
      return translateKey(locale, 'kitchen.buffDesc.fishing', {
        pct: Math.round(recipe.buffPotency * 100),
      });
    case 'stamina_saver':
      return translateKey(locale, 'kitchen.buffDesc.stamina_saver', {
        amount: recipe.buffPotency,
      });
    case 'blessing':
      return t(locale, 'kitchen.buffDesc.blessing');
  }
}

export function getBuffBadgeToneClass(kind: BuffKind): string {
  switch (kind) {
    case 'speed':
      return 'is-speed';
    case 'luck':
      return 'is-luck';
    case 'fishing':
      return 'is-fishing';
    case 'stamina_saver':
      return 'is-stamina';
    case 'blessing':
      return 'is-blessing';
  }
}

export function KitchenModal({
  open,
  locale,
  inventory,
  unlockedRecipes,
  cookedRecipes,
  onCook,
  onClose,
}: KitchenModalProps) {
  if (!open) {
    return null;
  }

  const unlockedSet = new Set(unlockedRecipes);
  const cookedSet = new Set(cookedRecipes);

  const sortedRecipes = [...COOKING_RECIPES].sort((a, b) => {
    const aUnlocked = a.starter || unlockedSet.has(a.id) ? 0 : 1;
    const bUnlocked = b.starter || unlockedSet.has(b.id) ? 0 : 1;
    return aUnlocked - bUnlocked;
  });

  const unlockedCount = COOKING_RECIPES.filter((r) => r.starter || unlockedSet.has(r.id)).length;
  const cookedCount = COOKING_RECIPES.filter((r) => cookedSet.has(r.id)).length;

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-kitchen-title"
      data-testid="kitchen-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-kitchen-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-kitchen-title" className="glimmer-pause-title">
              {t(locale, 'kitchen.title')}
            </h2>
            <span className="glimmer-ledger-subtitle">{t(locale, 'kitchen.subtitle')}</span>
          </div>

          <div className="glimmer-kitchen-header-right">
            <span className="glimmer-tag-neutral" data-testid="kitchen-summary-stats">
              {translateKey(locale, 'kitchen.summaryStats', {
                unlocked: unlockedCount,
                cooked: cookedCount,
              })}
            </span>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="kitchen-close"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
            >
              {t(locale, 'kitchen.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        <div className="glimmer-kitchen-grid">
          {sortedRecipes.map((recipe) => {
            const unlocked = recipe.starter || unlockedSet.has(recipe.id);
            const cooked = cookedSet.has(recipe.id);
            const canCook =
              unlocked &&
              recipe.ingredients.every((ing) => countTotalItem(inventory, ing.itemId) >= ing.count);

            const unlockEvt = recipe.unlockEventId
              ? getHeartEventById(recipe.unlockEventId)
              : undefined;
            const unlockHint = unlockEvt
              ? translateKey(locale, 'kitchen.unlockHint', {
                  npc: translateKey(locale, `npcs.names.${unlockEvt.npcId}`),
                  hearts: unlockEvt.requiredHearts,
                })
              : null;

            return (
              <article
                key={recipe.id}
                className={`glimmer-kitchen-recipe${unlocked ? '' : ' is-locked'}${cooked ? ' is-cooked' : ''}`}
                data-testid={`kitchen-recipe-${recipe.id}`}
              >
                <div className="glimmer-kitchen-recipe-top">
                  <span className="glimmer-ledger-icon-box">
                    <ItemIcon itemId={recipe.id} size={32} />
                  </span>

                  <div className="glimmer-kitchen-recipe-info">
                    <div className="glimmer-kitchen-recipe-title-row">
                      <strong className="glimmer-kitchen-recipe-name">
                        {translateKey(locale, recipe.nameKey)}
                      </strong>
                      {cooked && (
                        <span
                          className="glimmer-kitchen-cooked-badge"
                          data-testid={`kitchen-cooked-${recipe.id}`}
                        >
                          {t(locale, 'kitchen.cookedBadge')}
                        </span>
                      )}
                      {recipe.starter && (
                        <span className="glimmer-tag-neutral">{t(locale, 'kitchen.starterBadge')}</span>
                      )}
                    </div>

                    <div className="glimmer-kitchen-meta-row">
                      <span className="glimmer-kitchen-stamina-chip">
                        {translateKey(locale, 'kitchen.staminaGain', { stamina: recipe.stamina })}
                      </span>
                      <span className={`glimmer-kitchen-buff-badge ${getBuffBadgeToneClass(recipe.buffKind)}`}>
                        {t(locale, `kitchen.buffs.${recipe.buffKind}`)} · {formatBuffEffect(recipe, locale)} ·{' '}
                        {formatDurationBadge(recipe.buffDurationMinutes, locale)}
                      </span>
                      <span className="glimmer-kitchen-price-chip">{recipe.sellPrice} g</span>
                    </div>
                  </div>
                </div>

                {!unlocked && unlockHint ? (
                  <div className="glimmer-kitchen-lock-hint" data-testid={`kitchen-lock-${recipe.id}`}>
                    {unlockHint}
                  </div>
                ) : (
                  <div className="glimmer-kitchen-ingredients">
                    {recipe.ingredients.map((ing) => {
                      const have = countTotalItem(inventory, ing.itemId);
                      const ingDef = getItemDef(ing.itemId);
                      const enough = have >= ing.count;
                      return (
                        <span
                          key={ing.itemId}
                          className={`glimmer-kitchen-ing-chip${enough ? ' is-ready' : ' is-missing'}`}
                        >
                          <ItemIcon itemId={ing.itemId} size={16} />
                          <span>{ingDef ? translateKey(locale, ingDef.nameKey) : ing.itemId}</span>
                          <strong>
                            {have}/{ing.count}
                          </strong>
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="glimmer-kitchen-recipe-footer">
                  <button
                    type="button"
                    className="glimmer-primary-btn glimmer-btn-compact"
                    disabled={!canCook}
                    data-testid={`kitchen-cook-${recipe.id}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onCook(recipe.id);
                    }}
                  >
                    {unlocked ? t(locale, 'kitchen.cookBtn') : t(locale, 'kitchen.lockedBtn')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ConnectedKitchenModal() {
  const open = useGameStore((s) => s.kitchenModalOpen);
  const locale = useGameStore((s) => s.locale);
  const inventory = useGameStore((s) => s.inventory);
  const unlockedRecipes = useGameStore((s) => s.unlockedRecipes);
  const cookedRecipes = useGameStore((s) => s.cookedRecipes);
  const actions = useGameStore((s) => s.actions);

  return (
    <KitchenModal
      open={open}
      locale={locale}
      inventory={inventory}
      unlockedRecipes={unlockedRecipes}
      cookedRecipes={cookedRecipes}
      onCook={(recipeId) => actions?.cookRecipe(recipeId)}
      onClose={() => actions?.closeKitchenModal()}
    />
  );
}
