import { useState } from 'react';
import { getItemDef, getItemSellPrice, ITEMS } from '../content/items';
import { CRAFTING_RECIPES, RESTORATION_REQUIREMENTS } from '../content/recipes';
import { useGameStore } from '../game/store';
import { t, translateKey } from '../i18n';
import { countTotalItem } from '../sim/crafting';
import { SHRINE_PILLARS } from '../sim/restoration';
import { ItemIcon } from './ItemIcon';

export function ConnectedJournalModal() {
  const open = useGameStore((s) => s.journalOpen);
  const tab = useGameStore((s) => s.journalTab);
  const locale = useGameStore((s) => s.locale);
  const gold = useGameStore((s) => s.gold);
  const inventory = useGameStore((s) => s.inventory);
  const toolTiers = useGameStore((s) => s.toolTiers);
  const discoveredItems = useGameStore((s) => s.discoveredItems);
  const restorationStage = useGameStore((s) => s.restorationStage);
  const coopBuilt = useGameStore((s) => s.coopBuilt);
  const coopChickens = useGameStore((s) => s.coopChickens);
  const coopHayInTrough = useGameStore((s) => s.coopHayInTrough);
  const coopNestEggsCount = useGameStore((s) => s.coopNestEggsCount);
  const windmill = useGameStore((s) => s.windmill);
  const shrineOfferings = useGameStore((s) => s.shrineOfferings);
  const actions = useGameStore((s) => s.actions);

  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);

  if (!open) {
    return null;
  }

  const inspectedSlot = selectedSlotIdx !== null ? inventory[selectedSlotIdx] ?? null : null;
  const inspectedDef = inspectedSlot ? getItemDef(inspectedSlot.itemId) : undefined;

  const almanacItems = Object.values(ITEMS).filter(
    (item) => item.category !== 'tool' && item.category !== 'seed' && item.category !== 'placeable',
  );
  const discoveredSet = new Set(discoveredItems);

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
              <div className="glimmer-almanac-summary">
                <strong>
                  {t(locale, 'journal.almanacProgress')}:{' '}
                  {almanacItems.filter((item) => discoveredSet.has(item.id)).length} /{' '}
                  {almanacItems.length}
                </strong>
              </div>
              <div className="glimmer-almanac-grid">
                {almanacItems.map((item) => {
                  const found = discoveredSet.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`glimmer-almanac-cell${found ? ' is-found' : ' is-locked'}`}
                      title={found ? translateKey(locale, item.nameKey) : '???'}
                    >
                      <ItemIcon itemId={item.id} size={24} />
                      <span>{found ? translateKey(locale, item.nameKey) : '???'}</span>
                    </div>
                  );
                })}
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
