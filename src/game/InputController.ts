import { guestKey, type GuestCommand } from './GuestCall';
import * as THREE from 'three';
import { gardenKey, type GardenCommand } from './GardenStudio';
import type { CameraRig } from '../render/CameraRig';
import { getTile, isInBounds } from '../sim/grid';
import type { ZoneState } from '../sim/state';
import { ELEVATION_HEIGHT, PORCH_HEIGHT, computeHoverTileInRange } from './collision';

export const WALK_SPEED_TILES_PER_SEC = 4.4;
export const STROLL_SPEED_TILES_PER_SEC = 2.1;

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
]);

export function isEditableContextMenuTarget(target: EventTarget | null): boolean {
  if (!target) {
    return false;
  }
  if (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement) {
    return true;
  }
  if (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) {
    return !NON_TEXT_INPUT_TYPES.has((target.type || 'text').toLowerCase());
  }
  if (typeof HTMLElement !== 'undefined' && target instanceof HTMLElement) {
    if (target.isContentEditable) {
      return true;
    }
    const tag = target.tagName?.toUpperCase();
    if (tag === 'TEXTAREA') {
      return true;
    }
    if (tag === 'INPUT') {
      const inputType = ((target as { type?: string }).type || 'text').toLowerCase();
      return !NON_TEXT_INPUT_TYPES.has(inputType);
    }
    return false;
  }
  return false;
}

export interface HoveredTileResult {
  x: number;
  y: number;
  inRange: boolean;
}

export type GardenPointerAction = 'hover' | 'touch' | 'place' | 'pin';

export interface InputCallbacks {
  isGuestOpen?: () => boolean;
  isGuideOpen?: () => boolean;
  onGuestCommand?: (command: GuestCommand) => void;
  isScoreOpen?: () => boolean;
  isGardenOpen?: () => boolean;
  onGardenCommand?: (command: GardenCommand) => void;
  onGardenPointer?: (action: GardenPointerAction) => void;
  isPaused?: () => boolean;
  isTitleScreenOpen?: () => boolean;
  isArrivalLetterOpen?: () => boolean;
  isPhotoModeOpen?: () => boolean;
  isDialogueOpen?: () => boolean;
  onPrimaryAction?: (shiftHeld: boolean, source?: 'pointer' | 'keyboard') => void;
  onPrimaryRelease?: (source: 'pointer' | 'keyboard') => void;
  onPointerInteract?: () => boolean;
  onSecondaryInteract?: (shiftHeld: boolean) => void;
  onGiftNpc?: () => void;
  onDialogueAdvance?: () => void;
  onDismissArrivalLetter?: () => void;
  onCycleView?: () => void;
  onTogglePhotoMode?: () => void;
  onSelectSlot?: (slotIndex: number) => void;
  onCycleSlot?: (delta: number) => void;
  onCycleHotbarRow?: (direction: 1 | -1) => void;
  onToggleMute?: () => void;
  onTogglePause?: () => void;
  onToggleWorldMap?: () => void;
  onToggleJournal?: (tab?: 'inventory' | 'crafting') => void;
}

export class InputController {
  private readonly domElement: HTMLElement;
  private readonly cameraRig: CameraRig;
  private readonly callbacks: InputCallbacks;
  private readonly heldKeys = new Set<string>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly hitPoint = new THREE.Vector3();
  private readonly planeHigh = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ELEVATION_HEIGHT);
  private readonly planePorch = new THREE.Plane(new THREE.Vector3(0, 1, 0), -PORCH_HEIGHT);
  private readonly planeGround = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly moveVec = new THREE.Vector3();

  private pointerClientX: number | null = null;
  private pointerClientY: number | null = null;
  private mouseActive = false;
  private pointerPrimaryHeld = false;
  private spacePrimaryHeld = false;
  private virtualPrimaryHeld = false;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualStrolling: boolean | undefined = undefined;
  private disposed = false;

  constructor(domElement: HTMLElement, cameraRig: CameraRig, callbacks: InputCallbacks = {}) {
    this.domElement = domElement;
    this.cameraRig = cameraRig;
    this.callbacks = callbacks;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('contextmenu', this.onContextMenu, true);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerleave', this.onPointerLeave);
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
  }

  getHeldPrimarySource(): 'pointer' | 'keyboard' | null {
    if (this.pointerPrimaryHeld) {
      return 'pointer';
    }
    if (this.spacePrimaryHeld || this.virtualPrimaryHeld) {
      return 'keyboard';
    }
    return null;
  }

  clearHeldKeys(): void {
    this.heldKeys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualStrolling = undefined;
    if (this.pointerPrimaryHeld) {
      this.pointerPrimaryHeld = false;
      this.callbacks.onPrimaryRelease?.('pointer');
    }
    if (this.spacePrimaryHeld) {
      this.spacePrimaryHeld = false;
      this.callbacks.onPrimaryRelease?.('keyboard');
    }
    if (this.virtualPrimaryHeld) {
      this.virtualPrimaryHeld = false;
      this.callbacks.onPrimaryRelease?.('keyboard');
    }
  }

  setVirtualMoveVector(x: number, y: number, isStrolling?: boolean): void {
    if (this.callbacks.isGardenOpen?.() || this.callbacks.isGuestOpen?.()) return;
    this.virtualMoveX = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0;
    this.virtualMoveY = Number.isFinite(y) ? Math.max(-1, Math.min(1, y)) : 0;
    this.virtualStrolling = isStrolling;
  }

  triggerVirtualPrimaryDown(): void {
    if (this.callbacks.isTitleScreenOpen?.()) {
      return;
    }
    if (this.callbacks.isArrivalLetterOpen?.()) {
      this.callbacks.onDismissArrivalLetter?.();
      return;
    }
    if (this.callbacks.isPhotoModeOpen?.()) {
      return;
    }
    if (this.callbacks.isDialogueOpen?.()) {
      this.callbacks.onDialogueAdvance?.();
      return;
    }
    if (this.callbacks.isPaused?.()) {
      return;
    }
    this.virtualPrimaryHeld = true;
    this.callbacks.onPrimaryAction?.(false, 'keyboard');
  }

  triggerVirtualPrimaryUp(): void {
    if (this.virtualPrimaryHeld) {
      this.virtualPrimaryHeld = false;
      this.callbacks.onPrimaryRelease?.('keyboard');
    }
  }

  triggerVirtualSecondary(): void {
    if (
      this.callbacks.isTitleScreenOpen?.() ||
      this.callbacks.isArrivalLetterOpen?.() ||
      this.callbacks.isPhotoModeOpen?.() ||
      this.callbacks.isDialogueOpen?.() ||
      this.callbacks.isPaused?.()
    ) {
      return;
    }
    this.callbacks.onSecondaryInteract?.(false);
  }

  triggerVirtualGift(): void {
    if (
      this.callbacks.isTitleScreenOpen?.() ||
      this.callbacks.isArrivalLetterOpen?.() ||
      this.callbacks.isPhotoModeOpen?.()
    ) {
      return;
    }
    if (!this.callbacks.isDialogueOpen?.() && this.callbacks.isPaused?.()) {
      return;
    }
    this.callbacks.onGiftNpc?.();
  }

  getMovementVelocity(): { vx: number; vz: number; isStrolling: boolean } {
    if (this.callbacks.isPaused?.()) {
      return { vx: 0, vz: 0, isStrolling: false };
    }

    let inputX = 0;
    let inputY = 0;

    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) inputY += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) inputY -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) inputX += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) inputX -= 1;

    const keyboardActive = inputX !== 0 || inputY !== 0;
    const keyboardStroll = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');

    let isStrolling = keyboardStroll;
    if (!keyboardActive) {
      const virtualMag = Math.hypot(this.virtualMoveX, this.virtualMoveY);
      if (virtualMag <= 1e-4) {
        return { vx: 0, vz: 0, isStrolling };
      }
      inputX = this.virtualMoveX;
      inputY = this.virtualMoveY;
      isStrolling = this.virtualStrolling ?? virtualMag < 0.55;
    }

    const { forward, right } = this.cameraRig.getMovementAxes(true);
    this.moveVec
      .set(0, 0, 0)
      .addScaledVector(right, inputX)
      .addScaledVector(forward, inputY);

    if (this.moveVec.lengthSq() > 1e-6) {
      this.moveVec.normalize();
    }

    const speed = isStrolling ? STROLL_SPEED_TILES_PER_SEC : WALK_SPEED_TILES_PER_SEC;
    return {
      vx: this.moveVec.x * speed,
      vz: this.moveVec.z * speed,
      isStrolling,
    };
  }

  getMouseRay(): THREE.Ray | null {
    return this.mouseActive ? this.computePointerRay() : null;
  }

  private computePointerRay(): THREE.Ray | null {
    if (this.pointerClientX === null || this.pointerClientY === null) {
      return null;
    }

    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }

    const u = (this.pointerClientX - rect.left) / rect.width;
    const v = 1 - (this.pointerClientY - rect.top) / rect.height;
    if (u < 0 || u > 1 || v < 0 || v > 1) {
      return null;
    }

    const { remX, remY } = this.cameraRig.getTexelRemainder();
    const bufW = this.cameraRig.bufferWidth;
    const bufH = this.cameraRig.bufferHeight;
    const overscan = this.cameraRig.overscanPx;

    const bufU = u * (this.cameraRig.logicalWidth / bufW) + (overscan + remX) / bufW;
    const bufV = v * (this.cameraRig.logicalHeight / bufH) + (overscan + remY) / bufH;

    this.pointerNdc.set(bufU * 2 - 1, bufV * 2 - 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);

    return this.raycaster.ray;
  }

  computeHoveredTile(
    zone: ZoneState,
    playerX: number,
    playerZ: number,
  ): HoveredTileResult | null {
    if (!this.computePointerRay()) return null;
    if (this.raycaster.ray.intersectPlane(this.planeHigh, this.hitPoint)) {
      const tx = Math.floor(this.hitPoint.x);
      const ty = Math.floor(this.hitPoint.z);
      const tile = getTile(zone, tx, ty);
      if (tile && tile.elevation >= 1) {
        return {
          x: tx,
          y: ty,
          inRange: computeHoverTileInRange(playerX, playerZ, tx, ty),
        };
      }
    }

    if (this.raycaster.ray.intersectPlane(this.planePorch, this.hitPoint)) {
      const tx = Math.floor(this.hitPoint.x);
      const ty = Math.floor(this.hitPoint.z);
      const tile = getTile(zone, tx, ty);
      if (tile && tile.ground === 'wood' && tile.elevation === 0) {
        return {
          x: tx,
          y: ty,
          inRange: computeHoverTileInRange(playerX, playerZ, tx, ty),
        };
      }
    }

    if (this.raycaster.ray.intersectPlane(this.planeGround, this.hitPoint)) {
      const tx = Math.floor(this.hitPoint.x);
      const ty = Math.floor(this.hitPoint.z);
      if (isInBounds(zone, tx, ty)) {
        return {
          x: tx,
          y: ty,
          inRange: computeHoverTileInRange(playerX, playerZ, tx, ty),
        };
      }
    }

    return null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('contextmenu', this.onContextMenu, true);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerleave', this.onPointerLeave);
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.heldKeys.clear();
    this.pointerPrimaryHeld = false;
    this.spacePrimaryHeld = false;
    this.virtualPrimaryHeld = false;
  }

  private isEditableContextMenuTarget(target: EventTarget | null): boolean {
    return isEditableContextMenuTarget(target);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if ((this.callbacks.isGuestOpen?.() || this.callbacks.isGuideOpen?.() || this.callbacks.isScoreOpen?.()) &&
        (event.metaKey || event.ctrlKey || event.altKey || event.isComposing)) return;
    this.handleKey(event);
  };

  handleKey(event: Pick<KeyboardEvent, 'code' | 'repeat' | 'shiftKey' | 'preventDefault'> & {
    target?: EventTarget | null;
  }): void {
    this.mouseActive = false;
    const target = event.target;
    if (target && this.isTypingTarget(target)) {
      const photoRange = this.callbacks.isPhotoModeOpen?.() &&
        (target as HTMLInputElement).type === 'range';
      if (!photoRange || !['Escape', 'KeyP', 'KeyQ', 'KeyE'].includes(event.code)) return;
    }
    if (this.callbacks.isScoreOpen?.()) {
      if (event.repeat) return;
      if (event.code === 'KeyN') this.callbacks.onToggleMute?.();
      if (event.code === 'KeyB' || event.code === 'KeyL' || event.code === 'Escape') {
        event.preventDefault();
        this.callbacks.onGardenCommand?.(event.code === 'KeyB' ? 'toggle' : 'score');
      }
      return;
    }
    if (this.callbacks.isGuestOpen?.() || this.callbacks.isGuideOpen?.()) {
      if (event.repeat) return;
      if (event.code === 'KeyN') {
        this.callbacks.onToggleMute?.();
        return;
      }
      if (this.callbacks.isGuestOpen?.()) {
        const command = guestKey(event.code);
        if (!command) return;
        event.preventDefault();
        this.callbacks.onGuestCommand?.(command);
      } else if (event.code === 'KeyB' || event.code === 'KeyH' || event.code === 'Escape') {
        event.preventDefault();
        this.callbacks.onGardenCommand?.(event.code === 'KeyB' ? 'toggle' : 'guide');
      }
      return;
    }
    if (this.callbacks.isGardenOpen?.() || event.code === 'KeyB') {
      event.preventDefault();
      if (event.repeat && !this.heldKeys.has(event.code)) return;
      const command = gardenKey(event.code, event.repeat);
      if (command) {
        this.heldKeys.add(event.code);
        this.callbacks.onGardenCommand?.(command);
      }
      return;
    }

    if (this.callbacks.isTitleScreenOpen?.()) {
      if (event.code === 'KeyN' && !event.repeat) {
        this.callbacks.onToggleMute?.();
      }
      return;
    }

    if (this.callbacks.isArrivalLetterOpen?.()) {
      if (event.code === 'KeyN' && !event.repeat) {
        this.callbacks.onToggleMute?.();
        return;
      }
      if (
        (event.code === 'Space' || event.code === 'Enter' || event.code === 'Escape') &&
        !event.repeat
      ) {
        event.preventDefault();
        this.callbacks.onDismissArrivalLetter?.();
      }
      return;
    }

    if (this.callbacks.isPhotoModeOpen?.()) {
      if ((event.code === 'Escape' || event.code === 'KeyP') && !event.repeat) {
        event.preventDefault();
        this.callbacks.onTogglePhotoMode?.();
        return;
      }
      if (event.code === 'KeyQ' && !event.repeat) {
        this.cameraRig.rotateCCW();
        return;
      }
      if (event.code === 'KeyE' && !event.repeat) {
        this.cameraRig.rotateCW();
        return;
      }
      if (event.code === 'KeyN' && !event.repeat) {
        this.callbacks.onToggleMute?.();
      }
      return;
    }

    if (event.code === 'Escape' && !event.repeat) {
      event.preventDefault();
      this.callbacks.onTogglePause?.();
      return;
    }

    if (event.code === 'KeyN' && !event.repeat) {
      this.callbacks.onToggleMute?.();
      return;
    }

    if (event.code === 'KeyP' && !event.repeat) {
      event.preventDefault();
      this.callbacks.onTogglePhotoMode?.();
      return;
    }

    if (event.code === 'KeyM' && !event.repeat) {
      event.preventDefault();
      this.callbacks.onToggleWorldMap?.();
      return;
    }

    if ((event.code === 'Tab' || event.code === 'KeyI') && !event.repeat) {
      event.preventDefault();
      this.callbacks.onToggleJournal?.('inventory');
      return;
    }

    if (event.code === 'KeyC' && !event.repeat) {
      event.preventDefault();
      this.callbacks.onToggleJournal?.('crafting');
      return;
    }

    if (this.callbacks.isDialogueOpen?.()) {
      if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat) {
        event.preventDefault();
        this.callbacks.onDialogueAdvance?.();
        return;
      }
      if (event.code === 'KeyG' && !event.repeat) {
        event.preventDefault();
        this.callbacks.onGiftNpc?.();
        return;
      }
      return;
    }

    if (this.callbacks.isPaused?.()) {
      return;
    }

    if (event.code === 'KeyG' && !event.repeat) {
      event.preventDefault();
      this.callbacks.onGiftNpc?.();
      return;
    }

    if (event.code === 'KeyQ' && !event.repeat) {
      this.cameraRig.rotateCCW();
      return;
    }
    if (event.code === 'KeyE' && !event.repeat) {
      this.cameraRig.rotateCW();
      return;
    }

    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) {
        this.spacePrimaryHeld = true;
        this.callbacks.onPrimaryAction?.(event.shiftKey, 'keyboard');
      }
      return;
    }

    if (event.code === 'KeyF' && !event.repeat) {
      this.callbacks.onSecondaryInteract?.(event.shiftKey);
      return;
    }

    if (event.code === 'KeyV') {
      if (!event.repeat) this.callbacks.onCycleView?.();
      return;
    }

    if (event.code === 'KeyR' && !event.repeat) {
      event.preventDefault();
      this.callbacks.onCycleHotbarRow?.(event.shiftKey ? -1 : 1);
      return;
    }

    if (event.code.startsWith('Digit') && !event.repeat) {
      const num = Number.parseInt(event.code.slice(5), 10);
      if (num >= 1 && num <= 9) {
        this.callbacks.onSelectSlot?.(num - 1);
        return;
      }
    }

    if (!event.repeat) this.heldKeys.add(event.code);
  }

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.code);
    if (event.code === 'Space' && this.spacePrimaryHeld) {
      this.spacePrimaryHeld = false;
      this.callbacks.onPrimaryRelease?.('keyboard');
    }
  };

  private readonly onWindowBlur = (): void => {
    this.onPointerLeave();
    this.clearHeldKeys();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.mouseActive = event.pointerType === 'mouse';
    this.pointerClientX = event.clientX;
    this.pointerClientY = event.clientY;
    if (this.callbacks.isGardenOpen?.()) {
      this.callbacks.onGardenPointer?.(event.pointerType === 'touch' ? 'touch' : 'hover');
    }
  };

  private readonly onPointerLeave = (): void => {
    this.pointerClientX = null;
    this.pointerClientY = null;
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.mouseActive = event.pointerType === 'mouse';
    this.pointerClientX = event.clientX;
    this.pointerClientY = event.clientY;
    if (this.callbacks.isGardenOpen?.()) {
      event.preventDefault();
      if (event.pointerType === 'touch') this.callbacks.onGardenPointer?.('touch');
      else if (event.button === 0) this.callbacks.onGardenPointer?.('place');
      else if (event.button === 2) this.callbacks.onGardenPointer?.('pin');
      return;
    }
    if (this.callbacks.isPaused?.()) {
      return;
    }
    if (this.mouseActive && (event.button === 0 || event.button === 2) && this.callbacks.onPointerInteract?.()) {
      event.preventDefault();
      return;
    }
    if (event.button === 0) {
      this.pointerPrimaryHeld = true;
      this.callbacks.onPrimaryAction?.(event.shiftKey, 'pointer');
    } else if (event.button === 2) {
      event.preventDefault();
      this.callbacks.onSecondaryInteract?.(event.shiftKey);
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.button === 0 && this.pointerPrimaryHeld) {
      this.pointerPrimaryHeld = false;
      this.callbacks.onPrimaryRelease?.('pointer');
    } else if (event.type === 'pointercancel' && this.pointerPrimaryHeld) {
      this.pointerPrimaryHeld = false;
      this.callbacks.onPrimaryRelease?.('pointer');
    }
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    if (!this.isEditableContextMenuTarget(event.target)) {
      event.preventDefault();
    }
  };

  private readonly onWheel = (event: WheelEvent): void => {
    if (this.callbacks.isPaused?.() || Math.abs(event.deltaY) < 0.01) {
      return;
    }
    event.preventDefault();
    this.callbacks.onCycleSlot?.(event.deltaY > 0 ? 1 : -1);
  };
}
