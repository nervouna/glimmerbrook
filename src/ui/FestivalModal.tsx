import { useState } from 'react';
import {
  FESTIVAL_WISH_IDS,
  type FestivalDefinition,
  type FestivalWishId,
  getFestivalForSeason,
} from '../content/festivals';
import { getItemDef } from '../content/items';
import { NPC_IDS, NPCS } from '../content/npcs';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import {
  type FestivalParticipationResult,
  type FestivalScoreEvaluation,
  getEligibleFishEntrySlots,
  getEligibleHarvestEntrySlots,
  getFestivalParticipationKey,
  scoreDerbyFish,
  scoreHarvestEntry,
} from '../sim/festivals';
import type { ItemStack } from '../sim/state';
import { ItemIcon } from './ItemIcon';

export interface FestivalModalProps {
  open: boolean;
  locale: Locale;
  festival: FestivalDefinition;
  year: number;
  gold: number;
  stamina: number;
  maxStamina: number;
  inventory: ReadonlyArray<ItemStack | null>;
  alreadyParticipated: boolean;
  result: FestivalParticipationResult | null;
  onParticipatePicnic: () => void;
  onSubmitFish: (slotIndex: number) => void;
  onSubmitHarvest: (slotIndex: number) => void;
  onReleaseLantern: (wishId: FestivalWishId) => void;
  onClose: () => void;
}

export function FestivalModal({
  open,
  locale,
  festival,
  year,
  gold,
  stamina,
  maxStamina,
  inventory,
  alreadyParticipated,
  result,
  onParticipatePicnic,
  onSubmitFish,
  onSubmitHarvest,
  onReleaseLantern,
  onClose,
}: FestivalModalProps) {
  const [selectedWish, setSelectedWish] = useState<FestivalWishId>('abundant_harvest');

  if (!open) {
    return null;
  }

  const hostDef = NPCS[festival.hostNpcId];
  const hostName = translateKey(locale, hostDef.nameKey);
  const seasonLabel = translateKey(locale, `seasons.${festival.season}`);
  const venueLabel = translateKey(locale, `zones.${festival.venue}`);

  const submissionConfig =
    festival.id === 'firefly_derby'
      ? {
          entries: getEligibleFishEntrySlots(inventory),
          emptyHintKey: 'festivals.noFishHint' as const,
          scoreFn: scoreDerbyFish,
          onSubmit: onSubmitFish,
        }
      : festival.id === 'harvest_tasting'
        ? {
            entries: getEligibleHarvestEntrySlots(inventory),
            emptyHintKey: 'festivals.noHarvestHint' as const,
            scoreFn: scoreHarvestEntry,
            onSubmit: onSubmitHarvest,
          }
        : null;

  const renderEntryRow = (
    slotIndex: number,
    stack: ItemStack,
    scored: FestivalScoreEvaluation,
    onSubmit: (slot: number) => void,
  ) => {
    const def = getItemDef(stack.itemId);
    return (
      <div key={`${slotIndex}_${stack.itemId}`} className="glimmer-shop-row">
        <div className="glimmer-shop-item-info">
          <ItemIcon itemId={stack.itemId} size={28} quality={stack.quality} />
          <div className="glimmer-shop-item-text">
            <strong>
              {def ? translateKey(locale, def.nameKey) : stack.itemId}
              {stack.quality === 1 ? ' ★' : ''}
              {stack.count > 1 ? ` ×${stack.count}` : ''}
            </strong>
            <div className="glimmer-festival-entry-tags">
              <span className="glimmer-tag-neutral">
                {translateKey(locale, 'festivals.scoreLabel', { score: scored.score })}
              </span>
              <span className="glimmer-tag-gold">
                {translateKey(locale, `festivals.tiers.${scored.tier}`)}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="glimmer-primary-btn glimmer-btn-compact"
          data-testid={`festival-submit-slot-${slotIndex}`}
          onClick={(e) => {
            e.currentTarget.blur();
            onSubmit(slotIndex);
          }}
        >
          {t(locale, 'festivals.submitBtn')}
        </button>
      </div>
    );
  };

  const renderResultBanner = (res: FestivalParticipationResult) => {
    const tier = res.tier ?? 'special';
    const submittedDef = res.submittedItemId ? getItemDef(res.submittedItemId) : undefined;
    const rewardItemId =
      res.rewardItemId ??
      (res.festivalId === 'blossom_picnic'
        ? 'honey_bun'
        : res.festivalId === 'lantern_night'
          ? 'starlight_jam'
          : null);
    const rewardItemCount = res.rewardItemCount ?? (res.festivalId === 'blossom_picnic' ? 2 : 1);
    const rewardItemDef = rewardItemId ? getItemDef(rewardItemId) : undefined;

    return (
      <div className="glimmer-festival-result-banner" data-testid="festival-result-banner">
        <div className="glimmer-festival-result-head">
          <span className="glimmer-tag-gold">{translateKey(locale, `festivals.tiers.${tier}`)}</span>
          {typeof res.score === 'number' && (
            <span className="glimmer-tag-active">
              {translateKey(locale, 'festivals.scoreLabel', { score: res.score })}
            </span>
          )}
          {submittedDef && (
            <span className="glimmer-festival-submitted-item">
              <ItemIcon itemId={submittedDef.id} size={18} quality={res.submittedQuality ?? 0} />
              <span>{translateKey(locale, submittedDef.nameKey)}</span>
            </span>
          )}
        </div>

        {res.wishId && (
          <p className="glimmer-festival-wish-blessing">
            {translateKey(locale, `festivals.wishes.${res.wishId}.blessing`)}
          </p>
        )}

        <div className="glimmer-festival-reward-row">
          {res.goldReward > 0 && (
            <span className="glimmer-tag-gold">
              {translateKey(locale, 'festivals.goldReward', { gold: res.goldReward })}
            </span>
          )}
          {res.friendshipBonus > 0 && (
            <span className="glimmer-tag-active">
              {translateKey(locale, 'festivals.friendshipAllReward', {
                points: res.friendshipBonus,
              })}
            </span>
          )}
          {res.staminaRestored !== undefined && res.staminaRestored > 0 && (
            <span className="glimmer-tag-active">{t(locale, 'festivals.staminaFullReward')}</span>
          )}
          {rewardItemDef && (
            <span className="glimmer-ingredient-chip is-ready">
              <ItemIcon itemId={rewardItemDef.id} size={16} />
              <span>
                {translateKey(locale, rewardItemDef.nameKey)} ×{rewardItemCount}
              </span>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-festival-title"
      data-testid="festival-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-festival-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-festival-title" className="glimmer-pause-title">
              {translateKey(locale, festival.nameKey)}
            </h2>
            <div className="glimmer-festival-meta-tags">
              <span className="glimmer-ledger-subtitle">
                {translateKey(locale, 'festivals.yearDayLabel', { year, season: seasonLabel })}
              </span>
              <span className="glimmer-tag-neutral">{venueLabel}</span>
            </div>
          </div>

          <div className="glimmer-shop-header-right">
            <span className="glimmer-tag-neutral">
              {t(locale, 'hud.stamina')} {Math.round(stamina)}/{maxStamina}
            </span>
            <span className="glimmer-gold-pill" data-testid="festival-gold">
              <span className="glimmer-coin-dot" aria-hidden="true" />
              <span>{gold} g</span>
            </span>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="festival-close-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
            >
              {t(locale, 'festivals.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        <div className="glimmer-festival-body">
          <section className="glimmer-restoration-hero">
            <div className="glimmer-festival-hero-top">
              <div className="glimmer-festival-portrait-frame">
                <img
                  src={hostDef.portraits.happy}
                  alt={hostName}
                  width={56}
                  height={56}
                  className="glimmer-festival-portrait"
                />
              </div>
              <div className="glimmer-festival-hero-copy">
                <h3 className="glimmer-section-heading">
                  {translateKey(locale, festival.subtitleKey)}
                </h3>
                <p className="glimmer-shop-item-sub">{translateKey(locale, festival.descKey)}</p>
                <p className="glimmer-festival-host-quote">
                  <strong>{hostName}:</strong> {translateKey(locale, festival.hostQuoteKey)}
                </p>
              </div>
            </div>
          </section>

          <section className="glimmer-festival-villagers-panel">
            <h3 className="glimmer-section-heading">{t(locale, 'festivals.gatheredTitle')}</h3>
            <div className="glimmer-festival-villagers">
              {NPC_IDS.map((npcId) => {
                const def = NPCS[npcId];
                const name = translateKey(locale, def.nameKey);
                const role = translateKey(locale, def.roleKey);
                const isHost = npcId === festival.hostNpcId;
                return (
                  <article
                    key={npcId}
                    className={`glimmer-festival-villager-card${isHost ? ' is-host' : ''}`}
                    data-testid={`festival-villager-${npcId}`}
                  >
                    <div className="glimmer-festival-portrait-frame">
                      <img
                        src={def.portraits.happy}
                        alt={name}
                        width={56}
                        height={56}
                        className="glimmer-festival-portrait"
                      />
                    </div>
                    <div className="glimmer-festival-villager-meta">
                      <div className="glimmer-festival-villager-name-row">
                        <strong>{name}</strong>
                        {isHost && (
                          <span className="glimmer-tag-gold">{t(locale, 'festivals.hostBadge')}</span>
                        )}
                      </div>
                      <span className="glimmer-shop-item-sub">{role}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {result && renderResultBanner(result)}

          {alreadyParticipated && !result && (
            <div className="glimmer-smithy-pending-banner" data-testid="festival-done-banner">
              {t(locale, 'festivals.alreadyDoneBanner')}
            </div>
          )}

          {!alreadyParticipated && !result && (
            <section
              className="glimmer-restoration-materials-panel"
              data-testid="festival-activity-panel"
            >
              <h3 className="glimmer-section-heading">
                {translateKey(locale, festival.activityTitleKey)}
              </h3>
              <p className="glimmer-shop-item-sub">
                {translateKey(locale, festival.activityDescKey)}
              </p>

              {festival.id === 'blossom_picnic' && (
                <div className="glimmer-festival-actions-row">
                  <button
                    type="button"
                    className="glimmer-primary-btn"
                    data-testid="festival-picnic-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onParticipatePicnic();
                    }}
                  >
                    {t(locale, 'festivals.blossom_picnic.actionBtn')}
                  </button>
                </div>
              )}

              {submissionConfig && (
                <div className="glimmer-festival-entry-list">
                  {submissionConfig.entries.length === 0 ? (
                    <p className="glimmer-shop-item-sub" data-testid="festival-empty-entries">
                      {t(locale, submissionConfig.emptyHintKey)}
                    </p>
                  ) : (
                    submissionConfig.entries.map(({ slotIndex, stack }) =>
                      renderEntryRow(
                        slotIndex,
                        stack,
                        submissionConfig.scoreFn(stack.itemId, stack.quality),
                        submissionConfig.onSubmit,
                      ),
                    )
                  )}
                </div>
              )}

              {festival.id === 'lantern_night' && (
                <div className="glimmer-festival-wish-section">
                  <div className="glimmer-festival-wish-grid">
                    {FESTIVAL_WISH_IDS.map((wishId) => {
                      const active = selectedWish === wishId;
                      return (
                        <button
                          key={wishId}
                          type="button"
                          aria-pressed={active}
                          className={`glimmer-festival-wish-card${active ? ' is-selected' : ''}`}
                          data-testid={`festival-wish-${wishId}`}
                          onClick={() => setSelectedWish(wishId)}
                        >
                          <strong>{translateKey(locale, `festivals.wishes.${wishId}.title`)}</strong>
                          <span className="glimmer-shop-item-sub">
                            {translateKey(locale, `festivals.wishes.${wishId}.desc`)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="glimmer-festival-actions-row">
                    <button
                      type="button"
                      className="glimmer-primary-btn"
                      data-testid="festival-release-lantern-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onReleaseLantern(selectedWish);
                      }}
                    >
                      {t(locale, 'festivals.lantern_night.actionBtn')}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConnectedFestivalModal() {
  const open = useGameStore((s) => s.festivalModalOpen);
  const result = useGameStore((s) => s.festivalResult);
  const locale = useGameStore((s) => s.locale);
  const season = useGameStore((s) => s.season);
  const year = useGameStore((s) => s.year);
  const gold = useGameStore((s) => s.gold);
  const stamina = useGameStore((s) => s.stamina);
  const maxStamina = useGameStore((s) => s.maxStamina);
  const inventory = useGameStore((s) => s.inventory);
  const participatedFestivals = useGameStore((s) => s.participatedFestivals);
  const actions = useGameStore((s) => s.actions);

  if (!open) {
    return null;
  }

  const festival = getFestivalForSeason(season);
  const alreadyParticipated = participatedFestivals.includes(
    getFestivalParticipationKey(year, season),
  );

  return (
    <FestivalModal
      open={open}
      locale={locale}
      festival={festival}
      year={year}
      gold={gold}
      stamina={stamina}
      maxStamina={maxStamina}
      inventory={inventory}
      alreadyParticipated={alreadyParticipated}
      result={result}
      onParticipatePicnic={() => actions?.participateFestivalPicnic()}
      onSubmitFish={(slotIndex) => actions?.submitFestivalDerbyFish(slotIndex)}
      onSubmitHarvest={(slotIndex) => actions?.submitFestivalHarvestEntry(slotIndex)}
      onReleaseLantern={(wishId) => actions?.releaseFestivalWishLantern(wishId)}
      onClose={() => actions?.closeFestivalModal()}
    />
  );
}
