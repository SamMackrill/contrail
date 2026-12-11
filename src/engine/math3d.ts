export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Orthonormal 3D basis using screen-depth convention:
 *   right   (+X_cam): points right on screen
 *   up      (+Y_cam): points up on screen
 *   forward (+Z_cam): points into the screen (direction of travel)
 *
 * Invariant: right = cross(up, forward), all three unit-length & mutually orthogonal.
 */
export interface Orientation {
  forward: Vec3;
  up: Vec3;
  right: Vec3;
}

export type TurnAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'rollLeft'
  | 'rollRight'
  | 'flip';

export function vec3(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

export function add3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function neg3(v: Vec3): Vec3 {
  return { x: v.x === 0 ? 0 : -v.x, y: v.y === 0 ? 0 : -v.y, z: v.z === 0 ? 0 : -v.z };
}

export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function len3(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function normalize3(v: Vec3): Vec3 {
  const l = len3(v);
  if (l < 1e-9) return { x: 0, y: 0, z: 1 };
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

export function eq3(a: Vec3, b: Vec3): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

export const CARDINAL_DIRS: readonly Vec3[] = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
] as const;

export function createDefaultOrientation(): Orientation {
  return {
    forward: { x: 0, y: 0, z: 1 },
    up: { x: 0, y: 1, z: 0 },
    right: { x: 1, y: 0, z: 0 },
  };
}

export function cloneOrientation(o: Orientation): Orientation {
  return {
    forward: { ...o.forward },
    up: { ...o.up },
    right: { ...o.right },
  };
}

export function orientationFromForward(forward: Vec3, preferredUp: Vec3 = { x: 0, y: 1, z: 0 }): Orientation {
  const f = normalize3(forward);
  let u = preferredUp;
  if (Math.abs(dot3(f, u)) > 0.9) {
    u = { x: 0, y: 0, z: 1 };
    if (Math.abs(dot3(f, u)) > 0.9) {
      u = { x: 1, y: 0, z: 0 };
    }
  }
  const r = normalize3(cross3(u, f));
  const orthoU = normalize3(cross3(f, r));
  return {
    forward: snapCardinal(f),
    up: snapCardinal(orthoU),
    right: snapCardinal(r),
  };
}

function snapCardinal(v: Vec3): Vec3 {
  const clean = (n: number) => (Math.abs(n) < 1e-6 ? 0 : Math.round(n));
  return { x: clean(v.x), y: clean(v.y), z: clean(v.z) };
}

/**
 * Exact 90° / 180° discrete orientation rotations — zero floating-point drift, zero gimbal lock.
 */
export function applyTurn(o: Orientation, action: TurnAction): Orientation {
  switch (action) {
    case 'right':
      return {
        forward: { ...o.right },
        up: { ...o.up },
        right: neg3(o.forward),
      };
    case 'left':
      return {
        forward: neg3(o.right),
        up: { ...o.up },
        right: { ...o.forward },
      };
    case 'up':
      return {
        forward: { ...o.up },
        up: neg3(o.forward),
        right: { ...o.right },
      };
    case 'down':
      return {
        forward: neg3(o.up),
        up: { ...o.forward },
        right: { ...o.right },
      };
    case 'rollRight':
      return {
        forward: { ...o.forward },
        up: { ...o.right },
        right: neg3(o.up),
      };
    case 'rollLeft':
      return {
        forward: { ...o.forward },
        up: neg3(o.right),
        right: { ...o.up },
      };
    case 'flip':
      return {
        forward: { ...o.forward },
        up: neg3(o.up),
        right: neg3(o.right),
      };
  }
}

/**
 * Rotate vector `v` around unit axis `axis` by `angleRad` (Rodrigues' rotation formula).
 */
export function rotateAroundAxis(v: Vec3, axis: Vec3, angleRad: number): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const kDotV = dot3(axis, v);
  const kCrossV = cross3(axis, v);
  return {
    x: v.x * c + kCrossV.x * s + axis.x * kDotV * (1 - c),
    y: v.y * c + kCrossV.y * s + axis.y * kDotV * (1 - c),
    z: v.z * c + kCrossV.z * s + axis.z * kDotV * (1 - c),
  };
}

/**
 * Smoothly interpolate between two orientations using exact Rodrigues rotation for
 * cardinal turns (or fallback normalized orthonormalization for arbitrary pairs).
 */
export function slerpOrientation(from: Orientation, to: Orientation, t: number): Orientation {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0) return cloneOrientation(from);
  if (clamped >= 1) return cloneOrientation(to);

  // Smoothstep easing for crisp, responsive feel
  const e = clamped * clamped * (3 - 2 * clamped);

  // Identical orientation
  if (eq3(from.forward, to.forward) && eq3(from.up, to.up)) {
    return cloneOrientation(to);
  }

  // Pure roll / flip around forward axis
  if (eq3(from.forward, to.forward)) {
    const dotU = dot3(from.up, to.up);
    let angle = Math.acos(Math.max(-1, Math.min(1, dotU)));
    // Determine sign around forward axis: cross(from.up, to.up) vs forward
    const c = cross3(from.up, to.up);
    if (dot3(c, from.forward) < 0) angle = -angle;
    const up = normalize3(rotateAroundAxis(from.up, from.forward, angle * e));
    const right = normalize3(cross3(up, from.forward));
    return { forward: { ...from.forward }, up, right };
  }

  // Yaw around up axis
  if (eq3(from.up, to.up)) {
    const dotF = dot3(from.forward, to.forward);
    let angle = Math.acos(Math.max(-1, Math.min(1, dotF)));
    const c = cross3(from.forward, to.forward);
    if (dot3(c, from.up) < 0) angle = -angle;
    const forward = normalize3(rotateAroundAxis(from.forward, from.up, angle * e));
    const right = normalize3(cross3(from.up, forward));
    return { forward, up: { ...from.up }, right };
  }

  // Pitch around right axis
  if (eq3(from.right, to.right)) {
    const dotF = dot3(from.forward, to.forward);
    let angle = Math.acos(Math.max(-1, Math.min(1, dotF)));
    const c = cross3(from.forward, to.forward);
    if (dot3(c, from.right) < 0) angle = -angle;
    const forward = normalize3(rotateAroundAxis(from.forward, from.right, angle * e));
    const up = normalize3(cross3(forward, from.right));
    return { forward, up, right: { ...from.right } };
  }

  // General fallback: lerp + Gram-Schmidt re-orthonormalize
  const lf = normalize3({
    x: from.forward.x + (to.forward.x - from.forward.x) * e,
    y: from.forward.y + (to.forward.y - from.forward.y) * e,
    z: from.forward.z + (to.forward.z - from.forward.z) * e,
  });
  const lu = normalize3({
    x: from.up.x + (to.up.x - from.up.x) * e,
    y: from.up.y + (to.up.y - from.up.y) * e,
    z: from.up.z + (to.up.z - from.up.z) * e,
  });
  const lr = normalize3(cross3(lu, lf));
  const orthoU = normalize3(cross3(lf, lr));
  return { forward: lf, up: orthoU, right: lr };
}

export function formatAxisLabel(v: Vec3): string {
  if (v.x > 0.5) return '+X';
  if (v.x < -0.5) return '-X';
  if (v.y > 0.5) return '+Y';
  if (v.y < -0.5) return '-Y';
  if (v.z > 0.5) return '+Z';
  return '-Z';
}
