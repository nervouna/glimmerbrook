import { useGameStore } from '../game/store';
import { t, translateKey, type Locale } from '../i18n';
import { CAVERN_ELEVATOR_FLOORS, getCavernStratum } from '../sim/cavern';

export interface CavernElevatorModalProps {
  open: boolean;
  locale: Locale;
  currentFloor: number;
  unlockedFloors: readonly number[];
  onSelectFloor: (floor: number) => void;
  onReturnToSurface: () => void;
  onClose: () => void;
}

export function CavernElevatorModal({
  open,
  locale,
  currentFloor,
  unlockedFloors,
  onSelectFloor,
  onReturnToSurface,
  onClose,
}: CavernElevatorModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-cavern-elevator-title"
      data-testid="cavern-elevator-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-cavern-elevator-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-cavern-elevator-title" className="glimmer-pause-title">
              {t(locale, 'cavern.elevatorTitle')}
            </h2>
            <span className="glimmer-ledger-subtitle">
              {t(locale, 'cavern.elevatorSubtitle')}
            </span>
          </div>
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-compact"
            data-testid="cavern-elevator-close"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
          >
            {t(locale, 'bulletin.closeBtn')} (Esc)
          </button>
        </header>

        <div className="glimmer-cavern-elevator-list">
          {CAVERN_ELEVATOR_FLOORS.map((floor) => {
            const stratum = getCavernStratum(floor);
            const isUnlocked = unlockedFloors.includes(floor);
            const isCurrent = currentFloor === floor;
            const stratumLabel = t(locale, `cavern.strata.${stratum}`);
            const mineralHint = t(locale, `cavern.minerals.${stratum}`);

            return (
              <button
                key={floor}
                type="button"
                className={`glimmer-cavern-floor-btn${isCurrent ? ' is-current' : ''}${isUnlocked ? '' : ' is-locked'}`}
                disabled={!isUnlocked || isCurrent}
                data-testid={`cavern-elevator-floor-${floor}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectFloor(floor);
                }}
              >
                <div className="glimmer-cavern-floor-main">
                  <span className="glimmer-cavern-floor-num">
                    {translateKey(locale, 'cavern.floorBadge', { floor })}
                  </span>
                  <div className="glimmer-cavern-floor-meta">
                    <strong>{stratumLabel}</strong>
                    <span>{mineralHint}</span>
                  </div>
                </div>
                <span className={isCurrent ? 'glimmer-tag-gold' : 'glimmer-tag-neutral'}>
                  {isCurrent
                    ? t(locale, 'cavern.elevatorCurrent')
                    : isUnlocked
                      ? translateKey(locale, 'cavern.elevatorFloorBtn', {
                          floor,
                          stratum: stratumLabel,
                        })
                      : t(locale, 'cavern.elevatorLocked')}
                </span>
              </button>
            );
          })}
        </div>

        <footer className="glimmer-cavern-elevator-footer">
          <button
            type="button"
            className="glimmer-primary-btn glimmer-btn-compact"
            data-testid="cavern-elevator-surface"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnToSurface();
            }}
          >
            {t(locale, 'cavern.elevatorSurfaceBtn')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export function ConnectedCavernElevatorModal() {
  const open = useGameStore((s) => s.cavernElevatorOpen);
  const locale = useGameStore((s) => s.locale);
  const currentFloor = useGameStore((s) => s.cavernCurrentFloor);
  const unlockedFloors = useGameStore((s) => s.cavernUnlockedElevatorFloors);
  const dayEndOpen = useGameStore((s) => s.dayEndLedgerOpen);
  const pauseOpen = useGameStore((s) => s.pauseModalOpen);
  const actions = useGameStore((s) => s.actions);

  if (!open || dayEndOpen || pauseOpen) {
    return null;
  }

  return (
    <CavernElevatorModal
      open={true}
      locale={locale}
      currentFloor={currentFloor}
      unlockedFloors={unlockedFloors}
      onSelectFloor={(floor) => actions?.selectCavernElevatorFloor(floor)}
      onReturnToSurface={() => actions?.exitCavernToQuarry()}
      onClose={() => actions?.closeCavernElevator()}
    />
  );
}
