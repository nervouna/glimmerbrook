import { useState } from 'react';
import { CROPS } from '../content/crops';
import { getItemDef, getItemSellPrice } from '../content/items';
import { NPCS } from '../content/npcs';
import { RESTORATION_REQUIREMENTS } from '../content/recipes';
import { useGameStore } from '../game/store';
import { t, translateKey } from '../i18n';
import { BARN_COMMISSION_COST, MAX_BARN_ANIMALS } from '../sim/barn';
import { GEODE_CRACK_COST } from '../sim/cavern';
import { countTotalItem } from '../sim/crafting';
import { getMasterySellMultiplier } from '../sim/mastery';
import { projectPlanting } from '../sim/plantingCalendar';
import { getMinaStoreStock, getSmithyUpgradeOptions } from '../sim/shop';
import type { UpgradeableTool } from '../sim/state';
import { ItemIcon } from './ItemIcon';
import { SeedPreview } from './PlantingPlanner';

function toolItemIdFor(tool: UpgradeableTool): string {
  switch (tool) {
    case 'wateringCan':
      return 'tool_watering_can';
    case 'axe':
      return 'tool_axe';
    case 'pickaxe':
      return 'tool_pickaxe';
    case 'hoe':
    default:
      return 'tool_hoe';
  }
}

export function ConnectedShopModal() {
  const shopModal = useGameStore((s) => s.shopModal);
  const locale = useGameStore((s) => s.locale);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const gold = useGameStore((s) => s.gold);
  const inventory = useGameStore((s) => s.inventory);
  const toolTiers = useGameStore((s) => s.toolTiers);
  const coopBuilt = useGameStore((s) => s.coopBuilt);
  const coopChickens = useGameStore((s) => s.coopChickens);
  const barnBuilt = useGameStore((s) => s.barnBuilt);
  const barnAnimals = useGameStore((s) => s.barnAnimals);
  const pendingUpgrade = useGameStore((s) => s.pendingUpgrade);
  const restorationStage = useGameStore((s) => s.restorationStage);
  const lastCrackedGeode = useGameStore((s) => s.lastCrackedGeode);
  const claimedMasteryPillars = useGameStore((s) => s.claimedMasteryPillars);
  const actions = useGameStore((s) => s.actions);
  const sellMultiplier = getMasterySellMultiplier({ claimedMasteryPillars });

  const [minaTab, setMinaTab] = useState<'buy' | 'sell'>('buy');
  const [bramTab, setBramTab] = useState<'upgrades' | 'commissions'>('upgrades');

  if (!shopModal) {
    return null;
  }

  const isMina = shopModal === 'mina';
  const npcDef = NPCS[shopModal];
  const npcName = translateKey(locale, npcDef.nameKey);
  const portraitSrc = isMina
    ? npcDef.portraits.happy
    : pendingUpgrade
      ? npcDef.portraits.happy
      : npcDef.portraits.neutral;

  const stock = isMina
    ? getMinaStoreStock({
        calendar: { season },
        player: { toolTiers },
        coop: { built: coopBuilt, chickens: coopChickens },
        barn: { built: barnBuilt, animals: barnAnimals },
      })
    : [];

  const upgrades = !isMina
    ? getSmithyUpgradeOptions({
        player: { gold, inventory, toolTiers },
        ...(pendingUpgrade ? { pendingUpgrade } : {}),
      })
    : [];

  const sellableSlots = inventory
    .map((stack, slotIndex) => ({ stack, slotIndex }))
    .filter((entry): entry is { stack: NonNullable<(typeof inventory)[number]>; slotIndex: number } => {
      if (!entry.stack) return false;
      const def = getItemDef(entry.stack.itemId);
      return Boolean(def?.sellable && getItemSellPrice(entry.stack.itemId, entry.stack.quality) > 0);
    });

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-shop-title"
      data-testid="shop-modal"
      onKeyDown={(event) => {
        if (isMina && event.key === 'Tab') event.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          actions?.closeShop();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-shop-card">
        <header className="glimmer-shop-header">
          <div className="glimmer-shop-keeper">
            <div className="glimmer-shop-portrait-frame">
              <img
                src={portraitSrc}
                alt={npcName}
                width={64}
                height={64}
                className="glimmer-shop-portrait"
                data-testid="shop-portrait"
              />
            </div>
            <div className="glimmer-shop-meta">
              <h2 id="glimmer-shop-title" className="glimmer-pause-title">
                {t(locale, isMina ? 'landmarks.minaStore' : 'landmarks.bramSmithy')}
              </h2>
              <span className="glimmer-ledger-subtitle">
                {npcName} ·{' '}
                {t(locale, isMina ? 'shop.minaGreeting' : 'shop.bramGreeting')}
              </span>
            </div>
          </div>

          <div className="glimmer-shop-header-right">
            <span className="glimmer-gold-pill" data-testid="shop-gold">
              <span className="glimmer-coin-dot" aria-hidden="true" />
              <span>{gold} g</span>
            </span>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="shop-close"
              onClick={(e) => {
                e.currentTarget.blur();
                actions?.closeShop();
              }}
            >
              {t(locale, 'bulletin.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        <div className="glimmer-tab-row" role="tablist">
          {isMina ? (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={minaTab === 'buy'}
                autoFocus={minaTab === 'buy'}
                className={`glimmer-tab-btn${minaTab === 'buy' ? ' is-active' : ''}`}
                data-testid="shop-tab-buy"
                onClick={() => {
                  actions?.playUiClick();
                  setMinaTab('buy');
                }}
              >
                {t(locale, 'shop.buyTab')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={minaTab === 'sell'}
                autoFocus={minaTab === 'sell'}
                className={`glimmer-tab-btn${minaTab === 'sell' ? ' is-active' : ''}`}
                data-testid="shop-tab-sell"
                onClick={() => {
                  actions?.playUiClick();
                  setMinaTab('sell');
                }}
              >
                {t(locale, 'shop.sellTab')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={bramTab === 'upgrades'}
                className={`glimmer-tab-btn${bramTab === 'upgrades' ? ' is-active' : ''}`}
                data-testid="smithy-tab-upgrades"
                onClick={() => {
                  actions?.playUiClick();
                  setBramTab('upgrades');
                }}
              >
                {t(locale, 'shop.upgradesTab')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={bramTab === 'commissions'}
                className={`glimmer-tab-btn${bramTab === 'commissions' ? ' is-active' : ''}`}
                data-testid="smithy-tab-commissions"
                onClick={() => {
                  actions?.playUiClick();
                  setBramTab('commissions');
                }}
              >
                {t(locale, 'shop.commissionsTab')}
              </button>
            </>
          )}
        </div>

        <div className="glimmer-shop-body">
          {isMina && minaTab === 'buy' && (
            <div className="glimmer-shop-list" data-testid="shop-buy-list">
              {stock.map((entry) => {
                const canAfford1 = entry.available && gold >= entry.price;
                const canAfford5 = entry.kind === 'item' && entry.available && gold >= entry.price * 5;
                const def = getItemDef(entry.itemId);
                const crop = def?.category === 'seed' && def.cropId ? CROPS[def.cropId] : null;
                return (
                  <div key={entry.id} className="glimmer-shop-row" data-testid={`shop-row-${entry.id}`}>
                    <div className="glimmer-shop-item-info">
                      <span className="glimmer-ledger-icon-box">
                        <ItemIcon
                          itemId={entry.itemId}
                          size={26}
                          toolTier={entry.kind === 'rod_upgrade' ? 1 : 0}
                        />
                      </span>
                      <div className="glimmer-shop-item-text">
                        <strong>
                          {translateKey(locale, entry.nameKey)}
                          {(entry.kind === 'sheep' || entry.kind === 'goat') && (
                            <span
                              className="glimmer-tag-neutral"
                              data-testid={`shop-barn-capacity-${entry.id}`}
                              style={{ marginLeft: 8 }}
                            >
                              {barnAnimals.length}/{MAX_BARN_ANIMALS}
                            </span>
                          )}
                        </strong>
                        <span className="glimmer-shop-item-sub">
                          {entry.kind === 'rod_upgrade'
                            ? t(locale, 'shop.artisanRodDesc')
                            : entry.kind === 'chick'
                              ? translateKey(locale, 'shop.newChickDesc', {
                                  count: coopChickens.length,
                                })
                              : entry.kind === 'sheep'
                                ? translateKey(locale, 'shop.newSheepDesc', {
                                    count: barnAnimals.length,
                                  })
                                : entry.kind === 'goat'
                                  ? translateKey(locale, 'shop.newGoatDesc', {
                                      count: barnAnimals.length,
                                    })
                                  : typeof def?.edibleStamina === 'number'
                                    ? translateKey(locale, 'hud.edibleHint', {
                                        stamina: def.edibleStamina,
                                      })
                                    : entry.itemId === 'hay'
                                      ? t(locale, 'shop.hayDesc')
                                      : crop && (
                                        <SeedPreview
                                          locale={locale}
                                          plan={projectPlanting(crop, { season, day }, sellMultiplier)}
                                        />
                                      )}
                        </span>
                      </div>
                    </div>

                    <div className="glimmer-shop-row-actions">
                      <span className="glimmer-gold-pill">
                        <span className="glimmer-coin-dot" aria-hidden="true" />
                        <span>{entry.price} g</span>
                      </span>
                      {!entry.available && entry.reasonKey ? (
                        <span className="glimmer-tag-neutral">
                          {translateKey(locale, entry.reasonKey)}
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="glimmer-primary-btn glimmer-btn-compact"
                            disabled={!canAfford1}
                            data-testid={`shop-buy-${entry.id}`}
                            onClick={(e) => {
                              if (e.detail > 0) e.currentTarget.blur();
                              actions?.buyShopItem(entry.id, 1);
                            }}
                          >
                            {t(locale, 'shop.buyBtn')}
                          </button>
                          {entry.kind === 'item' && (
                            <button
                              type="button"
                              className="glimmer-secondary-btn glimmer-btn-xs"
                              disabled={!canAfford5}
                              data-testid={`shop-buy5-${entry.id}`}
                              onClick={(e) => {
                                if (e.detail > 0) e.currentTarget.blur();
                                actions?.buyShopItem(entry.id, 5);
                              }}
                            >
                              ×5
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isMina && minaTab === 'sell' && (
            <div className="glimmer-shop-list" data-testid="shop-sell-list">
              {sellableSlots.length === 0 ? (
                <div className="glimmer-ledger-empty">{t(locale, 'shop.nothingToSell')}</div>
              ) : (
                sellableSlots.map(({ stack, slotIndex }) => {
                  const def = getItemDef(stack.itemId);
                  const unitPrice = Math.round(
                    getItemSellPrice(stack.itemId, stack.quality) * sellMultiplier,
                  );
                  return (
                    <div
                      key={`${slotIndex}_${stack.itemId}_${stack.quality}`}
                      className="glimmer-shop-row"
                      data-testid={`shop-sell-row-${slotIndex}`}
                    >
                      <div className="glimmer-shop-item-info">
                        <span className="glimmer-ledger-icon-box">
                          <ItemIcon itemId={stack.itemId} size={26} quality={stack.quality} />
                        </span>
                        <div className="glimmer-shop-item-text">
                          <strong>
                            {def ? translateKey(locale, def.nameKey) : stack.itemId}
                            {stack.quality === 1 ? ' ★' : ''}
                          </strong>
                          <span className="glimmer-shop-item-sub">
                            ×{stack.count} · {unitPrice} g
                          </span>
                        </div>
                      </div>
                      <div className="glimmer-shop-row-actions">
                        <button
                          type="button"
                          className="glimmer-secondary-btn glimmer-btn-compact"
                          data-testid={`shop-sell1-${slotIndex}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            actions?.sellInventorySlot(slotIndex, 1);
                          }}
                        >
                          {t(locale, 'shop.sellOneBtn')} (+{unitPrice} g)
                        </button>
                        {stack.count > 1 && (
                          <button
                            type="button"
                            className="glimmer-primary-btn glimmer-btn-compact"
                            data-testid={`shop-sellall-${slotIndex}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              actions?.sellInventorySlot(slotIndex);
                            }}
                          >
                            {t(locale, 'shop.sellAllBtn')} (+{unitPrice * stack.count} g)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {!isMina && bramTab === 'upgrades' && (
            <div className="glimmer-shop-list" data-testid="smithy-upgrade-list">
              {pendingUpgrade && (
                <div className="glimmer-smithy-pending-banner" data-testid="smithy-pending-banner">
                  {translateKey(locale, 'shop.pendingUpgradeBanner', {
                    tool: translateKey(locale, `tools.${pendingUpgrade.tool === 'wateringCan' ? 'watering_can' : pendingUpgrade.tool}`),
                    tier: t(locale, pendingUpgrade.targetTier === 2 ? 'shop.tierGold' : 'shop.tierCopper'),
                  })}
                </div>
              )}

              {upgrades.map((opt) => {
                const itemId = toolItemIdFor(opt.tool);
                const toolName = translateKey(
                  locale,
                  opt.tool === 'wateringCan' ? 'tools.watering_can' : `tools.${opt.tool}`,
                );
                const curTierLabel = t(
                  locale,
                  opt.currentTier === 2
                    ? 'shop.tierGold'
                    : opt.currentTier === 1
                      ? 'shop.tierCopper'
                      : 'shop.tierBasic',
                );
                const nextTierLabel = opt.targetTier
                  ? t(locale, opt.targetTier === 2 ? 'shop.tierGold' : 'shop.tierCopper')
                  : null;
                const perkKey =
                  opt.targetTier === 2
                    ? `shop.perks.${opt.tool}_gold`
                    : opt.targetTier === 1
                      ? `shop.perks.${opt.tool}_copper`
                      : null;

                return (
                  <div
                    key={opt.tool}
                    className="glimmer-shop-row"
                    data-testid={`smithy-row-${opt.tool}`}
                  >
                    <div className="glimmer-shop-item-info">
                      <span className="glimmer-ledger-icon-box">
                        <ItemIcon
                          itemId={itemId}
                          size={28}
                          toolTier={opt.targetTier ?? opt.currentTier}
                        />
                      </span>
                      <div className="glimmer-shop-item-text">
                        <strong>
                          {toolName}: {curTierLabel}
                          {nextTierLabel ? ` → ${nextTierLabel}` : ''}
                        </strong>
                        <span className="glimmer-shop-item-sub">
                          {perkKey ? translateKey(locale, perkKey) : t(locale, 'shop.maxTier')}
                        </span>
                      </div>
                    </div>

                    <div className="glimmer-shop-row-actions">
                      {opt.targetTier && opt.barItemId ? (
                        <>
                          <span className="glimmer-ingredient-chip">
                            <ItemIcon itemId={opt.barItemId} size={16} />
                            <span>
                              {opt.ownedBars}/{opt.barCount}
                            </span>
                          </span>
                          <span className="glimmer-gold-pill">
                            <span className="glimmer-coin-dot" aria-hidden="true" />
                            <span>{opt.goldCost} g</span>
                          </span>
                          <button
                            type="button"
                            className="glimmer-primary-btn glimmer-btn-compact"
                            disabled={!opt.canCommission}
                            data-testid={`smithy-upgrade-${opt.tool}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              actions?.commissionUpgrade(opt.tool);
                            }}
                          >
                            {t(locale, 'shop.upgradeBtn')}
                          </button>
                        </>
                      ) : (
                        <span className="glimmer-tag-gold">{t(locale, 'shop.maxTier')}</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {(() => {
                const ownedGeodes = countTotalItem(inventory, 'geode');
                const canCrack = ownedGeodes > 0 && gold >= GEODE_CRACK_COST;
                const crackedDef = lastCrackedGeode
                  ? getItemDef(lastCrackedGeode.itemId)
                  : undefined;
                return (
                  <div className="glimmer-shop-row glimmer-geode-row" data-testid="smithy-geode-row">
                    <div className="glimmer-shop-item-info">
                      <span className="glimmer-ledger-icon-box">
                        <ItemIcon itemId="geode" size={28} />
                      </span>
                      <div className="glimmer-shop-item-text">
                        <strong>{t(locale, 'shop.crackGeodeTitle')}</strong>
                        <span className="glimmer-shop-item-sub">
                          {t(locale, 'shop.crackGeodeDesc')}
                        </span>
                        <span className="glimmer-geode-owned">
                          {translateKey(locale, 'shop.ownedGeodes', { count: ownedGeodes })}
                        </span>
                        {lastCrackedGeode && crackedDef && (
                          <span className="glimmer-geode-result" data-testid="smithy-geode-result">
                            <ItemIcon itemId={lastCrackedGeode.itemId} size={14} />
                            <span>
                              {translateKey(locale, 'shop.geodeResultLabel', {
                                item: translateKey(locale, crackedDef.nameKey),
                                count: lastCrackedGeode.count,
                              })}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="glimmer-shop-row-actions">
                      <span className="glimmer-gold-pill">
                        <span className="glimmer-coin-dot" aria-hidden="true" />
                        <span>{t(locale, 'shop.crackGeodeFee')}</span>
                      </span>
                      <button
                        type="button"
                        className="glimmer-primary-btn glimmer-btn-compact"
                        disabled={!canCrack}
                        data-testid="smithy-crack-geode-btn"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          actions?.crackSmithyGeode();
                        }}
                      >
                        {t(locale, 'shop.crackGeodeBtn')}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {!isMina && bramTab === 'commissions' && (
            <div className="glimmer-shop-list" data-testid="smithy-commissions-list">
              {RESTORATION_REQUIREMENTS.filter((r) => r.stage === 2 || r.stage === 3).map(
                (stageReq) => {
                  const stageNum = stageReq.stage as 2 | 3;
                  const done = restorationStage >= stageNum;
                  const unlocked = restorationStage >= stageNum - 1;
                  const hasAllItems = stageReq.items.every(
                    (ing) => countTotalItem(inventory, ing.itemId) >= ing.count,
                  );
                  const canCommission = unlocked && !done && hasAllItems && gold >= stageReq.gold;
                  return (
                    <div key={stageReq.stage} className="glimmer-shop-row">
                      <div className="glimmer-shop-item-info">
                        <span className="glimmer-ledger-icon-box">
                          <ItemIcon
                            itemId={stageNum === 2 ? 'egg' : 'artisan_flour'}
                            size={26}
                          />
                        </span>
                        <div className="glimmer-shop-item-text">
                          <strong>{translateKey(locale, stageReq.titleKey)}</strong>
                          <span className="glimmer-shop-item-sub">
                            {translateKey(locale, stageReq.descKey)}
                          </span>
                          <div className="glimmer-recipe-ingredients">
                            {stageReq.items.map((ing) => {
                              const owned = countTotalItem(inventory, ing.itemId);
                              const ok = owned >= ing.count;
                              const ingDef = getItemDef(ing.itemId);
                              return (
                                <span
                                  key={ing.itemId}
                                  className={`glimmer-ingredient-chip${ok ? ' is-ready' : ' is-missing'}`}
                                >
                                  <ItemIcon itemId={ing.itemId} size={14} />
                                  <span>
                                    {ingDef ? translateKey(locale, ingDef.nameKey) : ing.itemId}{' '}
                                    {owned}/{ing.count}
                                  </span>
                                </span>
                              );
                            })}
                            <span
                              className={`glimmer-ingredient-chip${gold >= stageReq.gold ? ' is-ready' : ' is-missing'}`}
                            >
                              {gold}/{stageReq.gold} g
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="glimmer-shop-row-actions">
                        {done ? (
                          <span className="glimmer-tag-gold">{t(locale, 'restoration.doneBadge')}</span>
                        ) : unlocked ? (
                          <button
                            type="button"
                            className="glimmer-primary-btn glimmer-btn-compact"
                            disabled={!canCommission}
                            data-testid={`smithy-commission-${stageNum}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              actions?.completeRestorationStage(stageNum);
                            }}
                          >
                            {t(locale, 'shop.commissionBtn')}
                          </button>
                        ) : (
                          <span className="glimmer-tag-neutral">
                            {t(locale, 'restoration.lockedBadge')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                },
              )}

              {(() => {
                const barnUnlocked = coopBuilt || restorationStage >= 2;
                const hasBarnItems = BARN_COMMISSION_COST.ingredients.every(
                  (ing) => countTotalItem(inventory, ing.itemId) >= ing.count,
                );
                const canCommissionBarn =
                  barnUnlocked && !barnBuilt && hasBarnItems && gold >= BARN_COMMISSION_COST.gold;
                return (
                  <div className="glimmer-shop-row" data-testid="smithy-barn-card">
                    <div className="glimmer-shop-item-info">
                      <span className="glimmer-ledger-icon-box">
                        <ItemIcon itemId="wool" size={26} />
                      </span>
                      <div className="glimmer-shop-item-text">
                        <strong>{t(locale, 'shop.barnCommissionTitle')}</strong>
                        <span className="glimmer-shop-item-sub">
                          {t(locale, 'shop.barnCommissionDesc')}
                        </span>
                        <div className="glimmer-recipe-ingredients">
                          {BARN_COMMISSION_COST.ingredients.map((ing) => {
                            const owned = countTotalItem(inventory, ing.itemId);
                            const ok = owned >= ing.count;
                            const ingDef = getItemDef(ing.itemId);
                            return (
                              <span
                                key={ing.itemId}
                                className={`glimmer-ingredient-chip${ok ? ' is-ready' : ' is-missing'}`}
                              >
                                <ItemIcon itemId={ing.itemId} size={14} />
                                <span>
                                  {ingDef ? translateKey(locale, ingDef.nameKey) : ing.itemId}{' '}
                                  {owned}/{ing.count}
                                </span>
                              </span>
                            );
                          })}
                          <span
                            className={`glimmer-ingredient-chip${gold >= BARN_COMMISSION_COST.gold ? ' is-ready' : ' is-missing'}`}
                          >
                            {gold}/{BARN_COMMISSION_COST.gold} g
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="glimmer-shop-row-actions">
                      {barnBuilt ? (
                        <span className="glimmer-tag-gold" data-testid="smithy-barn-built-badge">
                          {t(locale, 'restoration.doneBadge')}
                        </span>
                      ) : barnUnlocked ? (
                        <button
                          type="button"
                          className="glimmer-primary-btn glimmer-btn-compact"
                          disabled={!canCommissionBarn}
                          data-testid="smithy-commission-barn-btn"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            actions?.commissionBarn();
                          }}
                        >
                          {t(locale, 'shop.commissionBtn')}
                        </button>
                      ) : (
                        <span className="glimmer-tag-neutral">
                          {t(locale, 'shop.needCoop')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
