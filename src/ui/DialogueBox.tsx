import { useEffect, useId, useState, type ReactNode } from 'react';
import {
  FESTIVAL_DAY,
  FESTIVAL_END_MINUTE,
  FESTIVAL_START_MINUTE,
  type FestivalId,
  getFestivalForSeason,
} from '../content/festivals';
import { getHeartEventById } from '../content/heartEvents';
import { getItemDef, isToolItem } from '../content/items';
import { NPCS } from '../content/npcs';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { MAX_HEARTS, MAX_FRIENDSHIP_POINTS, POINTS_PER_HEART, getNpcHearts } from '../sim/npc';
import type { BulletinRequest, ItemStack, NpcExpression, NpcId } from '../sim/state';
import { ProjectPanel } from './ProjectPanel';
import { ItemIcon } from './ItemIcon';

export interface DialogueBoxProps {
  project?: ReactNode;
  open: boolean;
  locale: Locale;
  npcId: NpcId;
  expression: NpcExpression;
  text: string;
  friendshipPoints: number;
  giftableItem: ItemStack | null;
  giftedToday: boolean;
  giftGainPoints?: number | null;
  completableQuest?: BulletinRequest | null;
  availableHeartEventId?: string | null;
  onStartHeartEvent?: (eventId: string) => void;
  instantReveal?: boolean;
  shopShortcut?: 'mina' | 'bram' | null;
  onOpenShop?: (shop: 'mina' | 'bram') => void;
  curioDisplayShortcut?: boolean;
  onOpenCurioDisplay?: () => void;
  festivalShortcut?: { festivalId: FestivalId; labelKey: string } | null;
  onOpenFestival?: () => void;
  duskRitualAvailable?: boolean;
  duskRitualLabel?: string;
  onPerformDuskRitual?: () => void;
  onAdvanceOrClose: () => void;
  onGiftHeldItem: () => void;
  onDeliverQuest: (requestId: string) => void;
  onClose: () => void;
}

export function PixelHeart({ fillRatio }: { fillRatio: number }) {
  const clipId = useId();
  const clamped = Math.max(0, Math.min(1, fillRatio));
  const isFull = clamped >= 1;
  const isPartial = clamped > 0 && clamped < 1;
  const clipWidth = Math.max(2, Math.min(14, Math.round(clamped * 16)));

  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="glimmer-pixel-heart"
      aria-hidden="true"
    >
      {isPartial && (
        <defs>
          <clipPath id={clipId}>
            <rect x={0} y={0} width={clipWidth} height={16} />
          </clipPath>
        </defs>
      )}
      <path
        fill="#4f3222"
        d="M3 2h3v1h1v1h2V3h1V2h3v1h1v1h1v4h-1v2h-1v1h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3v-1H2V8H1V4h1V3h1V2z"
      />
      <path
        fill={isFull ? '#e25444' : '#d8c3a2'}
        d="M3 3h3v1h1v1h2V4h1V3h3v1h1v4h-1v2h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3V8H2V4h1V3z"
      />
      {isPartial && (
        <g clipPath={`url(#${clipId})`}>
          <path
            fill="#e25444"
            d="M3 3h3v1h1v1h2V4h1V3h3v1h1v4h-1v2h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3V8H2V4h1V3z"
          />
          <path fill="#ffd8e2" d="M3 4h2v1H4v2H3V4z" />
        </g>
      )}
      {isFull && <path fill="#ffd8e2" d="M3 4h2v1H4v2H3V4z" />}
    </svg>
  );
}

export function DialogueBox({
  project,
  open,
  locale,
  npcId,
  expression,
  text,
  friendshipPoints,
  giftableItem,
  giftedToday,
  giftGainPoints = null,
  completableQuest = null,
  availableHeartEventId = null,
  onStartHeartEvent,
  instantReveal = false,
  shopShortcut = null,
  onOpenShop,
  curioDisplayShortcut = false,
  onOpenCurioDisplay,
  festivalShortcut = null,
  onOpenFestival,
  duskRitualAvailable = false,
  duskRitualLabel,
  onPerformDuskRitual,
  onAdvanceOrClose,
  onGiftHeldItem,
  onDeliverQuest,
  onClose,
}: DialogueBoxProps) {
  const [revealedChars, setRevealedChars] = useState(text.length);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (instantReveal) {
      setRevealedChars(text.length);
      return;
    }
    setRevealedChars(0);
    const timer = window.setInterval(() => {
      setRevealedChars((prev) => {
        if (prev >= text.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 18);
    return () => {
      window.clearInterval(timer);
    };
  }, [open, text, instantReveal]);

  if (!open) {
    return null;
  }

  const def = NPCS[npcId];
  const portraitSrc = def.portraits[expression];
  const speakerName = translateKey(locale, def.nameKey);
  const speakerRole = translateKey(locale, def.roleKey);
  const hearts = getNpcHearts(friendshipPoints);
  const canGiftHeld = giftableItem !== null && !isToolItem(giftableItem.itemId);
  const heldDef = giftableItem ? getItemDef(giftableItem.itemId) : undefined;
  const visibleText = text.slice(0, revealedChars);
  const isTypingDone = revealedChars >= text.length;
  const availableHeartEvent = availableHeartEventId
    ? getHeartEventById(availableHeartEventId)
    : undefined;

  return (
    <div
      className="glimmer-dialogue-layer"
      role="dialog"
      aria-modal="true"
      aria-label={speakerName}
      data-testid="dialogue-box"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="glimmer-wood-frame glimmer-dialogue-card"
        onClick={() => {
          if (!isTypingDone) {
            setRevealedChars(text.length);
          } else {
            onAdvanceOrClose();
          }
        }}
      >
        <div className="glimmer-dialogue-portrait-col">
          <div className="glimmer-dialogue-portrait-frame">
            <img
              src={portraitSrc}
              alt={speakerName}
              width={112}
              height={112}
              className="glimmer-dialogue-portrait"
              data-testid="dialogue-portrait"
            />
          </div>
        </div>

        <div className="glimmer-dialogue-content-col">
          <header className="glimmer-dialogue-header">
            <div className="glimmer-dialogue-identity">
              <strong className="glimmer-dialogue-name" data-testid="dialogue-speaker-name">
                {speakerName}
              </strong>
              <span className="glimmer-dialogue-role">{speakerRole}</span>
            </div>

            <div className="glimmer-dialogue-hearts-wrap">
              <div
                className="glimmer-dialogue-hearts"
                data-testid="dialogue-hearts"
                title={`${t(locale, 'dialogue.heartsLabel')}: ${hearts}/${MAX_HEARTS} (${friendshipPoints} / ${MAX_FRIENDSHIP_POINTS})`}
              >
                {Array.from({ length: MAX_HEARTS }, (_, idx) => {
                  const heartPoints = Math.max(
                    0,
                    Math.min(POINTS_PER_HEART, friendshipPoints - idx * POINTS_PER_HEART),
                  );
                  return <PixelHeart key={idx} fillRatio={heartPoints / POINTS_PER_HEART} />;
                })}
              </div>
              <span
                className="glimmer-tag-neutral"
                data-testid="dialogue-affection-points"
                title={`${t(locale, 'dialogue.heartsLabel')}: ${friendshipPoints} / ${MAX_FRIENDSHIP_POINTS}`}
                style={{ fontVariantNumeric: 'tabular-nums', fontSize: '12px', padding: '1px 6px' }}
              >
                {friendshipPoints} / {MAX_FRIENDSHIP_POINTS}
              </span>
              {giftGainPoints !== null && giftGainPoints > 0 && (
                <span className="glimmer-tag-gold" data-testid="dialogue-gift-gain">
                  {translateKey(locale, 'dialogue.giftGained', { points: giftGainPoints })}
                </span>
              )}
            </div>
          </header>

          <p className="glimmer-dialogue-text" data-testid="dialogue-text">
            {visibleText}
          </p>

          <footer
            className="glimmer-dialogue-footer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="glimmer-dialogue-actions">
              {project}
              {canGiftHeld && heldDef && !giftedToday && (
                <button
                  type="button"
                  className="glimmer-secondary-btn glimmer-btn-compact glimmer-dialogue-gift-btn"
                  data-testid="dialogue-gift-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onGiftHeldItem();
                  }}
                >
                  <kbd className="glimmer-kbd">G</kbd>
                  <ItemIcon
                    itemId={giftableItem.itemId}
                    size={18}
                    quality={giftableItem.quality}
                  />
                  <span>
                    {t(locale, 'dialogue.giveHeldBtn')} ({translateKey(locale, heldDef.nameKey)})
                  </span>
                </button>
              )}

              {giftedToday && (
                <span className="glimmer-tag-neutral">{t(locale, 'dialogue.giftedBadge')}</span>
              )}

              {completableQuest && (
                <button
                  type="button"
                  className="glimmer-primary-btn glimmer-btn-compact"
                  data-testid="dialogue-deliver-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onDeliverQuest(completableQuest.id);
                  }}
                >
                  ★ {t(locale, 'dialogue.deliverQuestBtn')} (+{completableQuest.rewardGold} g)
                </button>
              )}

              {shopShortcut && onOpenShop && (
                <button
                  type="button"
                  className="glimmer-primary-btn glimmer-btn-compact"
                  data-testid="dialogue-open-shop-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenShop(shopShortcut);
                  }}
                >
                  {t(locale, shopShortcut === 'mina' ? 'shop.openStoreBtn' : 'shop.openSmithyBtn')}
                </button>
              )}

              {curioDisplayShortcut && onOpenCurioDisplay && (
                <button
                  type="button"
                  className="glimmer-primary-btn glimmer-btn-compact"
                  data-testid="dialogue-open-curio-display-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenCurioDisplay();
                  }}
                >
                  {t(locale, 'dialogue.openCurioDisplayBtn')}
                </button>
              )}

              {festivalShortcut && onOpenFestival && (
                <button
                  type="button"
                  className="glimmer-primary-btn glimmer-btn-compact glimmer-festival-dialogue-btn"
                  data-testid="dialogue-open-festival-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenFestival();
                  }}
                >
                  {translateKey(locale, festivalShortcut.labelKey)}
                </button>
              )}

              {availableHeartEvent && onStartHeartEvent && (
                <button
                  type="button"
                  className="glimmer-primary-btn glimmer-btn-compact glimmer-heart-dialogue-btn"
                  data-testid="dialogue-heart-event-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onStartHeartEvent(availableHeartEvent.id);
                  }}
                >
                  ♥{' '}
                  {translateKey(locale, 'dialogue.heartEventBtn', {
                    title: translateKey(locale, availableHeartEvent.titleKey),
                  })}
                </button>
              )}

              {duskRitualAvailable && (
                <button
                  type="button"
                  className="glimmer-primary-btn glimmer-btn-compact glimmer-dusk-ritual-btn"
                  data-testid="npc-dusk-ritual-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onPerformDuskRitual?.();
                  }}
                >
                  ✦ {duskRitualLabel ?? t(locale, `companionship.buttons.${npcId}`)}
                </button>
              )}
            </div>

            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-xs"
              data-testid="dialogue-close-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
            >
              {isTypingDone ? `${t(locale, 'dialogue.closeHint')} (Space / Esc)` : t(locale, 'dialogue.continueHint')}
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}

export function ConnectedDialogueBox() {
  const dialogue = useGameStore((s) => s.dialogue);
  const locale = useGameStore((s) => s.locale);
  const hotbar = useGameStore((s) => s.hotbar);
  const selectedSlot = useGameStore((s) => s.selectedSlot);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const zone = useGameStore((s) => s.zone);
  const minuteOfDay = useGameStore((s) => s.minuteOfDay);
  const actions = useGameStore((s) => s.actions);

  if (!dialogue) {
    return null;
  }

  const held = hotbar[selectedSlot] ?? null;
  const resolvedParams: Record<string, string> | undefined = dialogue.textParamKeys
    ? Object.fromEntries(
        Object.entries(dialogue.textParamKeys).map(([k, v]) => [k, translateKey(locale, v)]),
      )
    : undefined;
  const text = translateKey(locale, dialogue.textKey, resolvedParams);
  const dayFestival = getFestivalForSeason(season);
  const festivalLive =
    day === FESTIVAL_DAY &&
    minuteOfDay >= FESTIVAL_START_MINUTE &&
    minuteOfDay <= FESTIVAL_END_MINUTE;
  const festivalShortcut =
    festivalLive && zone === dayFestival.venue && dialogue.npcId === dayFestival.hostNpcId
      ? { festivalId: dayFestival.id, labelKey: dayFestival.openBtnKey }
      : null;
  const shopShortcut: 'mina' | 'bram' | null =
    !festivalLive && dialogue.npcId === 'mina' && minuteOfDay >= 480 && minuteOfDay <= 1020
      ? 'mina'
      : !festivalLive && dialogue.npcId === 'bram' && minuteOfDay >= 480 && minuteOfDay <= 960
        ? 'bram'
        : null;
  const curioDisplayShortcut = !festivalLive && dialogue.npcId === 'oren';

  return (
    <DialogueBox
      open={true}
      project={<ProjectPanel view={dialogue} locale={locale} />}
      locale={locale}
      npcId={dialogue.npcId}
      expression={dialogue.expression}
      text={text}
      friendshipPoints={dialogue.friendshipPoints}
      giftableItem={held}
      giftedToday={dialogue.giftedToday}
      giftGainPoints={dialogue.giftGainPoints}
      completableQuest={dialogue.completableQuest}
      availableHeartEventId={dialogue.availableHeartEventId ?? null}
      onStartHeartEvent={(eventId) => actions?.startHeartEvent(eventId, false)}
      instantReveal={dialogue.instantReveal ?? false}
      shopShortcut={shopShortcut}
      onOpenShop={(shop) => actions?.openShopFromDialogue(shop)}
      curioDisplayShortcut={curioDisplayShortcut}
      onOpenCurioDisplay={() => actions?.openCurioDisplayFromDialogue()}
      festivalShortcut={festivalShortcut}
      onOpenFestival={() => actions?.openFestivalFromDialogue()}
      duskRitualAvailable={Boolean(dialogue.duskRitualAvailable)}
      onPerformDuskRitual={() => actions?.performDuskRitual()}
      onAdvanceOrClose={() => actions?.closeDialogue()}
      onGiftHeldItem={() => actions?.giftInDialogue()}
      onDeliverQuest={(reqId) => actions?.deliverQuestInDialogue(reqId)}
      onClose={() => actions?.closeDialogue()}
    />
  );
}
