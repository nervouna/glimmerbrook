import { useEffect, useRef, useState } from 'react';
import { useGameStore, type GameUIState } from '../game/store';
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

interface HeldPointers {
  stick: number | null;
  primary: number | null;
}

export function releaseTouchInputs(
  held: HeldPointers,
  move: TouchControlsProps['onMoveVector'],
  up: TouchControlsProps['onPrimaryUp'],
) {
  if (held.stick !== null) {
    held.stick = null;
    move(0, 0, false);
  }
  if (held.primary !== null) {
    held.primary = null;
    up();
  }
}

function TurnArrow({ clockwise = false }: { clockwise?: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <g transform={clockwise ? 'translate(16 0) scale(-1 1)' : undefined}>
        <path fill="#4f3222" d="M1 6h2V4h2V2h2v3h5v1h2v2h1v3h-1v2h-3v1H6v-3h5v-1h1V9h-1V8H7v3H5V9H3V7H1z" />
        <path fill="#f2c144" d="M4 6h1V5h1v1h6v1H6v1H5V7H4zm8 5h1v1h-1zm-5 1h4v1H7z" />
      </g>
    </svg>
  );
}

export function TouchControls({ visible, ...props }: TouchControlsProps) {
  return visible ? <TouchSurface {...props} /> : null;
}

function TouchSurface({
  locale,
  onMoveVector,
  onPrimaryDown,
  onPrimaryUp,
  onSecondaryInteract,
  onGift,
  onRotateCCW,
  onRotateCW,
}: Omit<TouchControlsProps, 'visible'>) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointers = useRef<HeldPointers>({ stick: null, primary: null });
  const onMoveVectorRef = useRef(onMoveVector);
  const onPrimaryUpRef = useRef(onPrimaryUp);
  onMoveVectorRef.current = onMoveVector;
  onPrimaryUpRef.current = onPrimaryUp;
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [primaryPressed, setPrimaryPressed] = useState(false);

  useEffect(() => {
    const held = pointers.current;
    return () => releaseTouchInputs(held, onMoveVectorRef.current, onPrimaryUpRef.current);
  }, []);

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

    const travel = Math.min(PAD_MAX_KNOB_PX, rect.width / 2 - 24);
    setKnobOffset({ x: vx * travel, y: -vy * travel });
    onMoveVector(vx, vy);
  };

  const releaseStick = () => {
    pointers.current.stick = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector(0, 0, false);
  };

  const releasePrimary = (pointerId: number) => {
    if (pointers.current.primary !== pointerId) return;
    pointers.current.primary = null;
    setPrimaryPressed(false);
    onPrimaryUp();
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
            if (pointers.current.stick !== null) return;
            e.preventDefault();
            e.stopPropagation();
            pointers.current.stick = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic events in non-browser tests
            }
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (pointers.current.stick !== e.pointerId) return;
            e.preventDefault();
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (pointers.current.stick !== e.pointerId) return;
            e.preventDefault();
            releaseStick();
          }}
          onPointerCancel={(e) => {
            if (pointers.current.stick !== e.pointerId) return;
            releaseStick();
          }}
          onLostPointerCapture={(e) => {
            if (pointers.current.stick === e.pointerId) releaseStick();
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
            <TurnArrow />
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
            <TurnArrow clockwise />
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
            <svg width="20" height="20" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
              <path fill="#4f3222" d="M1 5h2V2h4v1h2V2h4v3h2v4h-1v6H2V9H1z"/>
              <path fill="#b84a39" d="M2 6h12v2H2zm1 3h10v5H3zM4 3h2v1h1v1H4zm6 0h2v2H9V4h1z"/>
              <path fill="#f2c144" d="M7 5h2v9H7zM3 9h10v1H3z"/>
            </svg>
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
            <svg width="20" height="20" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
              <path fill="#264c30" d="M1 3h2V2h10v1h2v8h-2v1H8v1H6v1H4v-2H3v-1H1z"/>
              <path fill="#eef5fa" d="M3 4h10v6H7v1H6v-1H3z"/>
              <path fill="#3e7338" d="M4 6h2v2H4zm3 0h2v2H7zm3 0h2v2h-2z"/>
            </svg>
            <span className="glimmer-touch-btn-label">{t(locale, 'touch.interact')}</span>
          </button>

          <button
            type="button"
            className={`glimmer-touch-btn is-primary${primaryPressed ? ' is-pressed' : ''}`}
            data-testid="touch-action-primary"
            aria-label={t(locale, 'touch.primary')}
            onPointerDown={(e) => {
              if (pointers.current.primary !== null) return;
              e.preventDefault();
              e.stopPropagation();
              pointers.current.primary = e.pointerId;
              setPrimaryPressed(true);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore synthetic events in non-browser tests
              }
              onPrimaryDown();
            }}
            onPointerUp={(e) => {
              if (pointers.current.primary !== e.pointerId) return;
              e.preventDefault();
              e.currentTarget.blur();
              releasePrimary(e.pointerId);
            }}
            onPointerCancel={(e) => releasePrimary(e.pointerId)}
            onLostPointerCapture={(e) => releasePrimary(e.pointerId)}
            onClick={(e) => {
              if (e.detail !== 0 || pointers.current.primary !== null) return;
              onPrimaryDown();
              onPrimaryUp();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
              <path fill="#4f3222" d="M5 1h6v2h2v2h2v6h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2z"/>
              <path fill="#efe4cf" d="M5 3h6v2h2v6h-2v2H5v-2H3V5h2z"/>
              <path fill="#264c30" d="M6 5h4v1h1v4h-1v1H6v-1H5V6h1z"/>
            </svg>
            <span className="glimmer-touch-btn-label">{t(locale, 'touch.primary')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function isHudModalOpen(s: GameUIState) {
  return s.arrivalLetterOpen || s.pauseModalOpen || s.worldMapOpen || s.bulletinOpen ||
    s.shopModal !== null || s.journalOpen || s.chestModal !== null ||
    s.restorationModalStage !== null || s.cavernElevatorOpen || s.windmillModalOpen ||
    s.kitchenModalOpen || s.curioDisplayModalOpen || s.celebrationOpen ||
    s.festivalModalOpen || s.activeHeartEvent !== null || s.dialogue !== null ||
    s.dayEndLedgerOpen || s.sleepConfirmOpen || s.restBenchOpen || s.fishing.phase === 'caught';
}

export function useTouchControlsVisible() {
  const hudVisible = useGameStore((s) =>
    s.hudVisible && !s.titleScreenOpen && !s.photoModeOpen && !s.garden && !s.guest,
  );
  const mode = useGameStore((s) => s.accessibility.touchControlsMode);
  const blockingOverlayOpen = useGameStore(isHudModalOpen);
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

  return shouldShowTouchControls({ mode, coarsePointer, hudVisible, blockingOverlayOpen });
}

export function ConnectedTouchControls() {
  const locale = useGameStore((s) => s.locale);
  const actions = useGameStore((s) => s.actions);
  const visible = useTouchControlsVisible();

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
