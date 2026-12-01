import { getItemDef } from '../content/items';
import { RESTORATION_REQUIREMENTS } from '../content/recipes';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { countTotalItem } from '../sim/crafting';
import {
  SHRINE_PILLARS,
  canAffordRestorationStage,
  getMatchingShrineSlots,
} from '../sim/restoration';
import type { ItemStack, ShrineOfferingsState, ShrinePillarId } from '../sim/state';
import { ItemIcon } from './ItemIcon';

export interface RestorationModalProps {
  open: boolean;
  locale: Locale;
  stage: 1 | 2 | 3 | 4;
  restorationStage: number;
  gold: number;
  inventory: ReadonlyArray<ItemStack | null>;
  shrineOfferings: ShrineOfferingsState;
  onCompleteStage: (stage: 1 | 2 | 3) => void;
  onOfferShrine: (pillar: ShrinePillarId, slotIndex?: number) => void;
  onOpenCelebration?: () => void;
  onSelectStage?: (stage: 1 | 2 | 3 | 4) => void;
  onClose: () => void;
}

export function RestorationModal({
  open,
  locale,
  stage,
  restorationStage,
  gold,
  inventory,
  shrineOfferings,
  onCompleteStage,
  onOfferShrine,
  onOpenCelebration,
  onSelectStage,
  onClose,
}: RestorationModalProps) {
  if (!open) {
    return null;
  }

  const req = RESTORATION_REQUIREMENTS.find((r) => r.stage === stage) ?? RESTORATION_REQUIREMENTS[0]!;
  const isCompleted = restorationStage >= stage;
  const isUnlockedNext = restorationStage >= stage - 1;
  const isLocked = !isCompleted && !isUnlockedNext;
  const rewardKey = `restoration.stage${stage}Reward`;

  const canAffordMaterials =
    stage !== 4 &&
    isUnlockedNext &&
    !isCompleted &&
    gold >= req.gold &&
    req.items.every((ing) => countTotalItem(inventory, ing.itemId) >= ing.count);

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-restoration-title"
      data-testid="restoration-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-restoration-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-restoration-title" className="glimmer-pause-title">
              {t(locale, 'restoration.modalTitle')}
            </h2>
            <span className="glimmer-ledger-subtitle">
              {translateKey(locale, 'restoration.stageProgress', { stage: restorationStage })}
            </span>
          </div>

          <div className="glimmer-shop-header-right">
            <span className="glimmer-gold-pill" data-testid="restoration-gold">
              <span className="glimmer-coin-dot" aria-hidden="true" />
              <span>{gold} g</span>
            </span>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="restoration-close"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
            >
              {t(locale, 'bulletin.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        {onSelectStage && (
          <div className="glimmer-tab-row" role="tablist">
            {([1, 2, 3, 4] as const).map((s) => {
              const sDone = restorationStage >= s;
              return (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={stage === s}
                  className={`glimmer-tab-btn${stage === s ? ' is-active' : ''}`}
                  data-testid={`restoration-stage-tab-${s}`}
                  onClick={() => onSelectStage(s)}
                >
                  {s}. {sDone ? '✓' : '·'}
                </button>
              );
            })}
          </div>
        )}

        <div className="glimmer-restoration-body">
          <div className="glimmer-restoration-hero">
            <div className="glimmer-restoration-hero-head">
              <div>
                <h3 className="glimmer-section-heading">{translateKey(locale, req.titleKey)}</h3>
                <p className="glimmer-shop-item-sub">{translateKey(locale, req.descKey)}</p>
              </div>
              <span
                className={
                  isCompleted
                    ? 'glimmer-tag-gold'
                    : isUnlockedNext
                      ? 'glimmer-tag-active'
                      : 'glimmer-tag-neutral'
                }
              >
                {t(
                  locale,
                  isCompleted
                    ? 'restoration.doneBadge'
                    : isUnlockedNext
                      ? 'restoration.activeBadge'
                      : 'restoration.lockedBadge',
                )}
              </span>
            </div>

            <div className="glimmer-restoration-reward-box">
              <strong>{t(locale, 'restoration.rewardLabel')}:</strong>{' '}
              <span>{translateKey(locale, rewardKey)}</span>
            </div>
          </div>

          {isLocked && (
            <div className="glimmer-smithy-pending-banner" data-testid="restoration-locked-banner">
              {translateKey(locale, 'restoration.needPrevStageHint', { stage: stage - 1 })}
            </div>
          )}

          {stage !== 4 ? (
            <div className="glimmer-restoration-materials-panel">
              <h4 className="glimmer-section-heading">
                {t(locale, 'restoration.requiredMaterials')}
              </h4>
              <div className="glimmer-recipe-ingredients">
                {req.items.map((ing) => {
                  const owned = countTotalItem(inventory, ing.itemId);
                  const ok = owned >= ing.count;
                  const def = getItemDef(ing.itemId);
                  return (
                    <span
                      key={ing.itemId}
                      className={`glimmer-ingredient-chip${ok ? ' is-ready' : ' is-missing'}`}
                    >
                      <ItemIcon itemId={ing.itemId} size={16} />
                      <span>
                        {def ? translateKey(locale, def.nameKey) : ing.itemId} {owned}/{ing.count}
                      </span>
                    </span>
                  );
                })}
                {req.gold > 0 && (
                  <span
                    className={`glimmer-ingredient-chip${gold >= req.gold ? ' is-ready' : ' is-missing'}`}
                  >
                    {gold}/{req.gold} g
                  </span>
                )}
              </div>

              {!isCompleted && (
                <div className="glimmer-restoration-actions">
                  <button
                    type="button"
                    className="glimmer-primary-btn"
                    disabled={!canAffordMaterials}
                    data-testid={`restoration-build-${stage}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onCompleteStage(stage);
                    }}
                  >
                    {t(locale, 'restoration.buildBtn')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="glimmer-shrine-section" data-testid="restoration-shrine-pillars">
              <p className="glimmer-shop-item-sub">{t(locale, 'restoration.shrineIntro')}</p>
              <div className="glimmer-shrine-grid">
                {SHRINE_PILLARS.map((pillar) => {
                  const lit = shrineOfferings[pillar];
                  const matches = !lit && !isLocked ? getMatchingShrineSlots(inventory, pillar) : [];
                  return (
                    <article
                      key={pillar}
                      className={`glimmer-shrine-pillar-card${lit ? ' is-lit' : ''}`}
                      data-testid={`shrine-pillar-${pillar}`}
                    >
                      <div className="glimmer-shrine-pillar-head">
                        <strong>{translateKey(locale, `restoration.pillars.${pillar}.title`)}</strong>
                        <span className={lit ? 'glimmer-tag-gold' : 'glimmer-tag-neutral'}>
                          {t(
                            locale,
                            lit ? 'restoration.pillarLitBadge' : 'restoration.pillarUnlitBadge',
                          )}
                        </span>
                      </div>
                      <span className="glimmer-shop-item-sub">
                        {translateKey(locale, `restoration.pillars.${pillar}.hint`)}
                      </span>

                      {!lit && !isLocked && (
                        <div className="glimmer-shrine-offers">
                          {matches.length === 0 ? (
                            <span className="glimmer-shop-item-sub">
                              {t(locale, 'restoration.noMatchingItem')}
                            </span>
                          ) : (
                            matches.map(({ slotIndex, stack }) => {
                              const def = getItemDef(stack.itemId);
                              return (
                                <button
                                  key={`${slotIndex}_${stack.itemId}`}
                                  type="button"
                                  className="glimmer-secondary-btn glimmer-btn-xs glimmer-offer-btn"
                                  data-testid={`offer-${pillar}-${stack.itemId}`}
                                  onClick={(e) => {
                                    e.currentTarget.blur();
                                    onOfferShrine(pillar, slotIndex);
                                  }}
                                >
                                  <ItemIcon
                                    itemId={stack.itemId}
                                    size={16}
                                    quality={stack.quality}
                                  />
                                  <span>
                                    {t(locale, 'restoration.offerItemBtn')}{' '}
                                    {def ? translateKey(locale, def.nameKey) : stack.itemId}
                                    {stack.quality === 1 ? ' ★' : ''}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {restorationStage >= 4 && onOpenCelebration && (
                <div className="glimmer-restoration-actions">
                  <button
                    type="button"
                    className="glimmer-primary-btn"
                    data-testid="restoration-replay-celebration"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenCelebration();
                    }}
                  >
                    {t(locale, 'restoration.viewCelebrationBtn')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConnectedRestorationModal() {
  const stage = useGameStore((s) => s.restorationModalStage);
  const locale = useGameStore((s) => s.locale);
  const restorationStage = useGameStore((s) => s.restorationStage);
  const gold = useGameStore((s) => s.gold);
  const inventory = useGameStore((s) => s.inventory);
  const shrineOfferings = useGameStore((s) => s.shrineOfferings);
  const actions = useGameStore((s) => s.actions);
  const setStage = useGameStore((s) => s.setRestorationModalStage);

  if (stage === null) {
    return null;
  }

  return (
    <RestorationModal
      open={true}
      locale={locale}
      stage={stage}
      restorationStage={restorationStage}
      gold={gold}
      inventory={inventory}
      shrineOfferings={shrineOfferings}
      onSelectStage={(nextStage) => {
        actions?.playUiClick();
        setStage(nextStage);
      }}
      onCompleteStage={(targetStage) => actions?.completeRestorationStage(targetStage)}
      onOfferShrine={(pillar, slotIndex) => actions?.offerShrinePillar(pillar, slotIndex)}
      onOpenCelebration={() => actions?.openCelebration()}
      onClose={() => actions?.closeRestorationModal()}
    />
  );
}

export { canAffordRestorationStage };
