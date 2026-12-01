import { useCallback, useEffect, useState } from 'react';
import { getHeartEventById } from '../content/heartEvents';
import { getItemDef } from '../content/items';
import { NPCS } from '../content/npcs';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import type { NpcExpression } from '../sim/state';
import { ItemIcon } from './ItemIcon';

type TheaterPhase = 'beats' | 'choice' | 'response' | 'closing' | 'summary';

export interface HeartEventModalProps {
  open: boolean;
  locale: Locale;
  eventId: string;
  isReplay: boolean;
  instantReveal?: boolean;
  onCompleteChoice: (eventId: string, choiceIndex: number) => void;
  onClose: () => void;
}

export function HeartEventModal({
  open,
  locale,
  eventId,
  isReplay,
  instantReveal = false,
  onCompleteChoice,
  onClose,
}: HeartEventModalProps) {
  const event = getHeartEventById(eventId);

  const [phase, setPhase] = useState<TheaterPhase>('beats');
  const [beatIndex, setBeatIndex] = useState(0);
  const [selectedChoiceIndex, setSelectedChoiceIndex] = useState<0 | 1 | null>(null);
  const [revealedChars, setRevealedChars] = useState(0);

  useEffect(() => {
    if (!open) {
      return;
    }
    setPhase('beats');
    setBeatIndex(0);
    setSelectedChoiceIndex(null);
    setRevealedChars(0);
  }, [open, eventId]);

  const currentBeat = event?.beats[beatIndex] ?? event?.beats[0];
  const chosenOption =
    event && selectedChoiceIndex !== null ? event.choices[selectedChoiceIndex] : null;

  let activeText = '';
  let activeExpression: NpcExpression = 'happy';
  let activeSpeaker: 'narrator' | 'npc' = 'npc';

  if (event) {
    if (phase === 'beats' && currentBeat) {
      activeText = translateKey(locale, currentBeat.textKey);
      activeExpression = currentBeat.expression;
      activeSpeaker = currentBeat.speaker === 'narrator' ? 'narrator' : 'npc';
    } else if (phase === 'choice') {
      activeText = translateKey(locale, event.choicePromptKey);
      activeExpression = event.beats[event.beats.length - 1]?.expression ?? 'neutral';
      activeSpeaker = 'narrator';
    } else if (phase === 'response' && chosenOption) {
      activeText = translateKey(locale, chosenOption.responseTextKey);
      activeExpression = chosenOption.responseExpression;
      activeSpeaker = 'npc';
    } else if (phase === 'closing') {
      activeText = translateKey(locale, event.closingBeat.textKey);
      activeExpression = event.closingBeat.expression;
      activeSpeaker = event.closingBeat.speaker === 'narrator' ? 'narrator' : 'npc';
    } else if (phase === 'summary') {
      activeText = '';
      activeExpression = 'happy';
      activeSpeaker = 'npc';
    }
  }

  useEffect(() => {
    if (!open || !event) {
      return;
    }
    if (instantReveal || phase === 'summary') {
      setRevealedChars(activeText.length);
      return;
    }
    setRevealedChars(0);
    const timer = window.setInterval(() => {
      setRevealedChars((prev) => {
        if (prev >= activeText.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 16);
    return () => {
      window.clearInterval(timer);
    };
  }, [open, event, phase, beatIndex, selectedChoiceIndex, activeText, instantReveal]);

  const isTypingDone = revealedChars >= activeText.length;

  const advanceStory = useCallback(() => {
    if (!event) return;
    if (!isTypingDone) {
      setRevealedChars(activeText.length);
      return;
    }
    if (phase === 'beats') {
      if (beatIndex + 1 < event.beats.length) {
        setBeatIndex((prev) => prev + 1);
      } else {
        setPhase('choice');
      }
      return;
    }
    if (phase === 'response') {
      setPhase('closing');
      return;
    }
    if (phase === 'closing') {
      setPhase('summary');
      return;
    }
    if (phase === 'summary') {
      onClose();
    }
  }, [event, isTypingDone, activeText.length, phase, beatIndex, onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Enter') {
        return;
      }
      if (e.target instanceof HTMLButtonElement) {
        return;
      }
      if (phase === 'choice') {
        if (!isTypingDone) {
          e.preventDefault();
          setRevealedChars(activeText.length);
        }
        return;
      }
      e.preventDefault();
      advanceStory();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, phase, isTypingDone, activeText.length, advanceStory]);

  if (!open || !event) {
    return null;
  }

  const npcDef = NPCS[event.npcId];
  const npcName = translateKey(locale, npcDef.nameKey);
  const npcRole = translateKey(locale, npcDef.roleKey);
  const eventTitle = translateKey(locale, event.titleKey);
  const eventLocation = translateKey(locale, event.locationKey);
  const portraitSrc = npcDef.portraits[activeExpression];
  const visibleText = activeText.slice(0, revealedChars);
  const rewardDef = getItemDef(event.rewardItem.itemId);
  const rewardName = rewardDef ? translateKey(locale, rewardDef.nameKey) : event.rewardItem.itemId;
  const unlockedRecipeName = translateKey(locale, `heartEvents.recipes.${event.unlockedRecipeId}`);

  const handleSelectChoice = (idx: 0 | 1) => {
    setSelectedChoiceIndex(idx);
    setPhase('response');
    onCompleteChoice(event.id, idx);
  };

  return (
    <div
      className="glimmer-modal-backdrop glimmer-heart-theater-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-heart-event-title"
      data-testid="heart-event-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && phase === 'summary') {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-heart-theater-card">
        <header className="glimmer-heart-theater-header">
          <div className="glimmer-heart-theater-title-col">
            <div className="glimmer-heart-theater-badges">
              <span className="glimmer-heart-tier-pill">
                ♥ {translateKey(locale, 'heartEvents.tierLabel', { hearts: event.requiredHearts })}
              </span>
              <span className="glimmer-heart-location-pill" data-testid="heart-event-location">
                {eventLocation}
              </span>
              {isReplay && (
                <span className="glimmer-tag-neutral" data-testid="heart-event-replay-badge">
                  ↺ {t(locale, 'heartEvents.memoryReplayBadge')}
                </span>
              )}
            </div>
            <h2 id="glimmer-heart-event-title" className="glimmer-heart-theater-title">
              {eventTitle}
            </h2>
          </div>

          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-xs"
            data-testid="heart-event-skip-close"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
          >
            {t(locale, 'bulletin.closeBtn')} (Esc)
          </button>
        </header>

        {phase !== 'summary' ? (
          <div
            className={`glimmer-heart-stage${phase === 'choice' ? '' : ' is-clickable'}`}
            onClick={() => {
              if (phase !== 'choice') {
                advanceStory();
              } else if (!isTypingDone) {
                setRevealedChars(activeText.length);
              }
            }}
          >
            <div className="glimmer-heart-portrait-col">
              <div className="glimmer-heart-portrait-frame">
                <img
                  src={portraitSrc}
                  alt={npcName}
                  width={128}
                  height={128}
                  className="glimmer-heart-portrait"
                  data-testid="heart-event-portrait"
                />
              </div>
              <span className="glimmer-heart-portrait-caption">{npcName}</span>
            </div>

            <div className="glimmer-heart-dialogue-col">
              <div className="glimmer-heart-speaker-row">
                <strong className="glimmer-heart-speaker-name">
                  {activeSpeaker === 'narrator' ? t(locale, 'heartEvents.narratorLabel') : npcName}
                </strong>
                {activeSpeaker === 'npc' && (
                  <span className="glimmer-dialogue-role">{npcRole}</span>
                )}
                {phase === 'beats' && (
                  <span className="glimmer-heart-step-count">
                    {beatIndex + 1} / {event.beats.length}
                  </span>
                )}
              </div>

              <p
                className={`glimmer-heart-story-text${activeSpeaker === 'narrator' ? ' is-narrator' : ''}`}
                data-testid="heart-event-text"
              >
                {visibleText}
              </p>

              {phase === 'choice' && isTypingDone && (
                <div
                  className="glimmer-heart-choices"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="glimmer-heart-choice-label">
                    {t(locale, 'heartEvents.choicePromptLabel')}
                  </span>
                  {event.choices.map((choice, idx) => (
                    <button
                      key={choice.labelKey}
                      type="button"
                      className="glimmer-heart-choice-btn"
                      data-testid={`heart-event-choice-${idx}`}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleSelectChoice(idx as 0 | 1);
                      }}
                    >
                      {translateKey(locale, choice.labelKey)}
                    </button>
                  ))}
                </div>
              )}

              {phase !== 'choice' && (
                <div className="glimmer-heart-stage-footer">
                  <span className="glimmer-heart-advance-hint">
                    {!isTypingDone
                      ? t(locale, 'heartEvents.revealHint')
                      : phase === 'closing'
                        ? t(locale, 'heartEvents.finishHint')
                        : t(locale, 'heartEvents.continueHint')}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="glimmer-heart-summary" data-testid="heart-event-summary">
            <div className="glimmer-heart-summary-hero">
              <div className="glimmer-heart-portrait-frame">
                <img
                  src={npcDef.portraits.happy}
                  alt={npcName}
                  width={96}
                  height={96}
                  className="glimmer-heart-portrait is-summary"
                />
              </div>
              <div className="glimmer-heart-summary-copy">
                <span className="glimmer-tag-gold">
                  ♥{' '}
                  {t(
                    locale,
                    isReplay
                      ? 'heartEvents.replayCompletedTitle'
                      : 'heartEvents.completedTitle',
                  )}
                </span>
                <h3 className="glimmer-heart-summary-heading">{eventTitle}</h3>
                <p className="glimmer-shop-item-sub">{translateKey(locale, event.summaryKey)}</p>
              </div>
            </div>

            <div className="glimmer-heart-reward-grid">
              <div className="glimmer-heart-reward-card">
                <span className="glimmer-heart-reward-label">
                  {t(locale, 'heartEvents.friendshipGained')}
                </span>
                <strong className="glimmer-heart-reward-value">
                  {isReplay ? '+0' : `+${chosenOption?.friendshipBonus ?? 25}`} ♥
                </strong>
              </div>

              <div className="glimmer-heart-reward-card">
                <span className="glimmer-heart-reward-label">
                  {t(locale, 'heartEvents.keepsakeReceived')}
                </span>
                <div className="glimmer-heart-reward-item">
                  <ItemIcon
                    itemId={event.rewardItem.itemId}
                    size={26}
                    quality={event.rewardItem.quality}
                  />
                  <strong>
                    {rewardName}
                    {event.rewardItem.quality === 1 ? ' ★' : ''} ×{event.rewardItem.count}
                  </strong>
                </div>
              </div>

              <div className="glimmer-heart-reward-card is-recipe">
                <span className="glimmer-heart-reward-label">
                  {t(locale, 'heartEvents.recipeUnlocked')}
                </span>
                <strong className="glimmer-heart-recipe-name">★ {unlockedRecipeName}</strong>
              </div>
            </div>

            {isReplay && (
              <p className="glimmer-heart-replay-note">
                {t(locale, 'heartEvents.replayNoDuplicateNote')}
              </p>
            )}

            <footer className="glimmer-heart-summary-footer">
              <button
                type="button"
                className="glimmer-primary-btn"
                data-testid="heart-event-close-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClose();
                }}
              >
                {t(locale, 'heartEvents.closeBtn')}
              </button>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}

export function ConnectedHeartEventModal() {
  const activeHeartEvent = useGameStore((s) => s.activeHeartEvent);
  const locale = useGameStore((s) => s.locale);
  const actions = useGameStore((s) => s.actions);

  if (!activeHeartEvent) {
    return null;
  }

  return (
    <HeartEventModal
      open={true}
      locale={locale}
      eventId={activeHeartEvent.eventId}
      isReplay={activeHeartEvent.isReplay}
      onCompleteChoice={(eventId, choiceIndex) => actions?.completeHeartEvent(eventId, choiceIndex)}
      onClose={() => actions?.closeHeartEvent()}
    />
  );
}
