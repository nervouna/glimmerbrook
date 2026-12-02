import * as THREE from 'three';

export const CAMERA_AZIMUTHS_DEG = [45, 135, 225, 315] as const;
export const DEFAULT_CAMERA_ELEVATION_DEG = 38;
export const DEFAULT_CAMERA_WORLD_HEIGHT = 15;
export const DEFAULT_LOGICAL_HEIGHT = 320;
export const DEFAULT_OVERSCAN_PX = 2;
export const DEFAULT_ROTATION_DURATION_SEC = 0.35;

export interface CameraRigOptions {
  worldHeight?: number;
  minWorldHeight?: number;
  maxWorldHeight?: number;
  elevationDeg?: number;
  azimuthIndex?: number;
  logicalHeight?: number;
  overscanPx?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  distance?: number;
  followStiffness?: number;
  rotationDurationSec?: number;
  near?: number;
  far?: number;
}

export interface MovementAxes {
  forward: THREE.Vector3;
  right: THREE.Vector3;
}

export interface TexelRemainder {
  remX: number;
  remY: number;
}

function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

function findNearestAzimuthIndex(deg: number): number {
  const norm = normalizeDeg(deg);
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < CAMERA_AZIMUTHS_DEG.length; i += 1) {
    const dist = Math.abs(shortestAngleDeltaDeg(norm, CAMERA_AZIMUTHS_DEG[i]!));
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

interface CameraSwoopState {
  elapsed: number;
  duration: number;
  startFocus: THREE.Vector3;
  endFocus: THREE.Vector3;
  startZoom: number;
  endZoom: number;
}

export class CameraRig {
  readonly camera: THREE.OrthographicCamera;
  readonly texelRemainder = new THREE.Vector2(0, 0);

  private readonly minWorldHeight: number;
  private readonly maxWorldHeight: number;
  private readonly _elevationDeg: number;
  private readonly _elevationRad: number;
  private readonly _logicalHeight: number;
  private readonly _overscanPx: number;
  private readonly distance: number;
  private readonly followStiffness: number;
  private readonly rotationDurationSec: number;

  private _logicalWidth = 569;
  private _bufferWidth = 573;
  private _bufferHeight = 324;
  private _worldHeight: number;
  private _targetWorldHeight: number;

  private _azimuthIndex: number;
  private _currentAzimuthDeg: number;
  private _targetAzimuthDeg: number;
  private _isRotating = false;
  private rotationStartDeg = 45;
  private rotationDeltaDeg = 0;
  private rotationElapsed = 0;
  private swoop: CameraSwoopState | null = null;

  private readonly desiredFocus = new THREE.Vector3(0, 0, 0);
  private readonly smoothFocus = new THREE.Vector3(0, 0, 0);
  private readonly snappedTarget = new THREE.Vector3(0, 0, 0);

  private shakeDuration = 0;
  private shakeRemaining = 0;
  private shakeAmplitude = 0;
  private shakeScale = 1;
  private readonly shakeDir = new THREE.Vector3(1, 0, 0);
  private readonly shakeOffset = new THREE.Vector3(0, 0, 0);

  private readonly basisRight = new THREE.Vector3();
  private readonly basisUp = new THREE.Vector3();
  private readonly offsetDir = new THREE.Vector3();
  private readonly tmpProjectDelta = new THREE.Vector3();

  constructor(options: CameraRigOptions = {}) {
    this.minWorldHeight = options.minWorldHeight ?? 8;
    this.maxWorldHeight = options.maxWorldHeight ?? 28;
    this._worldHeight = THREE.MathUtils.clamp(
      options.worldHeight ?? DEFAULT_CAMERA_WORLD_HEIGHT,
      this.minWorldHeight,
      this.maxWorldHeight,
    );
    this._targetWorldHeight = this._worldHeight;
    this._elevationDeg = options.elevationDeg ?? DEFAULT_CAMERA_ELEVATION_DEG;
    this._elevationRad = THREE.MathUtils.degToRad(this._elevationDeg);
    this._logicalHeight = Math.max(1, Math.round(options.logicalHeight ?? DEFAULT_LOGICAL_HEIGHT));
    this._overscanPx = Math.max(0, Math.round(options.overscanPx ?? DEFAULT_OVERSCAN_PX));
    this.distance = options.distance ?? 48;
    this.followStiffness = options.followStiffness ?? 12;
    this.rotationDurationSec = Math.max(
      0.01,
      options.rotationDurationSec ?? DEFAULT_ROTATION_DURATION_SEC,
    );

    const initialIdx = (((options.azimuthIndex ?? 0) % 4) + 4) % 4;
    this._azimuthIndex = initialIdx;
    this._currentAzimuthDeg = CAMERA_AZIMUTHS_DEG[initialIdx]!;
    this._targetAzimuthDeg = this._currentAzimuthDeg;

    this.camera = new THREE.OrthographicCamera(
      -1,
      1,
      1,
      -1,
      options.near ?? 0.1,
      options.far ?? 160,
    );

    this.setViewport(options.viewportWidth ?? 1280, options.viewportHeight ?? 720);
    this.applyPose();
  }

  get azimuthIndex(): number {
    return this._azimuthIndex;
  }

  get currentAzimuthDeg(): number {
    return this._currentAzimuthDeg;
  }

  get targetAzimuthDeg(): number {
    return this._targetAzimuthDeg;
  }

  get elevationDeg(): number {
    return this._elevationDeg;
  }

  get elevationRad(): number {
    return this._elevationRad;
  }

  get worldHeight(): number {
    return this._worldHeight;
  }

  get targetWorldHeight(): number {
    return this._targetWorldHeight;
  }

  get isSwooping(): boolean {
    return this.swoop !== null;
  }

  get logicalWidth(): number {
    return this._logicalWidth;
  }

  get logicalHeight(): number {
    return this._logicalHeight;
  }

  get bufferWidth(): number {
    return this._bufferWidth;
  }

  get bufferHeight(): number {
    return this._bufferHeight;
  }

  get overscanPx(): number {
    return this._overscanPx;
  }

  get isRotating(): boolean {
    return this._isRotating;
  }

  get isShaking(): boolean {
    return this.shakeRemaining > 0;
  }

  get isSnappingActive(): boolean {
    return !this._isRotating && this.shakeRemaining <= 0 && this.swoop === null;
  }

  getTexelWorldSize(): number {
    return this._worldHeight / this._logicalHeight;
  }

  getTexelRemainder(): TexelRemainder {
    return {
      remX: this.texelRemainder.x,
      remY: this.texelRemainder.y,
    };
  }

  getFocusTarget(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.smoothFocus);
  }

  getSnappedTarget(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.snappedTarget);
  }

  projectWorldToViewportStable(worldPos: THREE.Vector3, out = new THREE.Vector2()): THREE.Vector2 {
    const worldHeight = Math.max(1e-6, this._worldHeight);
    const worldWidth = Math.max(1e-6, worldHeight * (this._logicalWidth / this._logicalHeight));
    this.tmpProjectDelta.subVectors(worldPos, this.smoothFocus);
    const dx = this.tmpProjectDelta.dot(this.basisRight);
    const dy = this.tmpProjectDelta.dot(this.basisUp);
    return out.set(0.5 + dx / worldWidth, 0.5 - dy / worldHeight);
  }

  getMovementAxes(useTargetYaw = true): MovementAxes {
    const yawDeg = useTargetYaw ? this._targetAzimuthDeg : this._currentAzimuthDeg;
    const azRad = THREE.MathUtils.degToRad(yawDeg);
    const sinAz = Math.sin(azRad);
    const cosAz = Math.cos(azRad);

    const forward = new THREE.Vector3(-sinAz, 0, -cosAz).normalize();
    const right = new THREE.Vector3(cosAz, 0, -sinAz).normalize();
    return { forward, right };
  }

  rotateCCW(): void {
    this.setAzimuthIndex(this._azimuthIndex + 1, false);
  }

  rotateCW(): void {
    this.setAzimuthIndex(this._azimuthIndex - 1, false);
  }

  setAzimuthIndex(index: number, immediate = false): void {
    const wrapped = ((index % 4) + 4) % 4;
    this._azimuthIndex = wrapped;
    const targetDeg = CAMERA_AZIMUTHS_DEG[wrapped]!;
    this.beginRotationTo(targetDeg, immediate);
  }

  setAzimuthDeg(deg: number, immediate = true): void {
    const normalized = normalizeDeg(deg);
    this._azimuthIndex = findNearestAzimuthIndex(normalized);
    this.beginRotationTo(normalized, immediate);
  }

  setZoom(worldHeight: number, immediate = false): void {
    const clamped = THREE.MathUtils.clamp(worldHeight, this.minWorldHeight, this.maxWorldHeight);
    this.swoop = null;
    this._targetWorldHeight = clamped;
    if (immediate) {
      this._worldHeight = clamped;
      this.updateCameraProjection();
      this.applyPose();
    }
  }

  startSwoop(
    targetX: number,
    targetY: number,
    targetZ: number,
    targetWorldHeight: number,
    durationSec = 0.8,
  ): void {
    const endZoom = THREE.MathUtils.clamp(
      targetWorldHeight,
      this.minWorldHeight,
      this.maxWorldHeight,
    );
    const endFocus = new THREE.Vector3(targetX, targetY, targetZ);
    this.desiredFocus.copy(endFocus);
    this._targetWorldHeight = endZoom;
    this.swoop = {
      elapsed: 0,
      duration: Math.max(0.05, durationSec),
      startFocus: this.smoothFocus.clone(),
      endFocus,
      startZoom: this._worldHeight,
      endZoom,
    };
  }

  cancelSwoop(): void {
    this.swoop = null;
  }

  setFocusTarget(x: number, y: number, z: number): void {
    this.desiredFocus.set(x, y, z);
  }

  snapToTarget(x: number, y: number, z: number): void {
    this.swoop = null;
    this.desiredFocus.set(x, y, z);
    this.smoothFocus.set(x, y, z);
    this.applyPose();
  }

  setShakeScale(scale: number): void {
    this.shakeScale = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1;
    if (this.shakeScale <= 1e-6) {
      this.shakeRemaining = 0;
      this.shakeAmplitude = 0;
      this.shakeOffset.set(0, 0, 0);
    }
  }

  triggerShake(dirX: number, dirZ: number, amplitude = 0.08, durationSec = 0.14): void {
    const scaledAmplitude = Math.max(0, amplitude) * this.shakeScale;
    if (scaledAmplitude <= 1e-6) {
      return;
    }
    this.shakeDir.set(dirX, 0, dirZ);
    if (this.shakeDir.lengthSq() < 1e-6) {
      this.shakeDir.set(1, 0, 0);
    } else {
      this.shakeDir.normalize();
    }
    this.shakeAmplitude = scaledAmplitude;
    this.shakeDuration = Math.max(0.01, durationSec);
    this.shakeRemaining = this.shakeDuration;
  }

  setViewport(width: number, height: number): void {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const aspect = safeW / safeH;

    this._logicalWidth = Math.max(1, Math.round(this._logicalHeight * aspect));
    this._bufferWidth = this._logicalWidth + this._overscanPx * 2;
    this._bufferHeight = this._logicalHeight + this._overscanPx * 2;
    this.updateCameraProjection();
    this.applyPose();
  }

  update(dt: number): void {
    const safeDt = Math.max(0, dt);

    if (this._isRotating) {
      this.rotationElapsed += safeDt;
      if (this.rotationElapsed >= this.rotationDurationSec) {
        this._currentAzimuthDeg = this._targetAzimuthDeg;
        this._isRotating = false;
      } else {
        const progress = easeInOutCubic(this.rotationElapsed / this.rotationDurationSec);
        this._currentAzimuthDeg = normalizeDeg(
          this.rotationStartDeg + this.rotationDeltaDeg * progress,
        );
      }
    }

    if (this.swoop) {
      this.swoop.elapsed += safeDt;
      const progress = Math.min(1, this.swoop.elapsed / this.swoop.duration);
      const eased = easeInOutCubic(progress);
      this.smoothFocus.lerpVectors(this.swoop.startFocus, this.swoop.endFocus, eased);
      this._worldHeight = THREE.MathUtils.lerp(this.swoop.startZoom, this.swoop.endZoom, eased);
      this.updateCameraProjection();
      if (progress >= 1) {
        this.smoothFocus.copy(this.swoop.endFocus);
        this.desiredFocus.copy(this.swoop.endFocus);
        this._worldHeight = this.swoop.endZoom;
        this._targetWorldHeight = this.swoop.endZoom;
        this.swoop = null;
        this.updateCameraProjection();
      }
    } else {
      if (Math.abs(this._targetWorldHeight - this._worldHeight) > 1e-4) {
        const zoomAlpha = safeDt > 0 ? 1 - Math.exp(-8 * safeDt) : 0;
        this._worldHeight = THREE.MathUtils.lerp(
          this._worldHeight,
          this._targetWorldHeight,
          zoomAlpha,
        );
        if (Math.abs(this._targetWorldHeight - this._worldHeight) <= 1e-4) {
          this._worldHeight = this._targetWorldHeight;
        }
        this.updateCameraProjection();
      }

      if (safeDt > 0) {
        const followAlpha = 1 - Math.exp(-this.followStiffness * safeDt);
        this.smoothFocus.lerp(this.desiredFocus, followAlpha);
      }
    }

    if (this.shakeRemaining > 0) {
      this.shakeRemaining = Math.max(0, this.shakeRemaining - safeDt);
      if (this.shakeRemaining > 0) {
        const t = this.shakeRemaining / this.shakeDuration;
        const wave = Math.sin((1 - t) * Math.PI * 3.5);
        this.shakeOffset.copy(this.shakeDir).multiplyScalar(this.shakeAmplitude * t * wave);
      } else {
        this.shakeOffset.set(0, 0, 0);
      }
    } else {
      this.shakeOffset.set(0, 0, 0);
    }

    this.applyPose();
  }

  private beginRotationTo(targetDeg: number, immediate: boolean): void {
    this._targetAzimuthDeg = targetDeg;
    if (immediate) {
      this._currentAzimuthDeg = targetDeg;
      this._isRotating = false;
      this.rotationElapsed = 0;
      this.rotationDeltaDeg = 0;
      this.applyPose();
      return;
    }

    const delta = shortestAngleDeltaDeg(this._currentAzimuthDeg, targetDeg);
    if (Math.abs(delta) < 1e-4) {
      this._currentAzimuthDeg = targetDeg;
      this._isRotating = false;
      this.applyPose();
      return;
    }

    this.rotationStartDeg = this._currentAzimuthDeg;
    this.rotationDeltaDeg = delta;
    this.rotationElapsed = 0;
    this._isRotating = true;
    this.applyPose();
  }

  private updateCameraProjection(): void {
    const halfH = this._worldHeight * 0.5;
    const halfW = halfH * (this._logicalWidth / this._logicalHeight);
    const scaleY = this._bufferHeight / this._logicalHeight;
    const scaleX = this._bufferWidth / this._logicalWidth;

    this.camera.left = -halfW * scaleX;
    this.camera.right = halfW * scaleX;
    this.camera.top = halfH * scaleY;
    this.camera.bottom = -halfH * scaleY;
    this.camera.updateProjectionMatrix();
  }

  private applyPose(): void {
    const azRad = THREE.MathUtils.degToRad(this._currentAzimuthDeg);
    const sinAz = Math.sin(azRad);
    const cosAz = Math.cos(azRad);
    const sinEl = Math.sin(this._elevationRad);
    const cosEl = Math.cos(this._elevationRad);

    this.offsetDir.set(cosEl * sinAz, sinEl, cosEl * cosAz).normalize();
    this.basisRight.set(cosAz, 0, -sinAz).normalize();
    this.basisUp.set(-sinEl * sinAz, cosEl, -sinEl * cosAz).normalize();

    if (this.isSnappingActive) {
      const texel = this.getTexelWorldSize();
      const projX = this.smoothFocus.dot(this.basisRight);
      const projY = this.smoothFocus.dot(this.basisUp);
      const snappedTexelX = Math.round(projX / texel);
      const snappedTexelY = Math.round(projY / texel);
      const rawRemX = projX / texel - snappedTexelX;
      const rawRemY = projY / texel - snappedTexelY;
      const remX = THREE.MathUtils.clamp(rawRemX === 0 ? 0 : rawRemX, -0.5, 0.5);
      const remY = THREE.MathUtils.clamp(rawRemY === 0 ? 0 : rawRemY, -0.5, 0.5);

      this.texelRemainder.set(remX, remY);
      this.snappedTarget
        .copy(this.smoothFocus)
        .addScaledVector(this.basisRight, -remX * texel)
        .addScaledVector(this.basisUp, -remY * texel);
    } else {
      this.texelRemainder.set(0, 0);
      this.snappedTarget.copy(this.smoothFocus).add(this.shakeOffset);
    }

    this.camera.position.copy(this.snappedTarget).addScaledVector(this.offsetDir, this.distance);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.snappedTarget);
    this.camera.updateMatrixWorld();
  }
}
