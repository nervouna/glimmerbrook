import { useState } from 'react';
import {
  type FestivalDefinition,
  type FestivalWishId,
  getFestivalForSeason,
} from '../content/festivals';
import { getItemDef } from '../content/items';
import { NPC_IDS, NPCS } from '../content/npcs';
import { type FestivalAudioCue, useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import {
  type FestivalParticipationResult,
  type FestivalScoreEvaluation,
  getEligibleFishEntrySlots,
  getFestivalParticipationKey,
  scoreDerbyFish,
} from '../sim/festivals';
import type { ItemStack } from '../sim/state';
import {
  DerbyReelOffGame,
  HarvestPlatterGame,
  LanternRhythmGame,
  PetalCatcherGame,
} from './FestivalMiniGames';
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
  bestScore?: number;
  result: FestivalParticipationResult | null;
  onParticipatePicnic: () => void;
  onSubmitFish: (slotIndex: number) => void;
  onSubmitHarvest: (slotIndex: number) => void;
  onReleaseLantern: (wishId: FestivalWishId) => void;
  onCompletePicnicMinigame?: (score: number) => void;
  onCompleteDerbyMinigame?: (totalScore: number) => void;
  onSubmitHarvestPlatter?: (slotIndices: number[]) => void;
  onCompleteLanternMinigame?: (wishId: FestivalWishId, harmonyScore: number) => void;
  onPlayCue?: (cue: FestivalAudioCue) => void;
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
  bestScore,
  result,
  onParticipatePicnic,
  onSubmitFish,
  onSubmitHarvest,
  onReleaseLantern,
  onCompletePicnicMinigame,
  onCompleteDerbyMinigame,
  onSubmitHarvestPlatter,
  onCompleteLanternMinigame,
  onPlayCue,
  onClose,
}: FestivalModalProps) {
  const [selectedWish, setSelectedWish] = useState<FestivalWishId>('abundant_harvest');
  const [derbyMode, setDerbyMode] = useState<'minigame' | 'fish'>('minigame');

  if (!open) {
    return null;
  }

  const hostDef = NPCS[festival.hostNpcId];
  const hostName = translateKey(locale, hostDef.nameKey);
  const seasonLabel = translateKey(locale, `seasons.${festival.season}`);
  const venueLabel = translateKey(locale, `zones.${festival.venue}`);
  const fishEntries = festival.id === 'firefly_derby' ? getEligibleFishEntrySlots(inventory) : [];
  const minigameSeed = year * 4099 + festival.season.length * 131 + 1024;

  const renderFishEntryRow = (
    slotIndex: number,
    stack: ItemStack,
    scored: FestivalScoreEvaluation,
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
            onSubmitFish(slotIndex);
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
          {res.isNewBest && (
            <span className="glimmer-tag-gold">{t(locale, 'festivals.newBestBadge')}</span>
          )}
          {res.submittedItems && res.submittedItems.length > 0 ? (
            res.submittedItems.map((item, idx) => {
              const def = getItemDef(item.itemId);
              return (
                <span key={`${idx}_${item.itemId}`} className="glimmer-festival-submitted-item">
                  <ItemIcon itemId={item.itemId} size={18} quality={item.quality} />
                  <span>
                    {def ? translateKey(locale, def.nameKey) : item.itemId}
                    {item.quality === 1 ? ' ★' : ''}
                  </span>
                </span>
              );
            })
          ) : (
            submittedDef && (
              <span className="glimmer-festival-submitted-item">
                <ItemIcon itemId={submittedDef.id} size={18} quality={res.submittedQuality ?? 0} />
                <span>{translateKey(locale, submittedDef.nameKey)}</span>
              </span>
            )
          )}
        </div>

        {res.platterEvaluation && (res.platterEvaluation.diversityBonus > 0 || res.platterEvaluation.starBonus > 0) && (
          <div className="glimmer-festival-reward-row">
            {res.platterEvaluation.diversityBonus > 0 && (
              <span className="glimmer-tag-gold">
                {translateKey(locale, 'festivals.diversityBonusLabel', {
                  bonus: res.platterEvaluation.diversityBonus,
                })}
              </span>
            )}
            {res.platterEvaluation.starBonus > 0 && (
              <span className="glimmer-tag-active">
                {translateKey(locale, 'festivals.starBonusLabel', {
                  bonus: res.platterEvaluation.starBonus,
                })}
              </span>
            )}
          </div>
        )}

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

        {res.judgeQuotes && (
          <div className="glimmer-festival-judge-quotes" data-testid="festival-judge-quotes">
            <strong>{t(locale, 'festivals.judgeVerdictsTitle')}</strong>
            <div className="glimmer-festival-quotes-grid">
              {NPC_IDS.map((npcId) => {
                const quoteKey = res.judgeQuotes?.[npcId];
                if (!quoteKey) return null;
                const npcDef = NPCS[npcId];
                const npcName = translateKey(locale, npcDef.nameKey);
                return (
                  <div key={npcId} className="glimmer-festival-quote-item">
                    <img
                      src={npcDef.portraits.happy}
                      alt={npcName}
                      width={28}
                      height={28}
                      className="glimmer-festival-quote-portrait"
                    />
                    <div className="glimmer-festival-quote-copy">
                      <strong>{npcName}</strong>
                      <span>{translateKey(locale, quoteKey)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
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
              {typeof bestScore === 'number' && bestScore > 0 && (
                <span className="glimmer-tag-gold" data-testid="festival-best-score">
                  {translateKey(locale, 'festivals.bestScoreBadge', { score: bestScore })}
                </span>
              )}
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
                <PetalCatcherGame
                  locale={locale}
                  seed={minigameSeed}
                  onPlayCue={onPlayCue}
                  onComplete={(score) => {
                    if (onCompletePicnicMinigame) {
                      onCompletePicnicMinigame(score);
                    } else {
                      onParticipatePicnic();
                    }
                  }}
                />
              )}

              {festival.id === 'firefly_derby' && (
                <div className="glimmer-festival-derby-wrap">
                  <div className="glimmer-shop-tabs">
                    <button
                      type="button"
                      className={`glimmer-shop-tab${derbyMode === 'minigame' ? ' is-active' : ''}`}
                      data-testid="derby-mode-minigame"
                      onClick={() => setDerbyMode('minigame')}
                    >
                      {t(locale, 'festivals.minigames.derbyTabLive')}
                    </button>
                    <button
                      type="button"
                      className={`glimmer-shop-tab${derbyMode === 'fish' ? ' is-active' : ''}`}
                      data-testid="derby-mode-fish"
                      onClick={() => setDerbyMode('fish')}
                    >
                      {t(locale, 'festivals.minigames.derbyTabFish')}
                    </button>
                  </div>

                  {derbyMode === 'minigame' ? (
                    <DerbyReelOffGame
                      locale={locale}
                      seed={minigameSeed}
                      onPlayCue={onPlayCue}
                      onComplete={(totalScore) => {
                        if (onCompleteDerbyMinigame) {
                          onCompleteDerbyMinigame(totalScore);
                        } else if (fishEntries[0]) {
                          onSubmitFish(fishEntries[0].slotIndex);
                        }
                      }}
                    />
                  ) : (
                    <div className="glimmer-festival-entry-list">
                      {fishEntries.length === 0 ? (
                        <p className="glimmer-shop-item-sub" data-testid="festival-empty-entries">
                          {t(locale, 'festivals.noFishHint')}
                        </p>
                      ) : (
                        fishEntries.map(({ slotIndex, stack }) =>
                          renderFishEntryRow(
                            slotIndex,
                            stack,
                            scoreDerbyFish(stack.itemId, stack.quality),
                          ),
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              {festival.id === 'harvest_tasting' && (
                <HarvestPlatterGame
                  locale={locale}
                  inventory={inventory}
                  onSubmitPlatter={(slotIndices) => {
                    if (onSubmitHarvestPlatter) {
                      onSubmitHarvestPlatter(slotIndices);
                    } else if (slotIndices[0] !== undefined) {
                      onSubmitHarvest(slotIndices[0]);
                    }
                  }}
                />
              )}

              {festival.id === 'lantern_night' && (
                <LanternRhythmGame
                  locale={locale}
                  selectedWish={selectedWish}
                  onSelectWish={setSelectedWish}
                  onPlayCue={onPlayCue}
                  onComplete={(wishId, harmonyScore) => {
                    if (onCompleteLanternMinigame) {
                      onCompleteLanternMinigame(wishId, harmonyScore);
                    } else {
                      onReleaseLantern(wishId);
                    }
                  }}
                />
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
  const festivalBestScores = useGameStore((s) => s.festivalBestScores);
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
      bestScore={festivalBestScores[festival.id]}
      result={result}
      onParticipatePicnic={() => actions?.participateFestivalPicnic()}
      onSubmitFish={(slotIndex) => actions?.submitFestivalDerbyFish(slotIndex)}
      onSubmitHarvest={(slotIndex) => actions?.submitFestivalHarvestEntry(slotIndex)}
      onReleaseLantern={(wishId) => actions?.releaseFestivalWishLantern(wishId)}
      onCompletePicnicMinigame={(score) => actions?.completeFestivalPicnicMinigame(score)}
      onCompleteDerbyMinigame={(totalScore) => actions?.completeFestivalDerbyMinigame(totalScore)}
      onSubmitHarvestPlatter={(slotIndices) => actions?.submitFestivalHarvestPlatter(slotIndices)}
      onCompleteLanternMinigame={(wishId, harmonyScore) =>
        actions?.completeFestivalLanternMinigame(wishId, harmonyScore)
      }
      onPlayCue={(cue) => actions?.playFestivalAudioCue(cue)}
      onClose={() => actions?.closeFestivalModal()}
    />
  );
}
