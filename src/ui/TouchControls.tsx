import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../game/store';
import { type Locale, t } from '../i18n';
import type { TouchControlsMode } from '../sim/accessibility';

export interface TouchControlsVisibilityInput {
  mode: TouchControlsMode;
  coarsePointer: boolean;
  hudVisible: boolean;
  blockingOverlayOpen: boolean;
}

export function detectCoarsePointerEnvironment(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(pointer: coarse)').matches) {
      return true;
    }
  }
  if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) {
    return true;
  }
  return false;
}

export function shouldShowTouchControls({
  mode,
  coarsePointer,
  hudVisible,
  blockingOverlayOpen,
}: TouchControlsVisibilityInput): boolean {
  if (!hudVisible || blockingOverlayOpen) {
    return false;
  }
  if (mode === 'on') {
    return true;
  }
  if (mode === 'off') {
    return false;
  }
  return coarsePointer;
}

export interface TouchControlsProps {
  visible: boolean;
  locale: Locale;
  onMoveVector: (x: number, y: number, isStrolling?: boolean) => void;
  onPrimaryDown: () => void;
  onPrimaryUp: () => void;
  onSecondaryInteract: () => void;
  onGift: () => void;
  onRotateCCW: () => void;
  onRotateCW: () => void;
}

const PAD_MAX_KNOB_PX = 30;
const PAD_DEADZONE = 0.12;

export function TouchControls({
  visible,
  locale,
  onMoveVector,
  onPrimaryDown,
  onPrimaryUp,
  onSecondaryInteract,
  onGift,
  onRotateCCW,
  onRotateCW,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activeStickPointerRef = useRef<number | null>(null);
  const activePrimaryPointerRef = useRef<number | null>(null);
  const onMoveVectorRef = useRef(onMoveVector);
  const onPrimaryUpRef = useRef(onPrimaryUp);
  onMoveVectorRef.current = onMoveVector;
  onPrimaryUpRef.current = onPrimaryUp;
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [primaryPressed, setPrimaryPressed] = useState(false);

  useEffect(() => {
    if (!visible) {
      if (activeStickPointerRef.current !== null) {
        activeStickPointerRef.current = null;
        setKnobOffset({ x: 0, y: 0 });
        onMoveVectorRef.current(0, 0, false);
      }
      if (activePrimaryPointerRef.current !== null) {
        activePrimaryPointerRef.current = null;
        setPrimaryPressed(false);
        onPrimaryUpRef.current();
      }
      return;
    }
    return () => {
      if (activeStickPointerRef.current !== null) {
        activeStickPointerRef.current = null;
        onMoveVectorRef.current(0, 0, false);
      }
      if (activePrimaryPointerRef.current !== null) {
        activePrimaryPointerRef.current = null;
        onPrimaryUpRef.current();
      }
    };
  }, [visible]);

  if (!visible) {
    return null;
  }

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const radius = Math.max(20, rect.width * 0.5 - 12);
    const rawX = (clientX - (rect.left + rect.width * 0.5)) / radius;
    const rawY = -((clientY - (rect.top + rect.height * 0.5)) / radius);
    const rawMag = Math.hypot(rawX, rawY);

    if (rawMag <= PAD_DEADZONE) {
      setKnobOffset({ x: 0, y: 0 });
      onMoveVector(0, 0, false);
      return;
    }

    const clampedMag = Math.min(1, rawMag);
    const nx = rawX / rawMag;
    const ny = rawY / rawMag;
    const vx = nx * clampedMag;
    const vy = ny * clampedMag;

    setKnobOffset({
      x: vx * PAD_MAX_KNOB_PX,
      y: -vy * PAD_MAX_KNOB_PX,
    });
    onMoveVector(vx, vy);
  };

  const releaseStick = () => {
    activeStickPointerRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector(0, 0, false);
  };

  const releasePrimary = () => {
    if (activePrimaryPointerRef.current !== null || primaryPressed) {
      activePrimaryPointerRef.current = null;
      setPrimaryPressed(false);
      onPrimaryUp();
    }
  };

  return (
    <div className="glimmer-touch-layer" data-testid="touch-controls">
      <div className="glimmer-touch-pad-wrap">
        <div
          ref={padRef}
          className="glimmer-touch-pad"
          data-testid="touch-pad"
          role="application"
          aria-label={t(locale, 'touch.padLabel')}
          onPointerDown={(e) => {
            if (activeStickPointerRef.current !== null) return;
            e.preventDefault();
            e.stopPropagation();
            activeStickPointerRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic events in non-browser tests
            }
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activeStickPointerRef.current !== e.pointerId) return;
            e.preventDefault();
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (activeStickPointerRef.current !== e.pointerId) return;
            e.preventDefault();
            releaseStick();
          }}
          onPointerCancel={(e) => {
            if (activeStickPointerRef.current !== e.pointerId) return;
            releaseStick();
          }}
          onLostPointerCapture={() => {
            if (activeStickPointerRef.current !== null) {
              releaseStick();
            }
          }}
        >
          <span className="glimmer-touch-pad-cross is-up" aria-hidden="true" />
          <span className="glimmer-touch-pad-cross is-down" aria-hidden="true" />
          <span className="glimmer-touch-pad-cross is-left" aria-hidden="true" />
          <span className="glimmer-touch-pad-cross is-right" aria-hidden="true" />
          <span
            className="glimmer-touch-knob"
            style={{
              transform: `translate(${knobOffset.x.toFixed(1)}px, ${knobOffset.y.toFixed(1)}px)`,
            }}
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="glimmer-touch-actions-wrap">
        <div className="glimmer-touch-cam-row">
          <button
            type="button"
            className="glimmer-touch-cam-btn"
            data-testid="touch-cam-ccw"
            aria-label={t(locale, 'touch.rotateLeft')}
            title={t(locale, 'touch.rotateLeft')}
            onClick={(e) => {
              e.currentTarget.blur();
              onRotateCCW();
            }}
          >
            Q
          </button>
          <button
            type="button"
            className="glimmer-touch-cam-btn"
            data-testid="touch-cam-cw"
            aria-label={t(locale, 'touch.rotateRight')}
            title={t(locale, 'touch.rotateRight')}
            onClick={(e) => {
              e.currentTarget.blur();
              onRotateCW();
            }}
          >
            E
          </button>
        </div>

        <div className="glimmer-touch-cluster">
          <button
            type="button"
            className="glimmer-touch-btn is-gift"
            data-testid="touch-action-gift"
            aria-label={t(locale, 'touch.gift')}
            onClick={(e) => {
              e.currentTarget.blur();
              onGift();
            }}
          >
            <span className="glimmer-touch-btn-key">G</span>
            <span className="glimmer-touch-btn-label">{t(locale, 'touch.gift')}</span>
          </button>

          <button
            type="button"
            className="glimmer-touch-btn is-interact"
            data-testid="touch-action-interact"
            aria-label={t(locale, 'touch.interact')}
            onClick={(e) => {
              e.currentTarget.blur();
              onSecondaryInteract();
            }}
          >
            <span className="glimmer-touch-btn-key">F</span>
            <span className="glimmer-touch-btn-label">{t(locale, 'touch.interact')}</span>
          </button>

          <button
            type="button"
            className={`glimmer-touch-btn is-primary${primaryPressed ? ' is-pressed' : ''}`}
            data-testid="touch-action-primary"
            aria-label={t(locale, 'touch.primary')}
            onPointerDown={(e) => {
              if (activePrimaryPointerRef.current !== null) return;
              e.preventDefault();
              e.stopPropagation();
              activePrimaryPointerRef.current = e.pointerId;
              setPrimaryPressed(true);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore synthetic events in non-browser tests
              }
              onPrimaryDown();
            }}
            onPointerUp={(e) => {
              if (activePrimaryPointerRef.current !== e.pointerId) return;
              e.preventDefault();
              e.currentTarget.blur();
              releasePrimary();
            }}
            onPointerCancel={() => releasePrimary()}
            onLostPointerCapture={() => releasePrimary()}
          >
            <span className="glimmer-touch-btn-key">●</span>
            <span className="glimmer-touch-btn-label">{t(locale, 'touch.primary')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConnectedTouchControls() {
  const locale = useGameStore((s) => s.locale);
  const hudVisible = useGameStore((s) => s.hudVisible);
  const touchControlsMode = useGameStore((s) => s.accessibility.touchControlsMode);
  const titleScreenOpen = useGameStore((s) => s.titleScreenOpen);
  const arrivalLetterOpen = useGameStore((s) => s.arrivalLetterOpen);
  const photoModeOpen = useGameStore((s) => s.photoModeOpen);
  const pauseModalOpen = useGameStore((s) => s.pauseModalOpen);
  const worldMapOpen = useGameStore((s) => s.worldMapOpen);
  const bulletinOpen = useGameStore((s) => s.bulletinOpen);
  const shopOpen = useGameStore((s) => s.shopModal !== null);
  const journalOpen = useGameStore((s) => s.journalOpen);
  const chestOpen = useGameStore((s) => s.chestModal !== null);
  const restorationOpen = useGameStore((s) => s.restorationModalStage !== null);
  const cavernElevatorOpen = useGameStore((s) => s.cavernElevatorOpen);
  const windmillOpen = useGameStore((s) => s.windmillModalOpen);
  const kitchenOpen = useGameStore((s) => s.kitchenModalOpen);
  const celebrationOpen = useGameStore((s) => s.celebrationOpen);
  const festivalModalOpen = useGameStore((s) => s.festivalModalOpen);
  const heartEventOpen = useGameStore((s) => s.activeHeartEvent !== null);
  const dialogueOpen = useGameStore((s) => s.dialogue !== null);
  const dayEndLedgerOpen = useGameStore((s) => s.dayEndLedgerOpen);
  const sleepConfirmOpen = useGameStore((s) => s.sleepConfirmOpen);
  const fishingCaught = useGameStore((s) => s.fishing.phase === 'caught');
  const actions = useGameStore((s) => s.actions);

  const [coarsePointer, setCoarsePointer] = useState<boolean>(() => detectCoarsePointerEnvironment());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => setCoarsePointer(detectCoarsePointerEnvironment());
    sync();
    mq.addEventListener('change', sync);
    return () => {
      mq.removeEventListener('change', sync);
    };
  }, []);

  const blockingOverlayOpen =
    titleScreenOpen ||
    arrivalLetterOpen ||
    photoModeOpen ||
    pauseModalOpen ||
    worldMapOpen ||
    bulletinOpen ||
    shopOpen ||
    journalOpen ||
    chestOpen ||
    restorationOpen ||
    cavernElevatorOpen ||
    windmillOpen ||
    kitchenOpen ||
    celebrationOpen ||
    festivalModalOpen ||
    heartEventOpen ||
    dialogueOpen ||
    dayEndLedgerOpen ||
    sleepConfirmOpen ||
    fishingCaught;

  const visible = shouldShowTouchControls({
    mode: touchControlsMode,
    coarsePointer,
    hudVisible,
    blockingOverlayOpen,
  });

  return (
    <TouchControls
      visible={visible}
      locale={locale}
      onMoveVector={(x, y, isStrolling) => actions?.setVirtualMoveVector(x, y, isStrolling)}
      onPrimaryDown={() => actions?.triggerVirtualPrimaryDown()}
      onPrimaryUp={() => actions?.triggerVirtualPrimaryUp()}
      onSecondaryInteract={() => actions?.triggerVirtualSecondary()}
      onGift={() => actions?.triggerVirtualGift()}
      onRotateCCW={() => actions?.rotateCameraCCW()}
      onRotateCW={() => actions?.rotateCameraCW()}
    />
  );
}
