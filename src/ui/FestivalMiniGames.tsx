import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FESTIVAL_WISH_IDS,
  type FestivalWishId,
} from '../content/festivals';
import { getItemDef } from '../content/items';
import type { FestivalAudioCue } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import {
  type DerbyChallengeState,
  type HarvestPlatterCategory,
  type LanternRhythmState,
  PETAL_CATCHER_DURATION_SEC,
  type PetalCatcherState,
  type PetalLane,
  createDerbyChallengeState,
  createLanternRhythmState,
  createPetalCatcherState,
  evaluateDerbyChallengeGrade,
  evaluateLanternRhythmGrade,
  evaluatePetalCatcherGrade,
  movePetalBasket,
  scoreHarvestPlatter,
  stepDerbyChallenge,
  stepLanternRhythm,
  stepPetalCatcher,
  triggerLanternPulse,
} from '../sim/festivalMinigames';
import { getEligibleHarvestPlatterSlots } from '../sim/festivals';
import type { ItemStack } from '../sim/state';
import { ItemIcon } from './ItemIcon';

export interface PetalCatcherGameProps {
  locale: Locale;
  seed: number;
  onPlayCue?: (cue: FestivalAudioCue) => void;
  onComplete: (score: number) => void;
}

export function PetalCatcherGame({
  locale,
  seed,
  onPlayCue,
  onComplete,
}: PetalCatcherGameProps) {
  const [started, setStarted] = useState(false);
  const [gameState, setGameState] = useState<PetalCatcherState>(() =>
    createPetalCatcherState(seed),
  );
  const lastEventSeqRef = useRef(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onPlayCueRef = useRef(onPlayCue);
  onCompleteRef.current = onComplete;
  onPlayCueRef.current = onPlayCue;

  useEffect(() => {
    setStarted(false);
    setGameState(createPetalCatcherState(seed));
    lastEventSeqRef.current = 0;
    completedRef.current = false;
  }, [seed]);

  useEffect(() => {
    if (!started || gameState.finished) {
      return;
    }
    let rafId = 0;
    let lastTime: number | null = null;

    const tick = (now: number) => {
      if (lastTime === null) {
        lastTime = now;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      setGameState((prev) => {
        if (prev.finished) return prev;
        const next = stepPetalCatcher(prev, dt);
        if (next.eventSeq > lastEventSeqRef.current && next.lastEvent) {
          lastEventSeqRef.current = next.eventSeq;
          onPlayCueRef.current?.({
            kind: 'petal_catch',
            itemKind: next.lastEvent.kind,
          });
        }
        if (next.finished && !completedRef.current) {
          completedRef.current = true;
          queueMicrotask(() => onCompleteRef.current(next.score));
        }
        return next;
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [started, gameState.finished]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        event.preventDefault();
        setStarted(true);
        setGameState((prev) => movePetalBasket(prev, prev.basketLane - 1));
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        event.preventDefault();
        setStarted(true);
        setGameState((prev) => movePetalBasket(prev, prev.basketLane + 1));
      } else if (event.code === 'Space' && !event.repeat && !started) {
        event.preventDefault();
        setStarted(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started]);

  const handleSelectLane = (lane: PetalLane) => {
    if (!started) {
      setStarted(true);
    }
    setGameState((prev) => movePetalBasket(prev, lane));
  };

  const grade = evaluatePetalCatcherGrade(gameState.score);
  const timerPct = Math.max(
    0,
    Math.min(100, (gameState.remainingSec / PETAL_CATCHER_DURATION_SEC) * 100),
  );

  return (
    <div className="glimmer-minigame-box" data-testid="petal-catcher-game">
      <div className="glimmer-minigame-hud">
        <div className="glimmer-minigame-stat-group">
          <span className="glimmer-tag-active" data-testid="petal-catcher-score">
            {translateKey(locale, 'festivals.scoreLabel', { score: gameState.score })}
          </span>
          <span className="glimmer-tag-gold">{translateKey(locale, `festivals.tiers.${grade}`)}</span>
        </div>
        <div className="glimmer-minigame-stat-group">
          <span className="glimmer-tag-neutral">
            {translateKey(locale, 'festivals.minigames.petalTimeLeft', {
              sec: gameState.remainingSec.toFixed(1),
            })}
          </span>
        </div>
      </div>

      <div className="glimmer-minigame-timer-track" aria-hidden="true">
        <div className="glimmer-minigame-timer-fill" style={{ width: `${timerPct}%` }} />
      </div>

      <div className="glimmer-petal-legend">
        <span className="glimmer-petal-chip is-pink">
          {t(locale, 'festivals.minigames.petalLegendPink')}
        </span>
        <span className="glimmer-petal-chip is-gold">
          {t(locale, 'festivals.minigames.petalLegendGold')}
        </span>
        <span className="glimmer-petal-chip is-twig">
          {t(locale, 'festivals.minigames.petalLegendTwig')}
        </span>
      </div>

      <div className="glimmer-petal-stage">
        {([0, 1, 2] as const).map((lane) => {
          const laneItems = gameState.items.filter((item) => item.lane === lane);
          const isBasketHere = gameState.basketLane === lane;
          return (
            <button
              key={lane}
              type="button"
              className={`glimmer-petal-lane${isBasketHere ? ' is-active' : ''}`}
              data-testid={`petal-lane-${lane}`}
              aria-label={translateKey(locale, 'festivals.minigames.petalLaneLabel', {
                lane: lane + 1,
              })}
              onClick={(e) => {
                e.currentTarget.blur();
                handleSelectLane(lane);
              }}
            >
              {laneItems.map((item) => (
                <span
                  key={item.id}
                  className={`glimmer-petal-token is-${item.kind}`}
                  style={{ top: `${Math.max(-4, Math.min(96, item.y * 100))}%` }}
                  aria-hidden="true"
                >
                  {item.kind === 'golden_blossom' ? '✿' : item.kind === 'pink_petal' ? '❀' : '🪵'}
                </span>
              ))}
              {isBasketHere && (
                <span className="glimmer-petal-basket" data-testid="petal-basket" aria-hidden="true">
                  🧺
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="glimmer-minigame-footer">
        <span className="glimmer-shop-item-sub">
          {t(locale, 'festivals.minigames.petalControlsHint')}
        </span>
        {!started && (
          <button
            type="button"
            className="glimmer-primary-btn glimmer-btn-compact"
            data-testid="petal-start-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              setStarted(true);
            }}
          >
            {t(locale, 'festivals.minigames.petalStartBtn')}
          </button>
        )}
      </div>
    </div>
  );
}

export interface DerbyReelOffGameProps {
  locale: Locale;
  seed: number;
  onPlayCue?: (cue: FestivalAudioCue) => void;
  onComplete: (totalScore: number) => void;
}

export function DerbyReelOffGame({
  locale,
  seed,
  onPlayCue,
  onComplete,
}: DerbyReelOffGameProps) {
  const [started, setStarted] = useState(false);
  const [holding, setHolding] = useState(false);
  const [derbyState, setDerbyState] = useState<DerbyChallengeState>(() =>
    createDerbyChallengeState(seed),
  );
  const holdingRef = useRef(false);
  const lastEventSeqRef = useRef(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onPlayCueRef = useRef(onPlayCue);
  onCompleteRef.current = onComplete;
  onPlayCueRef.current = onPlayCue;

  const setHoldingActive = useCallback((active: boolean) => {
    holdingRef.current = active;
    setHolding(active);
  }, []);

  useEffect(() => {
    setStarted(false);
    setHoldingActive(false);
    setDerbyState(createDerbyChallengeState(seed));
    lastEventSeqRef.current = 0;
    completedRef.current = false;
  }, [seed, setHoldingActive]);

  useEffect(() => {
    if (!started || derbyState.finished) {
      return;
    }
    let rafId = 0;
    let lastTime: number | null = null;

    const tick = (now: number) => {
      if (lastTime === null) {
        lastTime = now;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      setDerbyState((prev) => {
        if (prev.finished) return prev;
        const next = stepDerbyChallenge(prev, dt, holdingRef.current);
        if (next.eventSeq > lastEventSeqRef.current && next.lastCastResult) {
          lastEventSeqRef.current = next.eventSeq;
          onPlayCueRef.current?.({
            kind: 'derby_cast',
            caught: next.lastCastResult.caught,
          });
        }
        if (next.finished && !completedRef.current) {
          completedRef.current = true;
          queueMicrotask(() => onCompleteRef.current(next.totalScore));
        }
        return next;
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [started, derbyState.finished]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        event.preventDefault();
        if (!started) {
          setStarted(true);
        }
        setHoldingActive(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        event.preventDefault();
        setHoldingActive(false);
      }
    };
    const onPointerUp = () => setHoldingActive(false);
    const onBlur = () => setHoldingActive(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [started, setHoldingActive]);

  const grade = evaluateDerbyChallengeGrade(derbyState.totalScore);

  return (
    <div className="glimmer-minigame-box" data-testid="derby-reeloff-game">
      <div className="glimmer-minigame-hud">
        <div className="glimmer-minigame-stat-group">
          <span className="glimmer-tag-active" data-testid="derby-round-badge">
            {translateKey(locale, 'festivals.minigames.derbyRoundLabel', {
              round: derbyState.round,
              total: derbyState.totalRounds,
            })}
          </span>
          <span className="glimmer-tag-gold" data-testid="derby-total-score">
            {translateKey(locale, 'festivals.scoreLabel', { score: derbyState.totalScore })}
          </span>
          <span className="glimmer-tag-neutral">{translateKey(locale, `festivals.tiers.${grade}`)}</span>
        </div>
        <span className="glimmer-tag-neutral">
          {translateKey(locale, 'festivals.minigames.petalTimeLeft', {
            sec: derbyState.roundRemainingSec.toFixed(1),
          })}
        </span>
      </div>

      <div className="glimmer-derby-casts-row">
        {Array.from({ length: derbyState.totalRounds }, (_, idx) => {
          const cast = derbyState.castResults[idx];
          const isCurrent = !derbyState.finished && derbyState.round === idx + 1;
          return (
            <span
              key={idx}
              className={`glimmer-ingredient-chip${cast ? (cast.caught ? ' is-ready' : '') : isCurrent ? ' is-current' : ''}`}
            >
              {cast
                ? cast.caught
                  ? translateKey(locale, 'festivals.minigames.derbyCastCaught', {
                      round: cast.round,
                      score: cast.score,
                    })
                  : translateKey(locale, 'festivals.minigames.derbyCastMissed', {
                      round: cast.round,
                    })
                : translateKey(locale, 'festivals.minigames.derbyRoundLabel', {
                    round: idx + 1,
                    total: derbyState.totalRounds,
                  })}
            </span>
          );
        })}
      </div>

      <div className="glimmer-derby-stage">
        <div
          className="glimmer-derby-water-track"
          onPointerDown={(e) => {
            e.preventDefault();
            if (!started) setStarted(true);
            setHoldingActive(true);
          }}
        >
          <div
            className="glimmer-derby-catch-bar"
            style={{
              bottom: `${derbyState.barPos * 100}%`,
              height: `${derbyState.barHeight * 100}%`,
            }}
          />
          <div
            className="glimmer-derby-fish-target"
            style={{ bottom: `calc(${derbyState.fishPos * 100}% - 10px)` }}
          >
            🐟
          </div>
        </div>

        <div className="glimmer-derby-progress-track" aria-hidden="true">
          <div
            className="glimmer-derby-progress-fill"
            style={{ height: `${Math.round(derbyState.progress * 100)}%` }}
          />
        </div>

        <div className="glimmer-derby-controls-col">
          <p className="glimmer-shop-item-sub">
            {t(locale, 'festivals.minigames.derbyControlsHint')}
          </p>
          {!started ? (
            <button
              type="button"
              className="glimmer-primary-btn"
              data-testid="derby-start-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                setStarted(true);
              }}
            >
              {t(locale, 'festivals.minigames.derbyStartBtn')}
            </button>
          ) : (
            <button
              type="button"
              className={`glimmer-primary-btn${holding ? ' is-holding' : ''}`}
              data-testid="derby-hold-btn"
              onPointerDown={(e) => {
                e.preventDefault();
                setHoldingActive(true);
              }}
              onPointerUp={() => setHoldingActive(false)}
              onPointerLeave={() => setHoldingActive(false)}
            >
              {t(locale, 'festivals.minigames.derbyHoldBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export interface HarvestPlatterGameProps {
  locale: Locale;
  inventory: ReadonlyArray<ItemStack | null>;
  onSubmitPlatter: (slotIndices: number[]) => void;
}

const CATEGORY_LABEL_KEYS: Record<HarvestPlatterCategory, 'platterCatCrop' | 'platterCatArtisan' | 'platterCatDish'> = {
  crop: 'platterCatCrop',
  artisan: 'platterCatArtisan',
  consumable: 'platterCatDish',
};

export function HarvestPlatterGame({
  locale,
  inventory,
  onSubmitPlatter,
}: HarvestPlatterGameProps) {
  const entries = useMemo(() => getEligibleHarvestPlatterSlots(inventory), [inventory]);
  const [selectedSlots, setSelectedSlots] = useState<number[]>([]);

  const selectedEntries = useMemo(
    () =>
      selectedSlots
        .map((slotIndex) => entries.find((e) => e.slotIndex === slotIndex))
        .filter((e): e is NonNullable<typeof e> => e !== undefined),
    [selectedSlots, entries],
  );

  const previewEval = useMemo(
    () =>
      scoreHarvestPlatter(
        selectedEntries.map((e) => ({
          itemId: e.stack.itemId,
          quality: e.stack.quality,
        })),
      ),
    [selectedEntries],
  );

  const toggleSlot = (slotIndex: number) => {
    setSelectedSlots((prev) => {
      if (prev.includes(slotIndex)) {
        return prev.filter((s) => s !== slotIndex);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), slotIndex];
      }
      return [...prev, slotIndex];
    });
  };

  return (
    <div className="glimmer-minigame-box" data-testid="harvest-platter-game">
      <div className="glimmer-minigame-hud">
        <div className="glimmer-minigame-stat-group">
          <strong>{t(locale, 'festivals.minigames.platterTitle')}</strong>
        </div>
        <div className="glimmer-minigame-stat-group">
          <span className="glimmer-tag-active" data-testid="platter-projected-score">
            {translateKey(locale, 'festivals.minigames.platterProjectedScore', {
              score: previewEval.score,
            })}
          </span>
          <span className="glimmer-tag-gold">
            {translateKey(locale, `festivals.tiers.${previewEval.tier}`)}
          </span>
        </div>
      </div>

      <p className="glimmer-shop-item-sub">{t(locale, 'festivals.minigames.platterHint')}</p>

      <div className="glimmer-platter-slots">
        {[0, 1, 2].map((idx) => {
          const entry = selectedEntries[idx];
          const def = entry ? getItemDef(entry.stack.itemId) : undefined;
          return (
            <button
              key={idx}
              type="button"
              className={`glimmer-platter-slot${entry ? ' is-filled' : ''}`}
              data-testid={`platter-slot-${idx}`}
              disabled={!entry}
              onClick={() => {
                if (entry) toggleSlot(entry.slotIndex);
              }}
            >
              {entry && def ? (
                <>
                  <ItemIcon itemId={entry.stack.itemId} size={26} quality={entry.stack.quality} />
                  <span className="glimmer-platter-slot-name">
                    {translateKey(locale, def.nameKey)}
                    {entry.stack.quality === 1 ? ' ★' : ''}
                  </span>
                  {entry.category && (
                    <span className="glimmer-tag-neutral">
                      {t(locale, `festivals.minigames.${CATEGORY_LABEL_KEYS[entry.category]}`)}
                    </span>
                  )}
                </>
              ) : (
                <span className="glimmer-shop-item-sub">
                  {t(locale, 'festivals.minigames.platterSlotEmpty')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="glimmer-platter-synergy-row">
        {(['crop', 'artisan', 'consumable'] as const).map((cat) => {
          const active = previewEval.categories.includes(cat);
          return (
            <span
              key={cat}
              className={`glimmer-ingredient-chip${active ? ' is-ready' : ''}`}
            >
              {t(locale, `festivals.minigames.${CATEGORY_LABEL_KEYS[cat]}`)}
            </span>
          );
        })}
        {previewEval.diversityBonus > 0 && (
          <span className="glimmer-tag-gold">
            {translateKey(locale, 'festivals.diversityBonusLabel', {
              bonus: previewEval.diversityBonus,
            })}
          </span>
        )}
        {previewEval.starBonus > 0 && (
          <span className="glimmer-tag-active">
            {translateKey(locale, 'festivals.starBonusLabel', {
              bonus: previewEval.starBonus,
            })}
          </span>
        )}
      </div>

      <div className="glimmer-festival-entry-list">
        {entries.length === 0 ? (
          <p className="glimmer-shop-item-sub" data-testid="festival-empty-entries">
            {t(locale, 'festivals.noHarvestHint')}
          </p>
        ) : (
          entries.map(({ slotIndex, stack, score, category }) => {
            const def = getItemDef(stack.itemId);
            const isSelected = selectedSlots.includes(slotIndex);
            return (
              <div
                key={`${slotIndex}_${stack.itemId}`}
                className={`glimmer-shop-row${isSelected ? ' is-selected' : ''}`}
              >
                <div className="glimmer-shop-item-info">
                  <ItemIcon itemId={stack.itemId} size={28} quality={stack.quality} />
                  <div className="glimmer-shop-item-text">
                    <strong>
                      {def ? translateKey(locale, def.nameKey) : stack.itemId}
                      {stack.quality === 1 ? ' ★' : ''}
                      {stack.count > 1 ? ` ×${stack.count}` : ''}
                    </strong>
                    <div className="glimmer-festival-entry-tags">
                      {category && (
                        <span className="glimmer-tag-neutral">
                          {t(locale, `festivals.minigames.${CATEGORY_LABEL_KEYS[category]}`)}
                        </span>
                      )}
                      <span className="glimmer-tag-gold">
                        {translateKey(locale, 'festivals.scoreLabel', { score })}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className={`${isSelected ? 'glimmer-secondary-btn' : 'glimmer-primary-btn'} glimmer-btn-compact`}
                  data-testid={`festival-platter-pick-${slotIndex}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleSlot(slotIndex);
                  }}
                >
                  {isSelected ? '✓' : '+'}
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="glimmer-festival-actions-row">
        <button
          type="button"
          className="glimmer-primary-btn"
          data-testid="festival-submit-platter-btn"
          disabled={selectedEntries.length === 0}
          onClick={(e) => {
            e.currentTarget.blur();
            if (selectedEntries.length > 0) {
              onSubmitPlatter(selectedEntries.map((entry) => entry.slotIndex));
            }
          }}
        >
          {t(locale, 'festivals.minigames.platterSubmitBtn')}
        </button>
      </div>
    </div>
  );
}

export interface LanternRhythmGameProps {
  locale: Locale;
  selectedWish: FestivalWishId;
  onSelectWish: (wishId: FestivalWishId) => void;
  onPlayCue?: (cue: FestivalAudioCue) => void;
  onComplete: (wishId: FestivalWishId, harmonyScore: number) => void;
}

export function LanternRhythmGame({
  locale,
  selectedWish,
  onSelectWish,
  onPlayCue,
  onComplete,
}: LanternRhythmGameProps) {
  const [started, setStarted] = useState(false);
  const [rhythmState, setRhythmState] = useState<LanternRhythmState>(() =>
    createLanternRhythmState(),
  );
  const lastEventSeqRef = useRef(0);
  const completedRef = useRef(false);
  const wishRef = useRef(selectedWish);
  const onCompleteRef = useRef(onComplete);
  const onPlayCueRef = useRef(onPlayCue);
  wishRef.current = selectedWish;
  onCompleteRef.current = onComplete;
  onPlayCueRef.current = onPlayCue;

  const handleTrigger = useCallback(() => {
    if (!started) {
      setStarted(true);
      return;
    }
    setRhythmState((prev) => {
      const next = triggerLanternPulse(prev);
      if (next.eventSeq > lastEventSeqRef.current && next.lastRelease) {
        lastEventSeqRef.current = next.eventSeq;
        onPlayCueRef.current?.({
          kind: 'lantern_release',
          rating: next.lastRelease.rating,
        });
      }
      if (next.finished && !completedRef.current) {
        completedRef.current = true;
        queueMicrotask(() => onCompleteRef.current(wishRef.current, next.score));
      }
      return next;
    });
  }, [started]);

  useEffect(() => {
    if (!started || rhythmState.finished) {
      return;
    }
    let rafId = 0;
    let lastTime: number | null = null;

    const tick = (now: number) => {
      if (lastTime === null) {
        lastTime = now;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      setRhythmState((prev) => stepLanternRhythm(prev, dt));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [started, rhythmState.finished]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        handleTrigger();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTrigger]);

  const grade = evaluateLanternRhythmGrade(rhythmState.score);
  const ringScale = 0.45 + rhythmState.pulse * 0.7;

  return (
    <div className="glimmer-festival-wish-section" data-testid="lantern-rhythm-game">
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
              onClick={() => onSelectWish(wishId)}
            >
              <strong>{translateKey(locale, `festivals.wishes.${wishId}.title`)}</strong>
              <span className="glimmer-shop-item-sub">
                {translateKey(locale, `festivals.wishes.${wishId}.desc`)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="glimmer-minigame-box">
        <div className="glimmer-minigame-hud">
          <div className="glimmer-minigame-stat-group">
            <span className="glimmer-tag-active" data-testid="lantern-count-badge">
              {translateKey(locale, 'festivals.minigames.lanternCountLabel', {
                done: rhythmState.releasedCount,
                total: rhythmState.totalLanterns,
              })}
            </span>
            <span className="glimmer-tag-gold" data-testid="lantern-score-badge">
              {translateKey(locale, 'festivals.scoreLabel', { score: rhythmState.score })}
            </span>
            <span className="glimmer-tag-neutral">
              {translateKey(locale, `festivals.tiers.${grade}`)}
            </span>
          </div>
          {rhythmState.lastRelease && (
            <span className="glimmer-tag-gold">
              {rhythmState.lastRelease.rating === 'perfect'
                ? t(locale, 'festivals.minigames.lanternPerfect')
                : rhythmState.lastRelease.rating === 'warm'
                  ? t(locale, 'festivals.minigames.lanternWarm')
                  : t(locale, 'festivals.minigames.lanternGentle')}
            </span>
          )}
        </div>

        <div className="glimmer-lantern-sky-row" aria-hidden="true">
          {Array.from({ length: rhythmState.totalLanterns }, (_, idx) => {
            const rel = rhythmState.releases[idx];
            return (
              <span
                key={idx}
                className={`glimmer-lantern-pip${rel ? ` is-lit is-${rel.rating}` : ''}`}
              >
                🏮
              </span>
            );
          })}
        </div>

        <div
          className="glimmer-lantern-ember-stage"
          onClick={() => handleTrigger()}
          role="presentation"
        >
          <div className="glimmer-lantern-ember-ring-target" />
          <div
            className="glimmer-lantern-ember-ring-pulse"
            style={{ transform: `scale(${ringScale.toFixed(3)})` }}
          />
          <span className="glimmer-lantern-ember-core" aria-hidden="true">
            🏮
          </span>
        </div>

        <div className="glimmer-lantern-pulse-bar" aria-hidden="true">
          <div className="glimmer-lantern-warm-zone" />
          <div className="glimmer-lantern-perfect-zone" />
          <div
            className="glimmer-lantern-pulse-marker"
            style={{ left: `${Math.round(rhythmState.pulse * 100)}%` }}
          />
        </div>

        <div className="glimmer-minigame-footer">
          <span className="glimmer-shop-item-sub">
            {t(locale, 'festivals.minigames.lanternControlsHint')}
          </span>
          {!started ? (
            <button
              type="button"
              className="glimmer-primary-btn"
              data-testid="lantern-start-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                setStarted(true);
              }}
            >
              {t(locale, 'festivals.minigames.lanternStartBtn')}
            </button>
          ) : (
            <button
              type="button"
              className="glimmer-primary-btn"
              data-testid="festival-release-lantern-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                handleTrigger();
              }}
            >
              {t(locale, 'festivals.minigames.lanternReleaseBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
