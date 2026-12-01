import { getItemDef } from '../content/items';
import { NPCS } from '../content/npcs';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { countItemInInventory } from '../sim/quests';
import type { BulletinRequest, ItemStack, Season } from '../sim/state';
import { ItemIcon } from './ItemIcon';

export interface BulletinModalProps {
  open: boolean;
  locale: Locale;
  season: Season;
  day: number;
  requests: readonly BulletinRequest[];
  inventory: ReadonlyArray<ItemStack | null>;
  onAccept: (requestId: string) => void;
  onDeliver: (requestId: string) => void;
  onClose: () => void;
}

export function BulletinModal({
  open,
  locale,
  season,
  day,
  requests,
  inventory,
  onAccept,
  onDeliver,
  onClose,
}: BulletinModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-bulletin-title"
      data-testid="bulletin-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-bulletin-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-bulletin-title" className="glimmer-pause-title">
              {t(locale, 'bulletin.title')}
            </h2>
            <span className="glimmer-ledger-subtitle">
              {t(locale, `seasons.${season}`)} {translateKey(locale, 'hud.dayLabel', { day })} ·{' '}
              {t(locale, 'bulletin.subtitle')}
            </span>
          </div>
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-compact"
            data-testid="bulletin-close"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
          >
            {t(locale, 'bulletin.closeBtn')} (Esc)
          </button>
        </header>

        <div className="glimmer-bulletin-list">
          {requests.length === 0 ? (
            <div className="glimmer-ledger-empty">{t(locale, 'bulletin.empty')}</div>
          ) : (
            requests.map((req) => {
              const npcDef = NPCS[req.requesterNpcId];
              const itemDef = getItemDef(req.itemId);
              const itemLabel = itemDef ? translateKey(locale, itemDef.nameKey) : req.itemId;
              const npcName = translateKey(locale, npcDef.nameKey);
              const owned = countItemInInventory(inventory, req.itemId);
              const canDeliver = owned >= req.count;

              return (
                <article
                  key={req.id}
                  className={`glimmer-bulletin-note${req.completed ? ' is-completed' : ''}`}
                  data-testid={`bulletin-request-${req.id}`}
                >
                  <div className="glimmer-bulletin-requester">
                    <div className="glimmer-bulletin-portrait-frame">
                      <img
                        src={npcDef.portraits[req.completed ? 'happy' : 'neutral']}
                        alt={npcName}
                        width={56}
                        height={56}
                        className="glimmer-bulletin-portrait"
                      />
                    </div>
                    <div className="glimmer-bulletin-npc-meta">
                      <strong className="glimmer-bulletin-npc-name">{npcName}</strong>
                      <span className="glimmer-bulletin-npc-role">
                        {translateKey(locale, npcDef.roleKey)}
                      </span>
                    </div>
                  </div>

                  <div className="glimmer-bulletin-body">
                    <div className="glimmer-bulletin-item-row">
                      <span className="glimmer-ledger-icon-box">
                        <ItemIcon itemId={req.itemId} size={24} />
                      </span>
                      <span className="glimmer-bulletin-item-name">
                        {itemLabel} ×{req.count}
                      </span>
                      <span className="glimmer-bulletin-owned">
                        {t(locale, 'bulletin.ownedLabel')}: {owned}/{req.count}
                      </span>
                    </div>

                    <div className="glimmer-bulletin-rewards-row">
                      <span className="glimmer-gold-pill">
                        <span className="glimmer-coin-dot" aria-hidden="true" />
                        <span>+{req.rewardGold} g</span>
                      </span>
                      <span className="glimmer-tag-neutral">
                        ♥ +{req.rewardFriendship} {t(locale, 'bulletin.rewardHearts')}
                      </span>
                    </div>
                  </div>

                  <div className="glimmer-bulletin-actions">
                    {req.completed ? (
                      <span className="glimmer-tag-gold" data-testid={`bulletin-done-${req.id}`}>
                        ✓ {t(locale, 'bulletin.completedBadge')}
                      </span>
                    ) : !req.accepted ? (
                      <button
                        type="button"
                        className="glimmer-primary-btn glimmer-btn-compact"
                        data-testid={`bulletin-accept-${req.id}`}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onAccept(req.id);
                        }}
                      >
                        {t(locale, 'bulletin.acceptBtn')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="glimmer-primary-btn glimmer-btn-compact"
                        disabled={!canDeliver}
                        data-testid={`bulletin-deliver-${req.id}`}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onDeliver(req.id);
                        }}
                      >
                        {t(locale, 'bulletin.deliverBtn')}
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        <footer className="glimmer-bulletin-footer">
          <span>{t(locale, 'bulletin.footerHint')}</span>
        </footer>
      </div>
    </div>
  );
}

export function ConnectedBulletinModal() {
  const open = useGameStore((s) => s.bulletinOpen);
  const locale = useGameStore((s) => s.locale);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const requests = useGameStore((s) => s.bulletinRequests);
  const inventory = useGameStore((s) => s.inventory);
  const actions = useGameStore((s) => s.actions);

  if (!open) {
    return null;
  }

  return (
    <BulletinModal
      open={true}
      locale={locale}
      season={season}
      day={day}
      requests={requests}
      inventory={inventory}
      onAccept={(id) => actions?.acceptBulletinRequest(id)}
      onDeliver={(id) => actions?.completeBulletinRequest(id)}
      onClose={() => actions?.closeBulletin()}
    />
  );
}
