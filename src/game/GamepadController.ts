export const GAMEPAD_DEADZONE_DEFAULT = 0.18;
export const GAMEPAD_STROLL_THRESHOLD = 0.55;
export const GAMEPAD_RIGHT_STICK_FLICK_THRESHOLD = 0.65;
export const GAMEPAD_RIGHT_STICK_COOLDOWN_SEC = 0.34;

export const GAMEPAD_BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  BACK: 8,
  START: 9,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
} as const;

export interface GamepadButtonLike {
  pressed: boolean;
  value?: number;
}

export interface GamepadLike {
  id?: string;
  connected?: boolean;
  axes: readonly number[];
  buttons: readonly GamepadButtonLike[];
}

export interface RadialDeadzoneResult {
  x: number;
  y: number;
  magnitude: number;
  isStrolling: boolean;
}

export interface GamepadSnapshot {
  buttons: boolean[];
  justPressed: boolean[];
  justReleased: boolean[];
  moveX: number;
  moveY: number;
  isStrolling: boolean;
  rightStickX: number;
}

export interface GamepadControllerCallbacks {
  onMoveVector: (x: number, y: number, isStrolling?: boolean) => void;
  onPrimaryDown: () => void;
  onPrimaryUp: () => void;
  onSecondaryInteract: () => void;
  onCancelOrSecondary: () => void;
  onGift: () => void;
  onCycleSlot: (delta: number) => void;
  onRotateCCW: () => void;
  onRotateCW: () => void;
  onTogglePause: () => void;
  onToggleWorldMap: () => void;
  onConnectionChange?: (connected: boolean, id: string | null) => void;
}

export function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone = GAMEPAD_DEADZONE_DEFAULT,
): RadialDeadzoneResult {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const safeDeadzone = Math.max(0, Math.min(0.95, Number.isFinite(deadzone) ? deadzone : GAMEPAD_DEADZONE_DEFAULT));

  const rawMagnitude = Math.hypot(x, y);
  if (rawMagnitude <= safeDeadzone || rawMagnitude < 1e-6) {
    return { x: 0, y: 0, magnitude: 0, isStrolling: false };
  }

  const clampedRaw = Math.min(1, rawMagnitude);
  const magnitude = Math.max(0, Math.min(1, (clampedRaw - safeDeadzone) / (1 - safeDeadzone)));
  const nx = x / rawMagnitude;
  const ny = y / rawMagnitude;

  return {
    x: nx * magnitude,
    y: ny * magnitude,
    magnitude,
    isStrolling: magnitude < GAMEPAD_STROLL_THRESHOLD,
  };
}

function isButtonPressed(button: GamepadButtonLike | undefined): boolean {
  if (!button) return false;
  if (button.pressed) return true;
  return typeof button.value === 'number' && Number.isFinite(button.value) && button.value > 0.5;
}

export function extractGamepadSnapshot(
  pad: GamepadLike,
  prevButtons: readonly boolean[],
): GamepadSnapshot {
  const buttonCount = Math.max(16, pad.buttons.length);
  const buttons: boolean[] = new Array<boolean>(buttonCount);
  const justPressed: boolean[] = new Array<boolean>(buttonCount);
  const justReleased: boolean[] = new Array<boolean>(buttonCount);

  for (let i = 0; i < buttonCount; i += 1) {
    const curr = isButtonPressed(pad.buttons[i]);
    const prev = Boolean(prevButtons[i]);
    buttons[i] = curr;
    justPressed[i] = curr && !prev;
    justReleased[i] = !curr && prev;
  }

  let dpadX = 0;
  let dpadY = 0;
  if (buttons[GAMEPAD_BUTTON.DPAD_UP]) dpadY += 1;
  if (buttons[GAMEPAD_BUTTON.DPAD_DOWN]) dpadY -= 1;
  if (buttons[GAMEPAD_BUTTON.DPAD_RIGHT]) dpadX += 1;
  if (buttons[GAMEPAD_BUTTON.DPAD_LEFT]) dpadX -= 1;

  let moveX: number;
  let moveY: number;
  let isStrolling: boolean;

  if (dpadX !== 0 || dpadY !== 0) {
    const len = Math.hypot(dpadX, dpadY);
    moveX = dpadX / len;
    moveY = dpadY / len;
    isStrolling = false;
  } else {
    const stickX = pad.axes[0] ?? 0;
    const stickY = -(pad.axes[1] ?? 0);
    const radial = applyRadialDeadzone(stickX, stickY, GAMEPAD_DEADZONE_DEFAULT);
    moveX = radial.x;
    moveY = radial.y;
    isStrolling = radial.isStrolling;
  }

  const rawRightX = pad.axes[2] ?? 0;
  const rightStickX = Number.isFinite(rawRightX) ? rawRightX : 0;

  return {
    buttons,
    justPressed,
    justReleased,
    moveX,
    moveY,
    isStrolling,
    rightStickX,
  };
}

export class GamepadController {
  private readonly callbacks: GamepadControllerCallbacks;
  private prevButtons: boolean[] = new Array<boolean>(16).fill(false);
  private wasMoving = false;
  private waitForNeutral = false;
  private primaryHeld = false;
  private rightStickCooldown = 0;
  private connected = false;
  private connectedId: string | null = null;
  private disposed = false;

  constructor(callbacks: GamepadControllerCallbacks) {
    this.callbacks = callbacks;
    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', this.onGamepadEvent);
      window.addEventListener('gamepaddisconnected', this.onGamepadEvent);
      this.syncConnectionFromNavigator();
    }
  }

  poll(dt: number, suspended = false): void {
    if (this.disposed) return;
    const safeDt = Math.max(0, dt);
    this.rightStickCooldown = Math.max(0, this.rightStickCooldown - safeDt);

    const pad = this.readActiveGamepad();
    if (!pad) {
      this.updateConnectionState(false, null);
      if (this.wasMoving) {
        this.wasMoving = false;
        this.callbacks.onMoveVector(0, 0, false);
      }
      if (this.primaryHeld) {
        this.primaryHeld = false;
        this.callbacks.onPrimaryUp();
      }
      this.prevButtons.fill(false);
      return;
    }

    this.updateConnectionState(true, pad.id || 'Standard Gamepad');
    const snap = extractGamepadSnapshot(pad, this.prevButtons);
    this.prevButtons = snap.buttons;

    const hasMovement = Math.hypot(snap.moveX, snap.moveY) > 1e-4;
    if (suspended || this.waitForNeutral) {
      this.wasMoving = false;
      this.primaryHeld = false;
      this.waitForNeutral = hasMovement || snap.buttons.some(Boolean) ||
        Math.abs(snap.rightStickX) >= GAMEPAD_RIGHT_STICK_FLICK_THRESHOLD;
      return;
    }
    if (hasMovement) {
      this.wasMoving = true;
      this.callbacks.onMoveVector(snap.moveX, snap.moveY, snap.isStrolling);
    } else if (this.wasMoving) {
      this.wasMoving = false;
      this.callbacks.onMoveVector(0, 0, false);
    }

    if (snap.justPressed[GAMEPAD_BUTTON.START]) {
      this.callbacks.onTogglePause();
    }
    if (snap.justPressed[GAMEPAD_BUTTON.BACK]) {
      this.callbacks.onToggleWorldMap();
    }

    const ltHeld = snap.buttons[GAMEPAD_BUTTON.LT];
    if (snap.justPressed[GAMEPAD_BUTTON.LB]) {
      if (ltHeld) {
        this.callbacks.onRotateCCW();
      } else {
        this.callbacks.onCycleSlot(-1);
      }
    }
    if (snap.justPressed[GAMEPAD_BUTTON.RB]) {
      if (ltHeld) {
        this.callbacks.onRotateCW();
      } else {
        this.callbacks.onCycleSlot(1);
      }
    }

    if (this.rightStickCooldown <= 0) {
      if (snap.rightStickX <= -GAMEPAD_RIGHT_STICK_FLICK_THRESHOLD) {
        this.rightStickCooldown = GAMEPAD_RIGHT_STICK_COOLDOWN_SEC;
        this.callbacks.onRotateCCW();
      } else if (snap.rightStickX >= GAMEPAD_RIGHT_STICK_FLICK_THRESHOLD) {
        this.rightStickCooldown = GAMEPAD_RIGHT_STICK_COOLDOWN_SEC;
        this.callbacks.onRotateCW();
      }
    }

    const primaryJustPressed =
      snap.justPressed[GAMEPAD_BUTTON.A] || snap.justPressed[GAMEPAD_BUTTON.RT];
    const primaryNowHeld =
      snap.buttons[GAMEPAD_BUTTON.A] || snap.buttons[GAMEPAD_BUTTON.RT];

    if (primaryJustPressed) {
      this.primaryHeld = true;
      this.callbacks.onPrimaryDown();
    } else if (this.primaryHeld && !primaryNowHeld) {
      this.primaryHeld = false;
      this.callbacks.onPrimaryUp();
    }

    if (snap.justPressed[GAMEPAD_BUTTON.X]) {
      this.callbacks.onSecondaryInteract();
    }
    if (snap.justPressed[GAMEPAD_BUTTON.B]) {
      this.callbacks.onCancelOrSecondary();
    }
    if (snap.justPressed[GAMEPAD_BUTTON.Y]) {
      this.callbacks.onGift();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('gamepadconnected', this.onGamepadEvent);
      window.removeEventListener('gamepaddisconnected', this.onGamepadEvent);
    }
    this.prevButtons.fill(false);
  }

  private readonly onGamepadEvent = (): void => {
    this.syncConnectionFromNavigator();
  };

  private syncConnectionFromNavigator(): void {
    const pad = this.readActiveGamepad();
    this.updateConnectionState(Boolean(pad), pad?.id || null);
  }

  private readActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    const list = navigator.getGamepads();
    if (!list) return null;
    for (let i = 0; i < list.length; i += 1) {
      const pad = list[i];
      if (pad && pad.connected) {
        return pad;
      }
    }
    return null;
  }

  private updateConnectionState(connected: boolean, id: string | null): void {
    if (this.connected === connected && this.connectedId === id) {
      return;
    }
    this.connected = connected;
    this.connectedId = id;
    this.callbacks.onConnectionChange?.(connected, id);
  }
}
