import { useLayoutEffect, useRef, useState } from 'react';
import {
  ALMANAC_BY_CATEGORY,
  ALMANAC_CATEGORY_IDS,
  type AlmanacCategoryId,
  type AlmanacEntry,
  computeAlmanacProgress,
} from '../content/almanac';
import { getHeartEventsForNpc } from '../content/heartEvents';
import { VALLEY_ARCHIVIST_THRESHOLD } from '../content/curios';
import { getItemDef, getItemSellPrice } from '../content/items';
import { MASTERY_PILLARS } from '../content/mastery';
import { NPCS, NPC_IDS } from '../content/npcs';
import { CRAFTING_RECIPES, type CraftingRecipe, RESTORATION_REQUIREMENTS } from '../content/recipes';
import { getSketchPromptDef } from '../content/sketches';
import {
  type JournalTabKind,
  type NpcFriendshipSummary,
  useGameStore,
} from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { countTotalItem } from '../sim/crafting';
import { evaluateMasteryProgress } from '../sim/mastery';
import { MAX_FRIENDSHIP_POINTS, MAX_HEARTS, POINTS_PER_HEART } from '../sim/npc';
import { SHRINE_PILLARS } from '../sim/restoration';
import { MAX_PHOTO_ALBUM_ENTRIES } from '../sim/sketches';
import type {
  BarnAnimalState,
  ChickenState,
  CurioDisplayState,
  DailySketchState,
  ItemStack,
  MasteryPillarId,
  NpcId,
  PhotoAlbumEntry,
  Season,
  ShrineOfferingsState,
  ToolTiers,
  WindmillState,
} from '../sim/state';
import { formatClock } from '../sim/time';
import { ProjectNote } from './ProjectPanel';
import { PixelHeart } from './DialogueBox';
import { ItemIcon } from './ItemIcon';
import { Wardrobe, WardrobeEntry } from './Wardrobe';
import { AlmanacPlanner } from './PlantingPlanner';
import { getRestorationStageBadge } from './uiHelpers';

function formatSeasonList(locale: Locale, entry: AlmanacEntry): string {
  if (!entry.seasons || entry.seasons.length === 0 || entry.seasons.length === 4) {
    return t(locale, 'almanac.allSeasons');
  }
  return entry.seasons.map((s) => translateKey(locale, `seasons.${s}`)).join(' · ');
}

function formatZoneList(locale: Locale, entry: AlmanacEntry): string | null {
  if (!entry.zones || entry.zones.length === 0) {
    return null;
  }
  return entry.zones.map((z) => translateKey(locale, `zones.${z}`)).join(' · ');
}

function formatFishTimeWindow(entry: AlmanacEntry): string | null {
  if (entry.minMinute === undefined && entry.maxMinute === undefined) {
    return null;
  }
  const start = entry.minMinute !== undefined ? formatClock(entry.minMinute) : '06:00';
  const end = entry.maxMinute !== undefined ? formatClock(entry.maxMinute) : '24:00';
  return `${start}–${end}`;
}

export function isRecipeCraftable(
  recipe: CraftingRecipe,
  inventory: ReadonlyArray<ItemStack | null>,
): boolean {
  return recipe.ingredients.every(
    (ing) => countTotalItem(inventory, ing.itemId) >= ing.count,
  );
}

export function filterCraftingRecipes(
  recipes: readonly CraftingRecipe[],
  inventory: ReadonlyArray<ItemStack | null>,
  craftableOnly: boolean,
): CraftingRecipe[] {
  if (!craftableOnly) {
    return [...recipes];
  }
  return recipes.filter((recipe) => isRecipeCraftable(recipe, inventory));
}

export interface JournalModalProps {
  open: boolean;
  tab: JournalTabKind;
  locale: Locale;
  gold: number;
  inventory: Array<ItemStack | null>;
  toolTiers: ToolTiers;
  discoveredItems: string[];
  discoveredStarItems: string[];
  restorationStage: number;
  coopBuilt: boolean;
  coopChickens: ChickenState[];
  coopHayInTrough: number;
  coopNestEggsCount: number;
  barnBuilt?: boolean;
  barnAnimals?: BarnAnimalState[];
  barnHayInTrough?: number;
  barnCollectedGoodsCount?: number;
  windmill: WindmillState;
  shrineOfferings: ShrineOfferingsState;
  seenHeartEvents: string[];
  unlockedRecipes: string[];
  npcFriendships: Record<NpcId, NpcFriendshipSummary>;
  year?: number;
  season?: Season;
  day?: number;
  claimedMasteryPillars?: MasteryPillarId[];
  cookedRecipes?: string[];
  cavernDeepestFloor?: number;
  totalCropsHarvested?: number;
  totalFishCaught?: number;
  totalGoldEarned?: number;
  curioDisplay?: CurioDisplayState;
  dailySketch?: DailySketchState;
  photoAlbum?: PhotoAlbumEntry[];
  onSetTab: (tab: JournalTabKind) => void;
  onClose: () => void;
  onSwapInventorySlots: (fromIndex: number, toIndex: number) => void;
  onSortInventory?: () => void;
  initialCraftableOnly?: boolean;
  initialAlmanacCategory?: AlmanacCategoryId;
  onCraftItem: (recipeId: string) => void;
  onStartHeartEvent: (eventId: string, isReplay: boolean) => void;
  onClaimMasteryPillar?: (pillarId: MasteryPillarId) => void;
  onDeletePhoto?: (entryId: string) => void;
  onOpenPhotoMode?: () => void;
  onReadArrivalLetter?: () => void;
  onPlayUiClick: () => void;
}

export function JournalModal({
  open,
  tab,
  locale,
  gold,
  inventory,
  toolTiers,
  discoveredItems,
  discoveredStarItems,
  restorationStage,
  coopBuilt,
  coopChickens,
  coopHayInTrough,
  coopNestEggsCount,
  barnBuilt = false,
  barnAnimals = [],
  barnHayInTrough = 0,
  barnCollectedGoodsCount = 0,
  windmill,
  shrineOfferings,
  seenHeartEvents,
  unlockedRecipes,
  npcFriendships,
  year = 1,
  season = 'spring',
  day = 1,
  claimedMasteryPillars = [],
  cookedRecipes = [],
  cavernDeepestFloor = 1,
  totalCropsHarvested = 0,
  totalFishCaught = 0,
  totalGoldEarned = 0,
  curioDisplay,
  dailySketch,
  photoAlbum = [],
  onSetTab,
  onClose,
  onSwapInventorySlots,
  onSortInventory,
  initialCraftableOnly = false,
  initialAlmanacCategory = 'crops',
  onCraftItem,
  onStartHeartEvent,
  onClaimMasteryPillar,
  onDeletePhoto,
  onOpenPhotoMode,
  onReadArrivalLetter,
  onPlayUiClick,
}: JournalModalProps) {
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const fitting = useGameStore(s => tab === 'inventory' && s.wardrobeDraft !== null);
  const wardrobeEntry = useRef<HTMLButtonElement>(null);
  const wasFitting = useRef(false);
  useLayoutEffect(() => {
    if (wasFitting.current && !fitting) wardrobeEntry.current?.focus();
    wasFitting.current = fitting;
  }, [fitting]);
  const [craftableOnly, setCraftableOnly] = useState(initialCraftableOnly);
  const [almanacCategory, setAlmanacCategory] = useState<AlmanacCategoryId>(initialAlmanacCategory);
  const [selectedAlmanacId, setSelectedAlmanacId] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  const inspectedSlot = selectedSlotIdx !== null ? inventory[selectedSlotIdx] ?? null : null;
  const inspectedDef = inspectedSlot ? getItemDef(inspectedSlot.itemId) : undefined;

  const discoveredSet = new Set(discoveredItems);
  const starSet = new Set(discoveredStarItems);
  const seenEventSet = new Set(seenHeartEvents);
  const unlockedRecipeSet = new Set(unlockedRecipes);
  const masterySummary = evaluateMasteryProgress({
    discoveredItems,
    discoveredStarItems,
    totalCropsHarvested,
    seenHeartEvents,
    cookedRecipes,
    claimedMasteryPillars,
    cavern: { deepestFloor: cavernDeepestFloor },
    coop: { built: coopBuilt },
    barn: { built: barnBuilt },
    npcs: npcFriendships,
  });
  const almanacProgress = computeAlmanacProgress(discoveredItems, discoveredStarItems);
  const activeAlmanacEntries = ALMANAC_BY_CATEGORY[almanacCategory];
  const inspectedAlmanacEntry =
    activeAlmanacEntries.find((entry) => entry.id === selectedAlmanacId) ??
    activeAlmanacEntries.find((entry) => discoveredSet.has(entry.id)) ??
    activeAlmanacEntries[0] ??
    null;
  const inspectedAlmanacFound =
    inspectedAlmanacEntry !== null && discoveredSet.has(inspectedAlmanacEntry.id);
  const inspectedAlmanacStar =
    inspectedAlmanacEntry !== null && starSet.has(inspectedAlmanacEntry.id);

  const handleInventoryClick = (idx: number) => {
    if (selectedSlotIdx === null) {
      if (inventory[idx]) {
        onPlayUiClick();
        setSelectedSlotIdx(idx);
      }
      return;
    }
    if (selectedSlotIdx === idx) {
      onPlayUiClick();
      setSelectedSlotIdx(null);
      return;
    }
    onSwapInventorySlots(selectedSlotIdx, idx);
    setSelectedSlotIdx(null);
  };

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-journal-title"
      data-testid="journal-modal"
      data-fitting={fitting || undefined}
      onKeyDown={(event) => {
        if ((tab === 'inventory' || tab === 'almanac') && event.key === 'Tab') event.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-journal-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-journal-title" className="glimmer-pause-title">
              {fitting ? (
                <>
                  <span className="wardrobe-journal-title">{t(locale, 'journal.title')}</span>
                  <span className="wardrobe-compact-title">{t(locale, 'wardrobe.title')}</span>
                </>
              ) : t(locale, 'journal.title')}
            </h2>
            <span className="glimmer-ledger-subtitle">{t(locale, 'journal.subtitle')}</span>
          </div>

          <div className="glimmer-shop-header-right">
            {(curioDisplay?.donatedCurios.length ?? 0) >= VALLEY_ARCHIVIST_THRESHOLD && (
              <span className="glimmer-tag-gold" data-testid="journal-archivist-badge">
                ✦ {t(locale, 'curioDisplay.archivistBadge')}
              </span>
            )}
            <span className="glimmer-gold-pill">
              <span className="glimmer-coin-dot" aria-hidden="true" />
              <span>{gold} g</span>
            </span>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="journal-close"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
            >
              {t(locale, 'bulletin.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        <div className="glimmer-tab-row glimmer-journal-tab-row" role="tablist">
          {(
            ['inventory', 'crafting', 'almanac', 'album', 'restoration', 'villagers', 'mastery'] as const
          ).map((tabKey) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={tab === tabKey}
              autoFocus={tab === tabKey}
              className={`glimmer-tab-btn${tab === tabKey ? ' is-active' : ''}`}
              data-testid={`journal-tab-${tabKey}`}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                const button = event.currentTarget;
                const next = event.key === 'ArrowLeft'
                  ? button.previousElementSibling
                  : button.nextElementSibling;
                if (next instanceof HTMLButtonElement) {
                  event.preventDefault();
                  next.focus();
                  next.click();
                }
              }}
              onClick={() => {
                onSetTab(tabKey);
              }}
            >
              {t(locale, `journal.tabs.${tabKey}`)}
            </button>
          ))}
        </div>

        <div className="glimmer-journal-body">
          {fitting && <Wardrobe locale={locale} />}
          {tab === 'inventory' && !fitting && (
            <div className="glimmer-inventory-panel" data-testid="journal-inventory-panel">
              <div className="glimmer-inventory-toolbar" data-testid="inventory-action-bar">
                <WardrobeEntry ref={wardrobeEntry} locale={locale} onOpen={() => setSelectedSlotIdx(null)} />
                <span className="glimmer-shop-item-sub">{t(locale, 'journal.swapHint')}</span>
                <button
                  type="button"
                  className="glimmer-secondary-btn glimmer-btn-compact glimmer-inventory-sort-btn"
                  data-testid="inventory-sort-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setSelectedSlotIdx(null);
                    onSortInventory?.();
                  }}
                >
                  {t(locale, 'journal.sortByTypeBtn')}
                </button>
              </div>
              <div className="glimmer-inventory-layout">
                <div className="glimmer-inv-grid" role="grid">
                  {inventory.map((stack, idx) => {
                    const def = stack ? getItemDef(stack.itemId) : undefined;
                    const tier =
                      def?.toolKind === 'hoe'
                        ? toolTiers.hoe
                        : def?.toolKind === 'watering_can'
                          ? toolTiers.wateringCan
                          : def?.toolKind === 'axe'
                            ? toolTiers.axe
                            : def?.toolKind === 'pickaxe'
                              ? toolTiers.pickaxe
                              : def?.toolKind === 'fishing_rod'
                                ? toolTiers.fishingRod
                                : 0;
                    const isHotbar = idx < 9;
                    return (
                      <button
                        key={idx}
                        type="button"
                        className={`glimmer-inv-slot${selectedSlotIdx === idx ? ' is-selected' : ''}${isHotbar ? ' is-hotbar' : ''}`}
                        data-testid={`journal-slot-${idx}`}
                        title={def ? translateKey(locale, def.nameKey) : undefined}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          handleInventoryClick(idx);
                        }}
                      >
                        {isHotbar && <span className="glimmer-slot-key">{idx + 1}</span>}
                        {stack && (
                          <>
                            <ItemIcon
                              itemId={stack.itemId}
                              size={28}
                              toolTier={tier}
                              quality={stack.quality}
                            />
                            {stack.quality === 1 && <span className="glimmer-slot-star">★</span>}
                            {(stack.count > 1 || def?.stackable) && (
                              <span className="glimmer-slot-count">{stack.count}</span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>

                <aside className="glimmer-inv-inspector">
                  {inspectedSlot && inspectedDef ? (
                    <>
                      <div className="glimmer-inv-inspector-top">
                        <span className="glimmer-ledger-icon-box">
                          <ItemIcon
                            itemId={inspectedSlot.itemId}
                            size={40}
                            quality={inspectedSlot.quality}
                          />
                        </span>
                        <div>
                          <strong>
                            {translateKey(locale, inspectedDef.nameKey)}
                            {inspectedSlot.quality === 1 ? ' ★' : ''}
                          </strong>
                          <div className="glimmer-shop-item-sub">×{inspectedSlot.count}</div>
                        </div>
                      </div>
                      {inspectedDef.sellable && (
                        <div className="glimmer-inv-stat">
                          <span>{t(locale, 'fishing.sellValue')}:</span>
                          <strong>
                            {getItemSellPrice(inspectedSlot.itemId, inspectedSlot.quality)} g
                          </strong>
                        </div>
                      )}
                      {typeof inspectedDef.edibleStamina === 'number' && (
                        <div className="glimmer-inv-stat">
                          <span>{t(locale, 'hud.stamina')}:</span>
                          <strong>+{inspectedDef.edibleStamina}</strong>
                        </div>
                      )}
                      <p className="glimmer-shop-item-sub">{t(locale, 'journal.swapHint')}</p>
                    </>
                  ) : (
                    <p className="glimmer-shop-item-sub">{t(locale, 'journal.inspectPrompt')}</p>
                  )}
                </aside>
              </div>
            </div>
          )}

          {tab === 'crafting' && (() => {
            const totalCount = CRAFTING_RECIPES.length;
            const craftableCount = CRAFTING_RECIPES.filter((recipe) =>
              isRecipeCraftable(recipe, inventory),
            ).length;
            const visibleRecipes = filterCraftingRecipes(
              CRAFTING_RECIPES,
              inventory,
              craftableOnly,
            );

            return (
              <div className="glimmer-crafting-panel" data-testid="journal-crafting-panel">
                <div className="glimmer-crafting-toolbar" data-testid="crafting-filter-bar">
                  <button
                    type="button"
                    className={`glimmer-filter-pill${craftableOnly ? ' is-active' : ''}`}
                    data-testid="crafting-filter-craftable"
                    aria-pressed={craftableOnly}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onPlayUiClick();
                      setCraftableOnly((prev) => !prev);
                    }}
                  >
                    <span>{t(locale, 'journal.craftableOnlyFilter')}</span>
                    <span className="glimmer-filter-count">
                      ({craftableCount}/{totalCount})
                    </span>
                  </button>
                </div>

                {visibleRecipes.length === 0 ? (
                  <div className="glimmer-crafting-empty" data-testid="crafting-empty-state">
                    <p className="glimmer-crafting-empty-text">
                      {t(locale, 'journal.craftableEmpty')}
                    </p>
                    <button
                      type="button"
                      className="glimmer-secondary-btn glimmer-btn-compact"
                      data-testid="crafting-show-all-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onPlayUiClick();
                        setCraftableOnly(false);
                      }}
                    >
                      {t(locale, 'journal.showAllRecipesBtn')}
                    </button>
                  </div>
                ) : (
                  <div className="glimmer-crafting-grid">
                    {visibleRecipes.map((recipe) => {
                      const craftable = isRecipeCraftable(recipe, inventory);
                      return (
                        <article
                          key={recipe.id}
                          className="glimmer-recipe-card"
                          data-testid={`recipe-card-${recipe.id}`}
                        >
                          <div className="glimmer-recipe-header">
                            <span className="glimmer-ledger-icon-box">
                              <ItemIcon itemId={recipe.id} size={28} />
                            </span>
                            <div className="glimmer-recipe-title-col">
                              <strong>
                                {translateKey(locale, recipe.nameKey)}
                                {recipe.outputCount > 1 ? ` ×${recipe.outputCount}` : ''}
                              </strong>
                              <span className="glimmer-shop-item-sub">
                                {translateKey(locale, recipe.descKey)}
                              </span>
                            </div>
                          </div>

                          <div className="glimmer-recipe-ingredients">
                            {recipe.ingredients.map((ing) => {
                              const owned = countTotalItem(inventory, ing.itemId);
                              const ok = owned >= ing.count;
                              const ingDef = getItemDef(ing.itemId);
                              return (
                                <span
                                  key={ing.itemId}
                                  className={`glimmer-ingredient-chip${ok ? ' is-ready' : ' is-missing'}`}
                                  title={ingDef ? translateKey(locale, ingDef.nameKey) : ing.itemId}
                                >
                                  <ItemIcon itemId={ing.itemId} size={15} />
                                  <span>
                                    {ingDef ? translateKey(locale, ingDef.nameKey) : ing.itemId}{' '}
                                    {owned}/{ing.count}
                                  </span>
                                </span>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            className="glimmer-primary-btn glimmer-btn-compact"
                            disabled={!craftable}
                            data-testid={`craft-btn-${recipe.id}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onCraftItem(recipe.id);
                            }}
                          >
                            {t(locale, 'journal.craftBtn')}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'almanac' && (
            <div className="glimmer-almanac-wrap" data-testid="journal-almanac-panel">
              <AlmanacPlanner
                locale={locale}
                today={{ season, day }}
                sellMultiplier={masterySummary.sellMultiplier}
                onPlayUiClick={onPlayUiClick}
              />
              <div className="glimmer-almanac-summary" data-testid="almanac-summary">
                <div className="glimmer-almanac-summary-top">
                  <div className="glimmer-almanac-summary-counts">
                    <strong>{t(locale, 'almanac.overallLabel')}</strong>
                    <span className="glimmer-almanac-ratio" data-testid="almanac-total-ratio">
                      {almanacProgress.discovered} / {almanacProgress.total} ({almanacProgress.percent}%)
                    </span>
                  </div>
                  <span className="glimmer-tag-gold glimmer-almanac-star-pill" data-testid="almanac-star-count">
                    ★ {almanacProgress.starCount} {t(locale, 'almanac.starStampsLabel')}
                  </span>
                </div>
                <div className="glimmer-almanac-progress-track" aria-hidden="true">
                  <div
                    className="glimmer-almanac-progress-fill"
                    style={{ width: `${almanacProgress.percent}%` }}
                  />
                </div>
              </div>

              <div className="glimmer-almanac-cat-row" role="tablist">
                {ALMANAC_CATEGORY_IDS.map((catId) => {
                  const catStats = almanacProgress.byCategory[catId];
                  const active = almanacCategory === catId;
                  return (
                    <button
                      key={catId}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`glimmer-almanac-cat-pill${active ? ' is-active' : ''}`}
                      data-testid={`almanac-cat-${catId}`}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onPlayUiClick();
                        setAlmanacCategory(catId);
                        setSelectedAlmanacId(null);
                      }}
                    >
                      <span>{t(locale, `almanac.categories.${catId}`)}</span>
                      <span className="glimmer-almanac-cat-count">
                        {catStats.discovered}/{catStats.total}
                      </span>
                    </button>
                  );
                })}
              </div>

              {almanacCategory === 'critters' && (
                <div className="glimmer-almanac-stealth-tip" data-testid="almanac-critters-tip">
                  {t(locale, 'almanac.critterStealthTip')}
                </div>
              )}

              <div className="glimmer-almanac-body">
                <div className="glimmer-almanac-grid" role="grid">
                  {activeAlmanacEntries.map((entry) => {
                    const found = discoveredSet.has(entry.id);
                    const hasStar = starSet.has(entry.id);
                    const isSelected = inspectedAlmanacEntry?.id === entry.id;
                    const label = found ? translateKey(locale, entry.item.nameKey) : '???';
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className={`glimmer-almanac-cell${found ? ' is-found' : ' is-locked'}${isSelected ? ' is-selected' : ''}`}
                        data-testid={`almanac-entry-${entry.id}`}
                        title={label}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onPlayUiClick();
                          setSelectedAlmanacId(entry.id);
                        }}
                      >
                        <span className={`glimmer-almanac-icon-wrap${found ? '' : ' is-silhouette'}`}>
                          <ItemIcon itemId={entry.id} size={26} quality={hasStar ? 1 : 0} />
                        </span>
                        <span className="glimmer-almanac-cell-label">{label}</span>
                        {found && hasStar && (
                          <span
                            className="glimmer-almanac-star-badge"
                            data-testid={`almanac-star-${entry.id}`}
                            aria-label={t(locale, 'almanac.starCollected')}
                          >
                            ★
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {inspectedAlmanacEntry && (
                  <aside className="glimmer-almanac-inspector" data-testid="almanac-inspector">
                    <div className="glimmer-almanac-inspector-head">
                      <span
                        className={`glimmer-ledger-icon-box glimmer-almanac-inspector-icon${inspectedAlmanacFound ? '' : ' is-silhouette'}`}
                      >
                        <ItemIcon
                          itemId={inspectedAlmanacEntry.id}
                          size={38}
                          quality={inspectedAlmanacStar ? 1 : 0}
                        />
                      </span>
                      <div className="glimmer-almanac-inspector-title-col">
                        <strong data-testid="almanac-inspector-name">
                          {inspectedAlmanacFound
                            ? translateKey(locale, inspectedAlmanacEntry.item.nameKey)
                            : '???'}
                        </strong>
                        <div className="glimmer-almanac-inspector-tags">
                          <span className="glimmer-tag-neutral">
                            {t(locale, `almanac.categories.${inspectedAlmanacEntry.category}`)}
                          </span>
                          {inspectedAlmanacFound && inspectedAlmanacEntry.canHaveStar && (
                            <span
                              className={
                                inspectedAlmanacStar ? 'glimmer-tag-gold' : 'glimmer-tag-neutral'
                              }
                            >
                              {t(
                                locale,
                                inspectedAlmanacStar
                                  ? 'almanac.starCollected'
                                  : 'almanac.starMissing',
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {inspectedAlmanacFound ? (
                      <div className="glimmer-almanac-inspector-stats">
                        {inspectedAlmanacEntry.item.sellable && (
                          <div className="glimmer-inv-stat">
                            <span>{t(locale, 'almanac.normalPriceLabel')}</span>
                            <strong className="glimmer-gold-text">
                              {getItemSellPrice(inspectedAlmanacEntry.id, 0)} g
                            </strong>
                          </div>
                        )}
                        {inspectedAlmanacEntry.item.sellable &&
                          inspectedAlmanacEntry.canHaveStar && (
                            <div className="glimmer-inv-stat">
                              <span>{t(locale, 'almanac.starPriceLabel')}</span>
                              <strong className="glimmer-gold-text">
                                {getItemSellPrice(inspectedAlmanacEntry.id, 1)} g
                              </strong>
                            </div>
                          )}
                        {typeof inspectedAlmanacEntry.item.edibleStamina === 'number' && (
                          <div className="glimmer-inv-stat">
                            <span>{t(locale, 'almanac.staminaLabel')}</span>
                            <strong>+{inspectedAlmanacEntry.item.edibleStamina}</strong>
                          </div>
                        )}
                        {inspectedAlmanacEntry.seasons && (
                          <div className="glimmer-inv-stat">
                            <span>{t(locale, 'almanac.seasonsLabel')}</span>
                            <strong>{formatSeasonList(locale, inspectedAlmanacEntry)}</strong>
                          </div>
                        )}
                        {inspectedAlmanacEntry.daysToGrow !== undefined && (
                          <div className="glimmer-inv-stat">
                            <span>{t(locale, 'almanac.growDaysLabel')}</span>
                            <strong>
                              {inspectedAlmanacEntry.regrowDays
                                ? translateKey(locale, 'almanac.regrowValue', {
                                    days: inspectedAlmanacEntry.daysToGrow,
                                    regrow: inspectedAlmanacEntry.regrowDays,
                                  })
                                : translateKey(locale, 'almanac.daysValue', {
                                    days: inspectedAlmanacEntry.daysToGrow,
                                  })}
                            </strong>
                          </div>
                        )}
                        {formatZoneList(locale, inspectedAlmanacEntry) && (
                          <div className="glimmer-inv-stat">
                            <span>{t(locale, 'almanac.zonesLabel')}</span>
                            <strong>{formatZoneList(locale, inspectedAlmanacEntry)}</strong>
                          </div>
                        )}
                        {inspectedAlmanacEntry.weathers &&
                          inspectedAlmanacEntry.weathers.length > 0 && (
                            <div className="glimmer-almanac-meta-note">
                              {translateKey(locale, 'almanac.weatherOnly', {
                                weather: inspectedAlmanacEntry.weathers
                                  .map((w) => translateKey(locale, `weather.${w}`))
                                  .join(' / '),
                              })}
                            </div>
                          )}
                        {formatFishTimeWindow(inspectedAlmanacEntry) && (
                          <div className="glimmer-almanac-meta-note">
                            {translateKey(locale, 'almanac.timeWindow', {
                              window: formatFishTimeWindow(inspectedAlmanacEntry)!,
                            })}
                          </div>
                        )}
                        <p className="glimmer-almanac-source-box">
                          <strong>{t(locale, 'almanac.sourceLabel')}: </strong>
                          {translateKey(locale, inspectedAlmanacEntry.sourceKey)}
                        </p>
                      </div>
                    ) : (
                      <div className="glimmer-almanac-inspector-stats">
                        <span className="glimmer-tag-neutral">
                          {t(locale, 'almanac.undiscoveredTitle')}
                        </span>
                        {inspectedAlmanacEntry.seasons && (
                          <div className="glimmer-inv-stat">
                            <span>{t(locale, 'almanac.seasonsLabel')}</span>
                            <strong>{formatSeasonList(locale, inspectedAlmanacEntry)}</strong>
                          </div>
                        )}
                        {formatZoneList(locale, inspectedAlmanacEntry) && (
                          <div className="glimmer-inv-stat">
                            <span>{t(locale, 'almanac.zonesLabel')}</span>
                            <strong>{formatZoneList(locale, inspectedAlmanacEntry)}</strong>
                          </div>
                        )}
                        {inspectedAlmanacEntry.weathers &&
                          inspectedAlmanacEntry.weathers.length > 0 && (
                            <div className="glimmer-almanac-meta-note">
                              {translateKey(locale, 'almanac.weatherOnly', {
                                weather: inspectedAlmanacEntry.weathers
                                  .map((w) => translateKey(locale, `weather.${w}`))
                                  .join(' / '),
                              })}
                            </div>
                          )}
                        {formatFishTimeWindow(inspectedAlmanacEntry) && (
                          <div className="glimmer-almanac-meta-note">
                            {translateKey(locale, 'almanac.timeWindow', {
                              window: formatFishTimeWindow(inspectedAlmanacEntry)!,
                            })}
                          </div>
                        )}
                        <p className="glimmer-almanac-source-box" data-testid="almanac-discovery-hint">
                          <strong>{t(locale, 'almanac.discoveryHintLabel')}: </strong>
                          {translateKey(locale, inspectedAlmanacEntry.sourceKey)}
                        </p>
                      </div>
                    )}
                  </aside>
                )}
              </div>
            </div>
          )}

          {tab === 'album' && (
            <div className="glimmer-album-panel" data-testid="journal-album-panel">
              <div className="glimmer-album-toolbar">
                <div className="glimmer-album-heading">
                  <div className="glimmer-album-title-row">
                    <strong>{t(locale, 'album.title')}</strong>
                    <span className="glimmer-tag-neutral" data-testid="album-count-pill">
                      {translateKey(locale, 'album.countLabel', {
                        count: photoAlbum.length,
                        max: MAX_PHOTO_ALBUM_ENTRIES,
                      })}
                    </span>
                  </div>
                  <p className="glimmer-shop-item-sub">{t(locale, 'album.subtitle')}</p>
                </div>

                <div className="glimmer-album-actions">
                  {onReadArrivalLetter && (
                    <button
                      type="button"
                      className="glimmer-secondary-btn glimmer-btn-compact"
                      data-testid="album-read-letter-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onReadArrivalLetter();
                      }}
                    >
                      {t(locale, 'album.readLetterBtn')}
                    </button>
                  )}
                  {onOpenPhotoMode && (
                    <button
                      type="button"
                      className="glimmer-primary-btn glimmer-btn-compact"
                      data-testid="album-open-photo-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onOpenPhotoMode();
                      }}
                    >
                      {t(locale, 'album.openPhotoModeBtn')}
                    </button>
                  )}
                </div>
              </div>

              {dailySketch && (() => {
                const promptDef = getSketchPromptDef(dailySketch.promptId);
                return (
                  <section
                    className={`glimmer-album-sketch-card${dailySketch.completed ? ' is-completed' : ''}`}
                    data-testid="album-sketch-card"
                  >
                    <div className="glimmer-album-sketch-portrait">
                      <img
                        src={NPCS.sora.portraits[dailySketch.completed ? 'happy' : 'neutral']}
                        alt={t(locale, 'npcs.names.sora')}
                        width={48}
                        height={48}
                        className="glimmer-shop-portrait"
                      />
                    </div>
                    <div className="glimmer-album-sketch-meta">
                      <div className="glimmer-album-sketch-head">
                        <span className="glimmer-villager-section-label">
                          {t(locale, 'album.commissionTitle')}
                        </span>
                        <span
                          className={
                            dailySketch.completed ? 'glimmer-tag-gold' : 'glimmer-tag-neutral'
                          }
                        >
                          {dailySketch.completed
                            ? translateKey(locale, 'album.commissionDoneBadge', {
                                stars: dailySketch.bestStars,
                              })
                            : t(locale, 'album.commissionPendingBadge')}
                        </span>
                      </div>
                      <strong className="glimmer-album-sketch-title">
                        {translateKey(locale, promptDef.titleKey)}
                      </strong>
                      <span className="glimmer-shop-item-sub">
                        {translateKey(locale, promptDef.hintKey)}
                      </span>
                    </div>
                    <div className="glimmer-album-sketch-reward">
                      <span className="glimmer-gold-pill">{promptDef.baseRewardGold} g</span>
                    </div>
                  </section>
                );
              })()}

              {photoAlbum.length === 0 ? (
                <div className="glimmer-album-empty" data-testid="album-empty-state">
                  <strong>{t(locale, 'album.emptyTitle')}</strong>
                  <p className="glimmer-shop-item-sub">{t(locale, 'album.emptyDesc')}</p>
                </div>
              ) : (
                <div className="glimmer-album-grid" data-testid="album-photo-grid">
                  {[...photoAlbum].reverse().map((entry) => {
                    const entryPrompt = entry.promptId
                      ? getSketchPromptDef(entry.promptId)
                      : null;
                    const cardTitle = entryPrompt
                      ? translateKey(locale, entryPrompt.titleKey)
                      : translateKey(locale, `zones.${entry.zone}`);
                    const metaStamp = translateKey(locale, 'album.yearDayMeta', {
                      year: entry.year,
                      season: translateKey(locale, `seasons.${entry.season}`),
                      day: entry.day,
                    });

                    return (
                      <article
                        key={entry.id}
                        className="glimmer-polaroid-card"
                        data-testid={`album-photo-card-${entry.id}`}
                      >
                        <div className="glimmer-polaroid-photo">
                          {entry.thumbnailDataUrl ? (
                            <img
                              src={entry.thumbnailDataUrl}
                              alt={cardTitle}
                              className="glimmer-polaroid-img"
                            />
                          ) : (
                            <div className="glimmer-polaroid-placeholder">✦</div>
                          )}
                          {entry.stars && (
                            <span
                              className="glimmer-tag-gold glimmer-polaroid-star-stamp"
                              data-testid={`album-photo-stars-${entry.id}`}
                            >
                              {'★'.repeat(entry.stars)}
                            </span>
                          )}
                        </div>

                        <div className="glimmer-polaroid-body">
                          <div className="glimmer-polaroid-title-row">
                            <strong className="glimmer-polaroid-title">{cardTitle}</strong>
                            <span
                              className={
                                entry.promptId ? 'glimmer-tag-gold' : 'glimmer-tag-neutral'
                              }
                            >
                              {t(
                                locale,
                                entry.promptId ? 'album.commissionTag' : 'album.scenicTag',
                              )}
                            </span>
                          </div>

                          <div className="glimmer-polaroid-stamps">
                            <span>{metaStamp}</span>
                            <span>{formatClock(entry.minuteOfDay)}</span>
                            <span>{translateKey(locale, `weather.${entry.weather}`)}</span>
                          </div>

                          <div className="glimmer-polaroid-footer">
                            <span className="glimmer-shop-item-sub">
                              {translateKey(locale, `zones.${entry.zone}`)}
                            </span>
                            <button
                              type="button"
                              className="glimmer-secondary-btn glimmer-btn-xs glimmer-polaroid-delete-btn"
                              data-testid={`album-photo-delete-${entry.id}`}
                              onClick={(e) => {
                                e.currentTarget.blur();
                                onDeletePhoto?.(entry.id);
                              }}
                            >
                              {t(locale, 'album.deleteBtn')}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'restoration' && (
            <div className="glimmer-restoration-list" data-testid="journal-restoration-panel">
              {coopBuilt && (
                <div className="glimmer-coop-summary-card">
                  <strong>{t(locale, 'journal.coopRosterTitle')}</strong>
                  <div className="glimmer-coop-meta-row">
                    <span>
                      {t(locale, 'journal.coopChickensLabel')}: {coopChickens.length}/4
                    </span>
                    <span>
                      {t(locale, 'journal.coopHayLabel')}: {coopHayInTrough}/16
                    </span>
                    <span>
                      {t(locale, 'journal.coopEggsLabel')}: {coopNestEggsCount}
                    </span>
                  </div>
                  <div className="glimmer-coop-chickens-row">
                    {coopChickens.map((c) => (
                      <span key={c.id} className="glimmer-tag-neutral">
                        {c.name} · ♥ {c.hearts}/5
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {barnBuilt && (
                <div className="glimmer-coop-summary-card" data-testid="journal-barn-status">
                  <strong>{t(locale, 'journal.barnRosterTitle')}</strong>
                  <div className="glimmer-coop-meta-row">
                    <span>
                      {t(locale, 'journal.barnAnimalsLabel')}: {barnAnimals.length}/4
                    </span>
                    <span>
                      {t(locale, 'journal.coopHayLabel')}: {barnHayInTrough}/16
                    </span>
                    <span>
                      {t(locale, 'journal.barnGoodsLabel')}: {barnCollectedGoodsCount}
                    </span>
                  </div>
                  <div className="glimmer-coop-chickens-row">
                    {barnAnimals.map((a) => (
                      <span key={a.id} className="glimmer-tag-neutral">
                        {a.name} · ♥ {a.hearts}/5
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {restorationStage >= 3 && (
                <div className="glimmer-coop-summary-card" data-testid="journal-windmill-status">
                  <strong>{t(locale, 'windmill.title')}</strong>
                  <div className="glimmer-coop-meta-row">
                    <span>
                      {t(locale, 'windmill.queuedLabel')}: {windmill.queuedWheat}
                    </span>
                    <span>
                      {t(locale, 'windmill.flourUnit')}: {windmill.readyFlour}
                    </span>
                    <span>
                      {t(locale, 'windmill.hayUnit')}: {windmill.readyHay}
                    </span>
                  </div>
                </div>
              )}

              {RESTORATION_REQUIREMENTS.map((stage) => {
                const done = restorationStage >= stage.stage;
                const stageBadge = getRestorationStageBadge({
                  stage: stage.stage,
                  restorationStage,
                  gold,
                  inventory,
                  shrineOfferings,
                  lockedLabelKey: 'restoration.pendingBadge',
                });
                return (
                  <article
                    key={stage.stage}
                    className={`glimmer-bulletin-note${done ? ' is-completed' : ''}`}
                    data-testid={`journal-restoration-stage-${stage.stage}`}
                  >
                    <div>
                      <strong>{translateKey(locale, stage.titleKey)}</strong>
                      <div className="glimmer-shop-item-sub">
                        {translateKey(locale, stage.descKey)}
                      </div>
                    </div>
                    {stage.stage < 4 ? (
                      <div className="glimmer-recipe-ingredients">
                        {stage.items.map((ing) => {
                          const owned = countTotalItem(inventory, ing.itemId);
                          const ready = done || owned >= ing.count;
                          const ingDef = getItemDef(ing.itemId);
                          return (
                            <span
                              key={ing.itemId}
                              className={`glimmer-ingredient-chip${ready ? ' is-ready' : ' is-missing'}`}
                            >
                              <ItemIcon itemId={ing.itemId} size={14} />
                              <span>
                                {ingDef ? translateKey(locale, ingDef.nameKey) : ing.itemId}{' '}
                                {done ? `×${ing.count}` : `${owned}/${ing.count}`}
                              </span>
                            </span>
                          );
                        })}
                        {stage.gold > 0 && (
                          <span
                            className={`glimmer-ingredient-chip${done || gold >= stage.gold ? ' is-ready' : ' is-missing'}`}
                          >
                            {done ? `${stage.gold} g` : `${gold}/${stage.gold} g`}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="glimmer-recipe-ingredients">
                        {SHRINE_PILLARS.map((pillar) => {
                          const lit = shrineOfferings[pillar];
                          return (
                            <span
                              key={pillar}
                              className={`glimmer-ingredient-chip${lit ? ' is-ready' : ''}`}
                            >
                              <span>
                                {lit ? '★ ' : '○ '}
                                {translateKey(locale, `restoration.pillars.${pillar}.title`)}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <span
                      className={stageBadge.className}
                      data-testid={`journal-restoration-badge-${stage.stage}`}
                    >
                      {t(locale, stageBadge.labelKey)}
                    </span>
                  </article>
                );
              })}
            </div>
          )}

          {tab === 'villagers' && (
            <div className="glimmer-villagers-wrap" data-testid="journal-villagers-panel">
              <p className="glimmer-shop-item-sub">{t(locale, 'journal.villagers.subtitle')}</p>
              <div className="glimmer-villagers-grid">
                {NPC_IDS.map((npcId) => {
                  const def = NPCS[npcId];
                  const summary = npcFriendships[npcId];
                  const npcName = translateKey(locale, def.nameKey);
                  const npcRole = translateKey(locale, def.roleKey);
                  const npcEvents = getHeartEventsForNpc(npcId);
                  const tier2Seen = npcEvents.some(
                    (evt) => evt.requiredHearts === 2 && seenEventSet.has(evt.id),
                  );

                  return (
                    <article
                      key={npcId}
                      className="glimmer-villager-card"
                      data-testid={`villager-card-${npcId}`}
                    >
                      <div className="glimmer-villager-card-top">
                        <div className="glimmer-shop-portrait-frame">
                          <img
                            src={def.portraits[summary.hearts >= 2 ? 'happy' : 'neutral']}
                            alt={npcName}
                            width={64}
                            height={64}
                            className="glimmer-shop-portrait"
                          />
                        </div>

                        <div className="glimmer-villager-identity">
                          <div className="glimmer-villager-name-row">
                            <strong className="glimmer-dialogue-name">{npcName}</strong>
                            <span
                              className="glimmer-tag-neutral"
                              data-testid={`villager-affection-${npcId}`}
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {summary.friendshipPoints} / {MAX_FRIENDSHIP_POINTS}
                            </span>
                          </div>
                          <span className="glimmer-shop-item-sub">{npcRole}</span>

                          <div className="glimmer-villager-hearts-row">
                            <div className="glimmer-dialogue-hearts">
                              {Array.from({ length: MAX_HEARTS }, (_, idx) => {
                                const heartPts = Math.max(
                                  0,
                                  Math.min(
                                    POINTS_PER_HEART,
                                    summary.friendshipPoints - idx * POINTS_PER_HEART,
                                  ),
                                );
                                return (
                                  <PixelHeart key={idx} fillRatio={heartPts / POINTS_PER_HEART} />
                                );
                              })}
                            </div>
                            <span className="glimmer-villager-heart-unit">
                              {translateKey(locale, 'journal.villagers.heartsUnit', {
                                hearts: summary.hearts,
                              })}
                            </span>
                            {summary.talkedToday && (
                              <span className="glimmer-tag-neutral">
                                {t(locale, 'journal.villagers.talkedTodayBadge')}
                              </span>
                            )}
                            {summary.giftedToday && (
                              <span className="glimmer-tag-neutral">
                                {t(locale, 'journal.villagers.giftedTodayBadge')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <ProjectNote id={npcId} locale={locale} hearts={summary.hearts} />
                      <div className="glimmer-villager-gifts-row">
                        <span className="glimmer-villager-section-label">
                          {t(locale, 'journal.villagers.lovedGiftsLabel')}
                        </span>
                        <div className="glimmer-recipe-ingredients">
                          {def.lovedGifts.map((giftId) => {
                            const giftDef = getItemDef(giftId);
                            const giftName = giftDef
                              ? translateKey(locale, giftDef.nameKey)
                              : giftId;
                            return (
                              <span key={giftId} className="glimmer-ingredient-chip is-ready">
                                <ItemIcon itemId={giftId} size={15} />
                                <span>{giftName}</span>
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="glimmer-villager-events-col">
                        <span className="glimmer-villager-section-label">
                          {t(locale, 'journal.villagers.heartEventsLabel')}
                        </span>
                        <div className="glimmer-villager-events-list">
                          {npcEvents.map((evt) => {
                            const isSeen = seenEventSet.has(evt.id);
                            const hasHearts = summary.hearts >= evt.requiredHearts;
                            const prevSatisfied = evt.requiredHearts === 2 || tier2Seen;
                            const isReady = !isSeen && hasHearts && prevSatisfied;
                            const isNeedPrev = !isSeen && hasHearts && !prevSatisfied;
                            const recipeUnlocked = unlockedRecipeSet.has(evt.unlockedRecipeId);
                            const evtTitle = translateKey(locale, evt.titleKey);
                            const recipeName = translateKey(
                              locale,
                              `heartEvents.recipes.${evt.unlockedRecipeId}`,
                            );

                            return (
                              <div
                                key={evt.id}
                                className={`glimmer-villager-event-row${isSeen ? ' is-seen' : isReady ? ' is-ready' : ''}`}
                                data-testid={`villager-heart-row-${evt.id}`}
                              >
                                <div className="glimmer-villager-event-meta">
                                  <div className="glimmer-villager-event-title-row">
                                    <span className="glimmer-heart-tier-pill is-compact">
                                      {translateKey(locale, 'journal.villagers.tierBadge', {
                                        hearts: evt.requiredHearts,
                                      })}
                                    </span>
                                    <strong>{isSeen || isReady ? evtTitle : '???'}</strong>
                                  </div>
                                  {isSeen && recipeUnlocked && (
                                    <span className="glimmer-shop-item-sub">
                                      ★ {t(locale, 'journal.villagers.unlockedRecipePrefix')}:{' '}
                                      {recipeName}
                                    </span>
                                  )}
                                </div>

                                <div className="glimmer-villager-event-actions">
                                  {isSeen ? (
                                    <>
                                      <span className="glimmer-tag-gold">
                                        {t(locale, 'journal.villagers.statusSeen')}
                                      </span>
                                      <button
                                        type="button"
                                        className="glimmer-secondary-btn glimmer-btn-xs"
                                        data-testid={`villager-heart-replay-${evt.id}`}
                                        onClick={(e) => {
                                          e.currentTarget.blur();
                                          onStartHeartEvent(evt.id, true);
                                        }}
                                      >
                                        ↺ {t(locale, 'journal.villagers.replayBtn')}
                                      </button>
                                    </>
                                  ) : isReady ? (
                                    <>
                                      <span className="glimmer-tag-active">
                                        {t(locale, 'journal.villagers.statusReady')}
                                      </span>
                                      <button
                                        type="button"
                                        className="glimmer-primary-btn glimmer-btn-xs glimmer-heart-dialogue-btn"
                                        data-testid={`villager-heart-play-${evt.id}`}
                                        onClick={(e) => {
                                          e.currentTarget.blur();
                                          onStartHeartEvent(evt.id, false);
                                        }}
                                      >
                                        ♥ {t(locale, 'journal.villagers.playBtn')}
                                      </button>
                                    </>
                                  ) : (
                                    <span className="glimmer-tag-neutral">
                                      {isNeedPrev
                                        ? t(locale, 'journal.villagers.statusNeedPrev')
                                        : translateKey(locale, 'journal.villagers.statusLocked', {
                                            hearts: evt.requiredHearts,
                                          })}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'mastery' && (
            <div className="glimmer-mastery-wrap" data-testid="journal-mastery-panel">
              <section
                className={`glimmer-mastery-banner${masterySummary.isGrandMaster ? ' is-grand-master' : ''}`}
                data-testid="mastery-crown-banner"
              >
                <div className="glimmer-mastery-banner-top">
                  <div className="glimmer-mastery-banner-head">
                    <span className="glimmer-tag-gold">
                      {translateKey(locale, 'mastery.yearBadge', { year })}
                    </span>
                    <strong className="glimmer-mastery-hall-title">
                      {t(locale, 'mastery.hallTitle')}
                    </strong>
                  </div>
                  <span
                    className="glimmer-tag-gold glimmer-mastery-count-pill"
                    data-testid="mastery-claimed-count"
                  >
                    {translateKey(locale, 'mastery.claimedProgress', {
                      claimed: masterySummary.claimedCount,
                      total: masterySummary.totalPillars,
                    })}
                  </span>
                </div>

                <p className="glimmer-shop-item-sub">{t(locale, 'mastery.hallSubtitle')}</p>

                <div className="glimmer-mastery-blessings-row">
                  <span className="glimmer-villager-section-label">
                    {t(locale, 'mastery.activeBlessingsLabel')}:
                  </span>
                  <span className="glimmer-ingredient-chip is-ready">
                    {translateKey(locale, 'mastery.staminaBonusChip', {
                      stamina: masterySummary.staminaBonus,
                    })}
                  </span>
                  <span className="glimmer-ingredient-chip is-ready">
                    {translateKey(locale, 'mastery.sellBonusChip', {
                      percent: masterySummary.sellBonusPercent,
                    })}
                  </span>
                </div>

                <div className="glimmer-shop-item-sub">
                  {translateKey(locale, 'mastery.statsSummary', {
                    crops: totalCropsHarvested,
                    fish: totalFishCaught,
                    gold: totalGoldEarned,
                  })}
                </div>

                {masterySummary.isGrandMaster && (
                  <div
                    className="glimmer-mastery-grand-emblem"
                    data-testid="mastery-grand-master-banner"
                  >
                    <span className="glimmer-mastery-crown-glyph" aria-hidden="true">
                      ♛
                    </span>
                    <div>
                      <strong>{t(locale, 'mastery.grandMasterTitle')}</strong>
                      <div className="glimmer-shop-item-sub">
                        {t(locale, 'mastery.grandMasterSubtitle')}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <div className="glimmer-mastery-grid">
                {masterySummary.pillars.map((pillar) => {
                  const def = MASTERY_PILLARS[pillar.id];
                  const readyToClaim = pillar.completed && !pillar.claimed;
                  const isSixthGrant =
                    readyToClaim && masterySummary.claimedCount === masterySummary.totalPillars - 1;
                  const criteriaParams: Record<string, number> = {};
                  pillar.metrics.forEach(([cur, tgt], idx) => {
                    criteriaParams[`c${idx}`] = cur;
                    criteriaParams[`t${idx}`] = tgt;
                  });

                  return (
                    <article
                      key={pillar.id}
                      className={`glimmer-mastery-card${pillar.claimed ? ' is-claimed' : readyToClaim ? ' is-ready' : ''}`}
                      data-testid={`mastery-pillar-${pillar.id}`}
                    >
                      <div className="glimmer-mastery-card-top">
                        <span className="glimmer-ledger-icon-box">
                          <ItemIcon
                            itemId={def.iconItemId}
                            size={28}
                            quality={pillar.claimed || readyToClaim ? 1 : 0}
                          />
                        </span>
                        <div className="glimmer-mastery-card-title-col">
                          <div className="glimmer-mastery-card-title-row">
                            <strong>{translateKey(locale, def.titleKey)}</strong>
                            {pillar.claimed ? (
                              <span className="glimmer-tag-gold">
                                ★ {t(locale, 'mastery.claimedBadge')}
                              </span>
                            ) : !readyToClaim ? (
                              <span className="glimmer-tag-neutral">
                                {t(locale, 'mastery.inProgressBadge')}
                              </span>
                            ) : null}
                          </div>
                          <span className="glimmer-shop-item-sub">
                            {translateKey(locale, def.descKey)}
                          </span>
                        </div>
                      </div>

                      <div className="glimmer-almanac-progress-track" aria-hidden="true">
                        <div
                          className="glimmer-almanac-progress-fill"
                          style={{ width: `${pillar.percent}%` }}
                        />
                      </div>

                      <div className="glimmer-mastery-criteria-row">
                        <span className="glimmer-shop-item-sub">
                          {translateKey(
                            locale,
                            `mastery.pillars.${pillar.id}.criteria`,
                            criteriaParams,
                          )}
                        </span>
                        <strong className="glimmer-mastery-pct">{pillar.percent}%</strong>
                      </div>

                      <div className="glimmer-mastery-card-footer">
                        <span className="glimmer-shop-item-sub">
                          {t(
                            locale,
                            isSixthGrant ? 'mastery.grandGrantPreview' : 'mastery.grantPreview',
                          )}
                        </span>
                        {readyToClaim && (
                          <button
                            type="button"
                            className="glimmer-primary-btn glimmer-btn-compact glimmer-mastery-claim-btn"
                            data-testid={`mastery-claim-${pillar.id}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onClaimMasteryPillar?.(pillar.id);
                            }}
                          >
                            ★ {t(locale, 'mastery.claimBtn')}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConnectedJournalModal() {
  const open = useGameStore((s) => s.journalOpen);
  const tab = useGameStore((s) => s.journalTab);
  const locale = useGameStore((s) => s.locale);
  const gold = useGameStore((s) => s.gold);
  const inventory = useGameStore((s) => s.inventory);
  const toolTiers = useGameStore((s) => s.toolTiers);
  const discoveredItems = useGameStore((s) => s.discoveredItems);
  const discoveredStarItems = useGameStore((s) => s.discoveredStarItems);
  const restorationStage = useGameStore((s) => s.restorationStage);
  const coopBuilt = useGameStore((s) => s.coopBuilt);
  const coopChickens = useGameStore((s) => s.coopChickens);
  const coopHayInTrough = useGameStore((s) => s.coopHayInTrough);
  const coopNestEggsCount = useGameStore((s) => s.coopNestEggsCount);
  const barnBuilt = useGameStore((s) => s.barnBuilt);
  const barnAnimals = useGameStore((s) => s.barnAnimals);
  const barnHayInTrough = useGameStore((s) => s.barnHayInTrough);
  const barnCollectedGoodsCount = useGameStore((s) => s.barnCollectedGoodsCount);
  const windmill = useGameStore((s) => s.windmill);
  const shrineOfferings = useGameStore((s) => s.shrineOfferings);
  const seenHeartEvents = useGameStore((s) => s.seenHeartEvents);
  const unlockedRecipes = useGameStore((s) => s.unlockedRecipes);
  const npcFriendships = useGameStore((s) => s.npcFriendships);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const claimedMasteryPillars = useGameStore((s) => s.claimedMasteryPillars);
  const cookedRecipes = useGameStore((s) => s.cookedRecipes);
  const cavernDeepestFloor = useGameStore((s) => s.cavernDeepestFloor);
  const totalCropsHarvested = useGameStore((s) => s.totalCropsHarvested);
  const totalFishCaught = useGameStore((s) => s.totalFishCaught);
  const totalGoldEarned = useGameStore((s) => s.totalGoldEarned);
  const curioDisplay = useGameStore((s) => s.curioDisplay);
  const dailySketch = useGameStore((s) => s.dailySketch);
  const photoAlbum = useGameStore((s) => s.photoAlbum);
  const actions = useGameStore((s) => s.actions);

  return (
    <JournalModal
      open={open}
      tab={tab}
      locale={locale}
      gold={gold}
      inventory={inventory}
      toolTiers={toolTiers}
      discoveredItems={discoveredItems}
      discoveredStarItems={discoveredStarItems}
      restorationStage={restorationStage}
      coopBuilt={coopBuilt}
      coopChickens={coopChickens}
      coopHayInTrough={coopHayInTrough}
      coopNestEggsCount={coopNestEggsCount}
      barnBuilt={barnBuilt}
      barnAnimals={barnAnimals}
      barnHayInTrough={barnHayInTrough}
      barnCollectedGoodsCount={barnCollectedGoodsCount}
      windmill={windmill}
      shrineOfferings={shrineOfferings}
      seenHeartEvents={seenHeartEvents}
      unlockedRecipes={unlockedRecipes}
      npcFriendships={npcFriendships}
      year={year}
      season={season}
      day={day}
      claimedMasteryPillars={claimedMasteryPillars}
      cookedRecipes={cookedRecipes}
      cavernDeepestFloor={cavernDeepestFloor}
      totalCropsHarvested={totalCropsHarvested}
      totalFishCaught={totalFishCaught}
      totalGoldEarned={totalGoldEarned}
      curioDisplay={curioDisplay}
      dailySketch={dailySketch}
      photoAlbum={photoAlbum}
      onSetTab={(nextTab) => actions?.setJournalTab(nextTab)}
      onClose={() => actions?.closeJournal()}
      onSwapInventorySlots={(from, to) => actions?.swapInventorySlots(from, to)}
      onSortInventory={() => actions?.sortInventory()}
      onCraftItem={(recipeId) => actions?.craftItem(recipeId)}
      onStartHeartEvent={(eventId, isReplay) => actions?.startHeartEvent(eventId, isReplay)}
      onClaimMasteryPillar={(pillarId) => actions?.claimMasteryPillar(pillarId)}
      onDeletePhoto={(entryId) => actions?.deletePhotoAlbumEntry(entryId)}
      onOpenPhotoMode={() => actions?.openPhotoModeFromJournal()}
      onReadArrivalLetter={() => actions?.openArrivalLetterFromDesk()}
      onPlayUiClick={() => actions?.playUiClick()}
    />
  );
}
