import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { countTotalItem } from '../sim/crafting';
import type { ItemStack, WindmillState } from '../sim/state';
import { ItemIcon } from './ItemIcon';

export interface WindmillModalProps {
  open: boolean;
  locale: Locale;
  windmill: WindmillState;
  inventory: ReadonlyArray<ItemStack | null>;
  onDepositWheat: (count?: number) => void;
  onCollectOutput: () => void;
  onClose: () => void;
}

export function WindmillModal({
  open,
  locale,
  windmill,
  inventory,
  onDepositWheat,
  onCollectOutput,
  onClose,
}: WindmillModalProps) {
  if (!open) {
    return null;
  }

  const ownedWheat = countTotalItem(inventory, 'golden_wheat');
  const hasReadyOutput = windmill.readyFlour > 0 || windmill.readyHay > 0;

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-windmill-title"
      data-testid="windmill-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-windmill-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-windmill-title" className="glimmer-pause-title">
              {t(locale, 'windmill.title')}
            </h2>
            <span className="glimmer-ledger-subtitle">{t(locale, 'windmill.subtitle')}</span>
          </div>

          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-compact"
            data-testid="windmill-close"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
          >
            {t(locale, 'bulletin.closeBtn')} (Esc)
          </button>
        </header>

        <div className="glimmer-windmill-body">
          <div className="glimmer-windmill-panel">
            <div className="glimmer-windmill-row-top">
              <div className="glimmer-windmill-stat">
                <span className="glimmer-ledger-icon-box">
                  <ItemIcon itemId="golden_wheat" size={28} />
                </span>
                <div>
                  <strong>{t(locale, 'windmill.ownedWheat')}</strong>
                  <div className="glimmer-shop-item-sub" data-testid="windmill-owned-wheat">
                    ×{ownedWheat}
                  </div>
                </div>
              </div>
              <span className="glimmer-tag-neutral">{t(locale, 'windmill.ratioNote')}</span>
            </div>

            <div className="glimmer-windmill-actions">
              <button
                type="button"
                className="glimmer-primary-btn glimmer-btn-compact"
                disabled={ownedWheat < 1}
                data-testid="windmill-deposit-1"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDepositWheat(1);
                }}
              >
                {t(locale, 'windmill.depositOne')}
              </button>
              <button
                type="button"
                className="glimmer-secondary-btn glimmer-btn-compact"
                disabled={ownedWheat < 5}
                data-testid="windmill-deposit-5"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDepositWheat(5);
                }}
              >
                {t(locale, 'windmill.depositFive')}
              </button>
              {ownedWheat > 1 && (
                <button
                  type="button"
                  className="glimmer-secondary-btn glimmer-btn-compact"
                  data-testid="windmill-deposit-all"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onDepositWheat(ownedWheat);
                  }}
                >
                  {translateKey(locale, 'windmill.depositAll', { count: ownedWheat })}
                </button>
              )}
            </div>
          </div>

          <div className="glimmer-windmill-panel">
            <h3 className="glimmer-section-heading">{t(locale, 'windmill.queuedLabel')}</h3>
            <div className="glimmer-windmill-status" data-testid="windmill-queued-status">
              <ItemIcon itemId="golden_wheat" size={22} />
              <span>
                {windmill.queuedWheat > 0
                  ? translateKey(locale, 'windmill.queuedStatus', { count: windmill.queuedWheat })
                  : t(locale, 'windmill.emptyHopper')}
              </span>
            </div>
          </div>

          <div className="glimmer-windmill-panel">
            <h3 className="glimmer-section-heading">{t(locale, 'windmill.readyOutputLabel')}</h3>
            <div className="glimmer-windmill-output-row">
              <div className="glimmer-windmill-output-item">
                <ItemIcon itemId="artisan_flour" size={26} />
                <span>
                  {t(locale, 'windmill.flourUnit')}: <strong data-testid="windmill-ready-flour">{windmill.readyFlour}</strong>
                </span>
              </div>
              <div className="glimmer-windmill-output-item">
                <ItemIcon itemId="hay" size={26} />
                <span>
                  {t(locale, 'windmill.hayUnit')}: <strong data-testid="windmill-ready-hay">{windmill.readyHay}</strong>
                </span>
              </div>
              <button
                type="button"
                className="glimmer-primary-btn glimmer-btn-compact"
                disabled={!hasReadyOutput}
                data-testid="windmill-collect"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCollectOutput();
                }}
              >
                {t(locale, 'windmill.collectBtn')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConnectedWindmillModal() {
  const open = useGameStore((s) => s.windmillModalOpen);
  const locale = useGameStore((s) => s.locale);
  const windmill = useGameStore((s) => s.windmill);
  const inventory = useGameStore((s) => s.inventory);
  const actions = useGameStore((s) => s.actions);

  return (
    <WindmillModal
      open={open}
      locale={locale}
      windmill={windmill}
      inventory={inventory}
      onDepositWheat={(count) => actions?.depositWindmillWheat(count)}
      onCollectOutput={() => actions?.collectWindmill()}
      onClose={() => actions?.closeWindmillModal()}
    />
  );
}
