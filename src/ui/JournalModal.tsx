import { useState } from 'react';
import {
  ALMANAC_BY_CATEGORY,
  ALMANAC_CATEGORY_IDS,
  type AlmanacCategoryId,
  type AlmanacEntry,
  computeAlmanacProgress,
} from '../content/almanac';
import { getItemDef, getItemSellPrice } from '../content/items';
import { CRAFTING_RECIPES, RESTORATION_REQUIREMENTS } from '../content/recipes';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { countTotalItem } from '../sim/crafting';
import { SHRINE_PILLARS } from '../sim/restoration';
import { formatClock } from '../sim/time';
import { ItemIcon } from './ItemIcon';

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
  const windmill = useGameStore((s) => s.windmill);
  const shrineOfferings = useGameStore((s) => s.shrineOfferings);
  const actions = useGameStore((s) => s.actions);

  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [almanacCategory, setAlmanacCategory] = useState<AlmanacCategoryId>('crops');
  const [selectedAlmanacId, setSelectedAlmanacId] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  const inspectedSlot = selectedSlotIdx !== null ? inventory[selectedSlotIdx] ?? null : null;
  const inspectedDef = inspectedSlot ? getItemDef(inspectedSlot.itemId) : undefined;

  const discoveredSet = new Set(discoveredItems);
  const starSet = new Set(discoveredStarItems);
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
        actions?.playUiClick();
        setSelectedSlotIdx(idx);
      }
      return;
    }
    if (selectedSlotIdx === idx) {
      actions?.playUiClick();
      setSelectedSlotIdx(null);
      return;
    }
    actions?.swapInventorySlots(selectedSlotIdx, idx);
    setSelectedSlotIdx(null);
  };

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-journal-title"
      data-testid="journal-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          actions?.closeJournal();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-journal-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-journal-title" className="glimmer-pause-title">
              {t(locale, 'journal.title')}
            </h2>
            <span className="glimmer-ledger-subtitle">{t(locale, 'journal.subtitle')}</span>
          </div>

          <div className="glimmer-shop-header-right">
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
                actions?.closeJournal();
              }}
            >
              {t(locale, 'bulletin.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        <div className="glimmer-tab-row" role="tablist">
          {(['inventory', 'crafting', 'almanac', 'restoration'] as const).map((tabKey) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={tab === tabKey}
              className={`glimmer-tab-btn${tab === tabKey ? ' is-active' : ''}`}
              data-testid={`journal-tab-${tabKey}`}
              onClick={() => {
                actions?.setJournalTab(tabKey);
              }}
            >
              {t(locale, `journal.tabs.${tabKey}`)}
            </button>
          ))}
        </div>

        <div className="glimmer-journal-body">
          {tab === 'inventory' && (
            <div className="glimmer-inventory-layout" data-testid="journal-inventory-panel">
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
          )}

          {tab === 'crafting' && (
            <div className="glimmer-crafting-grid" data-testid="journal-crafting-panel">
              {CRAFTING_RECIPES.map((recipe) => {
                const craftable = recipe.ingredients.every(
                  (ing) => countTotalItem(inventory, ing.itemId) >= ing.count,
                );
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
                        <strong>{translateKey(locale, recipe.nameKey)}</strong>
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
                        actions?.craftItem(recipe.id);
                      }}
                    >
                      {t(locale, 'journal.craftBtn')}
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {tab === 'almanac' && (
            <div className="glimmer-almanac-wrap" data-testid="journal-almanac-panel">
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
                        actions?.playUiClick();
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
                          actions?.playUiClick();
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
                const isNext = restorationStage === stage.stage - 1;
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
                      className={
                        done
                          ? 'glimmer-tag-gold'
                          : isNext
                            ? 'glimmer-tag-active'
                            : 'glimmer-tag-neutral'
                      }
                    >
                      {t(
                        locale,
                        done
                          ? 'restoration.doneBadge'
                          : isNext
                            ? 'restoration.activeBadge'
                            : 'restoration.pendingBadge',
                      )}
                    </span>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
